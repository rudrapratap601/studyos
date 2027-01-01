// End-to-end check of the signed-in path, where every DSA record is its own database row.
// Supabase is replaced by a stand-in that answers the browser's requests inside this test, so no real project is touched.
// The app has to be built and started with the stand-in's address:
//   $env:NEXT_PUBLIC_SUPABASE_URL='https://studyostest.supabase.co'; $env:NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY='sb_publishable_test'; npm run build
//   (same two variables)  npx next start --hostname 127.0.0.1 --port 3251
// Usage: $env:BASE_URL='http://127.0.0.1:3251'; npm run test:cloud
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';

const base = process.env.BASE_URL || 'http://127.0.0.1:3251';
const host = 'https://studyostest.supabase.co';
const browserPath = [
  process.env.BROWSER_PATH,
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
].find(path => path && existsSync(path));
const pad = n => String(n).padStart(2, '0');
const dayKey = (offset = 0) => {
  const date = new Date();
  date.setDate(date.getDate() + offset);
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
};
const today = dayKey();

// ---------- The stand-in ----------
const user = { id: 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11', aud: 'authenticated', role: 'authenticated', email: 'learner@example.com',
  app_metadata: {}, user_metadata: {}, created_at: new Date().toISOString() };
const token = () => [{ alg: 'HS256', typ: 'JWT' }, { sub: user.id, role: 'authenticated', exp: Math.floor(Date.now() / 1000) + 3600 }]
  .map(part => Buffer.from(JSON.stringify(part)).toString('base64url')).join('.') + '.signature';
const legacy = (id, title, status, extra = {}) => ({ id, title, url: `https://leetcode.com/problems/${id}/`, platform: 'LeetCode', topics: 'Arrays, Hashing',
  difficulty: 'Easy', status, approach: '', solution: '', time: '', space: '', lesson: '', review: '', solved: '', ...extra });
// A workspace saved by the previous version: its problems live inside the workspace document.
const oldWorkspace = {
  format: 1, sample: false, name: 'Learner', theme: 'light', accent: '#b4532a', autoplay: true, speed: 1, daily: 90, weekly: 10,
  timer: { focus: 25, short: 5, long: 15, every: 4, auto: false, sound: true, notify: false },
  courses: [], categories: [], links: [], quizzes: [], tasks: [], notes: [], log: {},
  problems: [
    legacy('two-sum', 'Two Sum', 'Solved', { solved: '2026-11-02', approach: 'Look up the complement in a hash map.',
      solution: 'unordered_map<int, int> seen;', time: 'O(n)', space: 'O(n)' }),
    legacy('binary-search', 'Binary Search', 'Revisit', { review: dayKey(-1) }),
    legacy('graph-valid-tree', 'Graph Valid Tree', 'Attempted', { difficulty: 'Medium', topics: 'Graphs' }),
  ],
};
const cloud = { table: false, fail: false, workspace: { version: 4, data: oldWorkspace }, records: new Map(), calls: [], clock: 0 };
const stamp = () => new Date(Date.now() + cloud.clock++ * 1000).toISOString();
const rowsOf = kind => [...cloud.records.values()].filter(row => row.kind === kind);

async function answer(route) {
  const request = route.request();
  const url = new URL(request.url());
  const method = request.method();
  const query = url.searchParams;
  const send = (status, body, headers = {}) => route.fulfill({ status, body: body === undefined ? '' : JSON.stringify(body),
    headers: { 'access-control-allow-origin': '*', 'access-control-expose-headers': 'content-range', 'content-type': 'application/json', ...headers } });
  if (url.pathname === '/auth/v1/token') {
    return send(200, { access_token: token(), token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: 'refresh', user });
  }
  if (url.pathname === '/auth/v1/user') return send(200, user);
  if (url.pathname === '/auth/v1/logout') return send(204);
  if (url.pathname === '/rest/v1/study_members') return send(200, [{ user_id: user.id }]);
  if (url.pathname === '/rest/v1/study_workspaces') {
    if (method === 'GET') {
      const after = Number((query.get('version') || 'gt.0').slice(3));
      return send(200, cloud.workspace.version > after ? [cloud.workspace] : []);
    }
    const body = request.postDataJSON();
    cloud.calls.push({ table: 'workspace', method });
    if (method === 'PATCH' && cloud.workspace.version !== Number(query.get('version').slice(3))) {
      return send(406, { code: 'PGRST116', details: 'The result contains 0 rows', hint: null, message: 'Cannot coerce the result to a single JSON object' });
    }
    cloud.workspace = { version: body.version, data: body.data };
    return send(method === 'POST' ? 201 : 200, { version: body.version });
  }
  if (url.pathname === '/rest/v1/study_records') {
    assert.equal(request.headers().authorization?.startsWith('Bearer '), true, 'requests carry the member’s session');
    // What Supabase answers while the table has not been created yet.
    if (!cloud.table) return send(404, { code: 'PGRST205', details: null, hint: null, message: "Could not find the table 'public.study_records' in the schema cache" });
    if (method === 'GET' && query.get('select') === 'updated_at') {
      const rows = [...cloud.records.values()].sort((a, b) => b.updated_at.localeCompare(a.updated_at));
      return send(200, rows.slice(0, 1).map(row => ({ updated_at: row.updated_at })), { 'content-range': rows.length ? `0-0/${rows.length}` : '*/0' });
    }
    if (method === 'GET') {
      assert.equal(query.get('user_id'), `eq.${user.id}`);
      assert.equal(query.get('order'), 'kind.asc,id.asc');
      const offset = Number(query.get('offset') || 0);
      const rows = [...cloud.records.values()].sort((a, b) => a.kind.localeCompare(b.kind) || a.id.localeCompare(b.id));
      cloud.calls.push({ table: 'records', method, offset });
      return send(200, rows.slice(offset, offset + Number(query.get('limit') || 1000)).map(({ kind, id, data }) => ({ kind, id, data })));
    }
    if (cloud.fail) {
      cloud.calls.push({ table: 'records', method, failed: true });
      return send(500, { code: 'XX000', details: null, hint: null, message: 'the database is having a moment' });
    }
    if (method === 'POST') {
      const rows = request.postDataJSON();
      assert.equal(query.get('on_conflict'), 'user_id,kind,id');
      assert.match(request.headers().prefer || '', /resolution=merge-duplicates/);
      for (const row of rows) {
        assert.equal(row.user_id, user.id);
        assert.equal(row.data.id, row.id, 'the row id matches the record inside it');
        cloud.records.set(`${row.kind}/${row.id}`, { kind: row.kind, id: row.id, data: row.data, updated_at: stamp() });
      }
      cloud.calls.push({ table: 'records', method, rows: rows.map(row => `${row.kind}/${row.id}`) });
      return send(201);
    }
    if (method === 'DELETE') {
      const kind = query.get('kind').slice(3);
      const ids = query.get('id').slice(4, -1).split(',').map(value => value.replace(/^"|"$/g, ''));
      ids.forEach(id => cloud.records.delete(`${kind}/${id}`));
      cloud.calls.push({ table: 'records', method, rows: ids.map(id => `${kind}/${id}`) });
      return send(204);
    }
  }
  return send(404, { message: `No stand-in for ${method} ${url.pathname}` });
}

// ---------- The test ----------
const browser = await chromium.launch({ executablePath: browserPath, headless: true });
const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
await context.route(`${host}/**`, answer);
const page = await context.newPage();
page.setDefaultTimeout(12000);
page.on('dialog', dialog => dialog.accept());
const errors = [];
page.on('pageerror', error => errors.push(String(error)));
page.on('console', message => {
  // The browser logs the failed requests this test provokes on purpose (missing table, a failing save).
  if (message.type() === 'error' && !/Failed to load resource/.test(message.text())) errors.push(message.text());
});
const dialog = page.locator('[role="dialog"]');
const rows = page.locator('.dp-row:not(.dp-head)');
const results = [];
async function step(name, run) {
  try {
    await run();
    results.push(`PASS ${name}`);
  } catch (error) {
    results.push(`FAIL ${name}: ${String(error.message || error).split('\n')[0]}`);
    await page.screenshot({ path: `screenshots/fail-cloud-${results.length}.png` }).catch(() => {});
  }
  console.log(results.at(-1));
}
const go = async route => {
  await page.evaluate(target => { location.hash = target; }, route);
  await page.waitForTimeout(350);
};
async function until(check, label, timeout = 8000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    if (check()) return;
    await page.waitForTimeout(100);
  }
  assert.fail(`timed out waiting for ${label}`);
}
const writes = from => cloud.calls.slice(from).filter(call => call.method !== 'GET');

await step('a member signs in, and old problems still show on the dashboard before the database update', async () => {
  await page.goto(`${base}/app`, { waitUntil: 'networkidle' });
  await page.locator('input[name="email"]').fill(user.email);
  await page.locator('input[name="password"]').fill('correct horse battery');
  await page.locator('button:has-text("Sign in")').click();
  await page.locator('.page h1:has-text("Learner")').waitFor();
  await page.locator('.review-row', { hasText: 'Binary Search' }).waitFor();
});

await step('the DSA section explains the one-time database update and changes nothing until it is done', async () => {
  await go('dsa');
  await page.locator('.setup-card').waitFor();
  assert.match(await page.locator('.setup-sql').textContent(), /create table if not exists public\.study_records/);
  assert.equal(await page.locator('.setup-steps a').getAttribute('href'), 'https://supabase.com/dashboard/project/studyostest/sql/new');
  await page.locator('.setup-card button:has-text("Check again")').click();
  await page.locator('.setup-card .error:has-text("not there yet")').waitFor();
  assert.equal(writes(0).length, 0, 'nothing was written');
  assert.equal(cloud.workspace.data.problems.length, 3);
});

await step('after the update, old problems move over once, with what is known and nothing invented', async () => {
  cloud.table = true;
  await page.locator('.setup-card button:has-text("Check again")').click();
  await page.locator('.ov-grid').waitFor();
  await go('dsa/problems');
  await rows.first().waitFor();
  assert.equal(await rows.count(), 3);
  await until(() => cloud.records.size === 4, 'three problems and the settings record');
  assert.deepEqual([...cloud.records.keys()].sort(), ['problem/binary-search', 'problem/graph-valid-tree', 'problem/two-sum', 'setting/main']);
  const sum = cloud.records.get('problem/two-sum').data;
  assert.deepEqual([sum.status, sum.solved, sum.legacy, sum.confidence, sum.topics], ['Solved', '2026-11-02', true, 0, ['Arrays', 'Hashing']]);
  assert.deepEqual([sum.solutions.length, sum.solutions[0].code, sum.solutions[0].approach, sum.solutions[0].time], [1, 'unordered_map<int, int> seen;', 'Look up the complement in a hash map.', 'O(n)']);
  const search = cloud.records.get('problem/binary-search').data;
  assert.deepEqual([search.status, search.revision.on, search.revision.due, search.revision.history], ['Needs Revision', true, dayKey(-1), []]);
  assert.equal(cloud.records.get('problem/graph-valid-tree').data.status, 'Attempting');
  assert.equal(rowsOf('attempt').length, 0, 'no attempts were made up');
  assert.ok(cloud.records.get('setting/main').data.legacy > 0, 'the move is remembered, so deleted problems cannot come back');
  assert.equal(cloud.workspace.data.problems.length, 3, 'the old list is left in the workspace as it was');
  await until(() => cloud.workspace.data.tasks.some(task => task.id === `dsa-rev-${today}`), 'the review block in the planner');

  await page.locator('.dp-name a:has-text("Two Sum")').click();
  await page.locator('.dp-hero h1:has-text("Two Sum")').waitFor();
  assert.equal(await page.locator('aside .numbers div:has-text("Attempts") dd').innerText(), '0');
  assert.match(await page.locator('.dp-layout aside').innerText(), /Solved before tracking/);
  await page.locator('.dp-tabs button:has-text("Solutions")').click();
  assert.match(await page.locator('.code-view pre').innerText(), /unordered_map<int, int> seen;/);
  await page.locator('.dp-tabs button:has-text("Attempts")').click();
  assert.match(await page.locator('.notice').innerText(), /without a recorded attempt[\s\S]*old tracker/);
  // The one solved problem reaches the first achievement level, which is noted in the settings record.
  await until(() => cloud.records.get('setting/main').data.awards?.solved?.length === 1, 'the first achievement in the settings record');
  assert.deepEqual(cloud.records.get('setting/main').data.awards, { solved: [today] });
  assert.equal(cloud.records.size, 4, 'in the same record, not a new one');
});

let added = '';
await step('saving one problem writes one record and leaves the workspace document alone', async () => {
  await go('dsa/problems');
  await rows.first().waitFor();
  const mark = cloud.calls.length;
  await page.locator('.page-head button:has-text("Add problem")').click();
  await dialog.locator('label:has-text("Problem name") input').fill('Daily Temperatures');
  await dialog.locator('button:has-text("Save problem")').click();
  await page.locator('.toast:has-text("Problem added")').waitFor();
  await until(() => rowsOf('problem').length === 4, 'the new problem in the database');
  added = rowsOf('problem').find(row => row.data.title === 'Daily Temperatures').id;
  await page.waitForTimeout(1500);
  assert.deepEqual(writes(mark), [{ table: 'records', method: 'POST', rows: [`problem/${added}`] }]);
});

await step('logging an attempt writes the attempt and its problem, and nothing else', async () => {
  const mark = cloud.calls.length;
  await page.locator('.dp-name a:has-text("Daily Temperatures")').click();
  await page.locator('.watch-card button:has-text("Log attempt")').click();
  await dialog.locator('label:has-text("Minutes spent") input').fill('22');
  await dialog.locator('button[type="submit"]').click();
  await page.locator('.toast:has-text("Attempt logged")').waitFor();
  await until(() => rowsOf('attempt').length === 1, 'the attempt in the database');
  const attempt = rowsOf('attempt')[0];
  assert.deepEqual([attempt.data.problem, attempt.data.seconds, attempt.data.outcome, attempt.data.date], [added, 1320, 'Solved', today]);
  assert.deepEqual(writes(mark).filter(call => call.table === 'records'), [{ table: 'records', method: 'POST', rows: [`problem/${added}`, `attempt/${attempt.id}`] }]);
  const saved = cloud.records.get(`problem/${added}`).data;
  assert.deepEqual([saved.status, saved.solved, saved.revision.on, saved.revision.due], ['Solved', today, true, dayKey(1)]);
  await until(() => cloud.workspace.data.tasks.some(task => task.id === `dsa-rev-${dayKey(1)}`), 'tomorrow’s review block');
});

await step('deleting a problem removes its row and its attempts', async () => {
  const mark = cloud.calls.length;
  await page.locator('.dp-hero button:has-text("Edit")').click();
  await dialog.locator('button[aria-label="Delete this problem"]').click();
  await page.locator('[role="alertdialog"]').getByRole('button', { name: 'Delete', exact: true }).click();
  await page.locator('.toast:has-text("Problem deleted")').waitFor();
  await until(() => rowsOf('problem').length === 3 && rowsOf('attempt').length === 0, 'the rows to be removed');
  assert.deepEqual(writes(mark).filter(call => call.table === 'records').map(call => call.method), ['DELETE', 'DELETE']);
});

await step('a reload reads every record back', async () => {
  await page.reload({ waitUntil: 'networkidle' });
  await rows.first().waitFor();
  assert.equal(await rows.count(), 3);
  assert.equal(await page.locator('.setup-card').count(), 0);
});

await step('a change made on another device appears when this tab is looked at again', async () => {
  const copy = structuredClone(cloud.records.get('problem/two-sum').data);
  cloud.records.set('problem/from-phone', { kind: 'problem', id: 'from-phone', data: { ...copy, id: 'from-phone', title: 'Added on my phone' }, updated_at: stamp() });
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await rows.filter({ hasText: 'Added on my phone' }).waitFor();
  assert.equal(await rows.count(), 4);
});

await step('planner blocks already written by another device are picked up, not written again', async () => {
  const mark = cloud.calls.length;
  // On the other device the review of Binary Search was moved to tomorrow, and that device updated the planner.
  const search = cloud.records.get('problem/binary-search');
  cloud.records.set('problem/binary-search', { ...search, updated_at: stamp(),
    data: { ...search.data, revision: { ...search.data.revision, due: dayKey(1) } } });
  const block = { id: `dsa-rev-${dayKey(1)}`, title: 'DSA revision · 1 problem', type: 'Revision', date: dayKey(1), time: '', minutes: 10, done: false,
    lesson: '', start: 0, end: 0, generated: false };
  cloud.workspace = { version: cloud.workspace.version + 1,
    data: { ...cloud.workspace.data, tasks: [...cloud.workspace.data.tasks.filter(task => !task.id.startsWith('dsa-rev-')), block] } };
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await rows.filter({ hasText: 'Binary Search' }).filter({ hasText: 'Tomorrow' }).waitFor();
  await page.waitForTimeout(2500);
  assert.equal(writes(mark).filter(call => call.table === 'workspace').length, 0, 'this tab had nothing left to write');
  assert.equal(await page.locator('.sync-alert').count(), 0, 'and no conflict was raised');
  await go('planner');
  assert.equal(await page.locator('.task-row', { hasText: 'DSA revision' }).count(), 0, 'today’s block is gone');
  await go('dsa/problems');
  await rows.first().waitFor();
});

await step('a pattern of your own and a changed goal are each one record', async () => {
  await go('dsa/patterns');
  await page.locator('.pattern-card').first().waitFor();
  assert.equal(rowsOf('pattern').length, 0, 'the built-in library is not stored per member');
  let mark = cloud.calls.length;
  await page.locator('.page-head button:has-text("New pattern")').click();
  await dialog.locator('label:has-text("Pattern name") input').fill('Meet in the middle');
  await dialog.locator('button:has-text("Save pattern")').click();
  await page.locator('.toast:has-text("Pattern added")').waitFor();
  await until(() => rowsOf('pattern').length === 1, 'the pattern in the database');
  const pattern = rowsOf('pattern')[0];
  assert.deepEqual([pattern.data.name, pattern.data.base, pattern.data.hidden], ['Meet in the middle', '', false]);
  await page.waitForTimeout(1500);
  assert.deepEqual(writes(mark), [{ table: 'records', method: 'POST', rows: [`pattern/${pattern.id}`] }]);

  // Removing a built-in pattern stores a small marker; restoring it deletes the marker again.
  await go('dsa/patterns/kadane');
  await page.locator('aside button:has-text("Remove from my library")').click();
  await page.locator('[role="alertdialog"] button:has-text("Remove")').click();
  await until(() => rowsOf('pattern').some(row => row.data.base === 'kadane' && row.data.hidden), 'the marker for the removed pattern');
  await page.locator('.removed-patterns summary').click();
  await page.locator('.removed-patterns button:has-text("Restore")').click();
  await until(() => rowsOf('pattern').length === 1, 'the marker to be deleted');

  mark = cloud.calls.length;
  await go('dsa/settings');
  await page.locator('.settings label:has-text("Minutes a day") input').fill('30');
  await until(() => cloud.records.get('setting/main').data.goals?.minutes === 30, 'the goal in the settings record');
  await page.waitForTimeout(1500);
  assert.deepEqual(writes(mark), [{ table: 'records', method: 'POST', rows: ['setting/main'] }]);
  await go('dsa/problems');
  await rows.first().waitFor();
});

await step('rating a flashcard writes that one card, and a list of your own is one record that progress never touches', async () => {
  await go('dsa/cards');
  await page.locator('.offer').first().waitFor();
  assert.equal(rowsOf('card').length, 0, 'the starter deck is not stored until you add it');
  let mark = cloud.calls.length;
  await page.locator('.offer', { hasText: 'DSA essentials' }).locator('button').click();
  await until(() => rowsOf('card').length === 40, 'the deck in the database');
  await page.waitForTimeout(1500);
  assert.deepEqual(writes(mark).map(call => [call.table, call.method, call.rows.length]), [['records', 'POST', 40]], 'forty cards go up in one request');
  mark = cloud.calls.length;
  await page.locator('.page-head a:has-text("Study · 10")').click();
  await page.locator('.recall').waitFor();
  await page.keyboard.press('Space');
  await page.locator('.rate-row').waitFor();
  await page.keyboard.press('3');
  await until(() => rowsOf('card').some(row => row.data.revision.history.length === 1), 'the review in the database');
  await page.waitForTimeout(1500);
  const rated = rowsOf('card').find(row => row.data.revision.history.length === 1);
  assert.deepEqual(writes(mark), [{ table: 'records', method: 'POST', rows: [`card/${rated.id}`] }]);
  assert.deepEqual([rated.data.revision.history[0].rating, rated.data.revision.due, rated.data.source], ['Good', dayKey(1), 'starter:hash-map-cost']);

  mark = cloud.calls.length;
  await go('dsa/roadmaps');
  assert.equal(rowsOf('sheet').length, 0, 'the built-in lists are not stored per member');
  await page.locator('.page-head button:has-text("New list")').click();
  await dialog.locator('label:has-text("List name") input').fill('Week one');
  await dialog.locator('textarea.sheet-paste').fill('Two Sum\nhttps://leetcode.com/problems/3sum/ Medium');
  await dialog.locator('button:has-text("Save list")').click();
  await until(() => rowsOf('sheet').length === 1, 'the list in the database');
  const list = rowsOf('sheet')[0];
  assert.deepEqual(list.data.sections, [{ name: '', items: [{ title: 'Two Sum', url: '', difficulty: '' }, { title: '3sum', url: 'https://leetcode.com/problems/3sum/', difficulty: 'Medium' }] }]);
  await page.waitForTimeout(1500);
  assert.deepEqual(writes(mark), [{ table: 'records', method: 'POST', rows: [`sheet/${list.id}`] }]);
  assert.equal(await page.locator('.sheet-row', { hasText: 'Two Sum' }).getAttribute('data-done'), 'true', 'the old problem counts, found by its name');

  // Ticking an item writes the problem and the settings (the list is now followed). The list itself is not written again.
  mark = cloud.calls.length;
  await page.locator('.sheet-row', { hasText: '3sum' }).locator('.tick').click();
  await until(() => rowsOf('problem').some(row => row.data.title === '3sum' && row.data.status === 'Solved'), 'the ticked problem in the database');
  await page.waitForTimeout(1500);
  const ticked = rowsOf('problem').find(row => row.data.title === '3sum');
  assert.deepEqual(writes(mark).filter(call => call.table === 'records').flatMap(call => call.rows).sort(), [`problem/${ticked.id}`, 'setting/main']);
  assert.deepEqual([ticked.data.sheet, ticked.data.difficulty, ticked.data.platform, ticked.data.revision.on], ['Week one', 'Medium', 'LeetCode', true]);
  assert.deepEqual(cloud.records.get('setting/main').data.following, [list.id]);
  assert.equal(cloud.records.get(`sheet/${list.id}`).updated_at, list.updated_at, 'progress is read from the tracker, not stored in the list');
  await go('dsa/problems');
  await rows.first().waitFor();
});

await step('a task marked not completed is saved with the workspace, also one written before the mark existed', async () => {
  // Another device, still on the previous version, planned a task: it carries no not-completed mark at all.
  const task = { id: 'bca', title: 'BCA - Software Engineering', type: 'Study', date: dayKey(), time: '00:00', minutes: 1, done: false,
    lesson: '', start: 0, end: 0, generated: false };
  cloud.workspace = { version: cloud.workspace.version + 1, data: { ...cloud.workspace.data, tasks: [...cloud.workspace.data.tasks, task] } };
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await go('dashboard');
  const row = page.locator('.today-row', { hasText: 'BCA - Software Engineering' });
  const status = row.locator('button.status');
  await row.waitFor();
  assert.match(await status.innerText(), /^Overdue/);
  await page.waitForTimeout(1500);
  const mark = cloud.calls.length;
  await status.click();
  await row.locator('.state-menu').getByRole('button', { name: 'Not done', exact: true }).click();
  assert.match(await status.innerText(), /^Not done/);
  await until(() => cloud.workspace.data.tasks.some(saved => saved.id === 'bca' && saved.missed === true && saved.done === false), 'the mark in the workspace document');
  await page.waitForTimeout(1500);
  assert.deepEqual(writes(mark), [{ table: 'workspace', method: 'PATCH' }], 'one write of the workspace, and no DSA record');
  await page.reload({ waitUntil: 'networkidle' });
  await row.waitFor();
  assert.match(await status.innerText(), /^Not done/, 'it is still marked after a reload');
  assert.equal(await row.locator('.checkbox').getAttribute('aria-label'), 'Reopen BCA - Software Engineering');
  await go('dsa/problems');
  await rows.first().waitFor();
});

await step('a college subject is one record: a ticked topic writes it alone, and its plan goes into the workspace', async () => {
  await go('subjects');
  await page.locator('.page-head button:has-text("Add subject")').click();
  await dialog.locator('label:has-text("Subject name") input').fill('Software Engineering');
  await dialog.locator('label:has-text("Exam date") input').fill(dayKey(6));
  await dialog.locator('textarea.syllabus').fill('Unit 1\n- Software crisis\n- Life cycle\n\nUnit 2');
  let mark = cloud.calls.length;
  await dialog.locator('button[type="submit"]').click();
  await until(() => rowsOf('subject').length === 1, 'the subject in the database');
  const subject = rowsOf('subject')[0];
  assert.deepEqual([subject.data.name, subject.data.exam, subject.data.units.map(unit => [unit.title, unit.topics.length])],
    ['Software Engineering', dayKey(6), [['Unit 1', 2], ['Unit 2', 0]]]);
  await page.waitForTimeout(1500);
  assert.deepEqual(writes(mark), [{ table: 'records', method: 'POST', rows: [`subject/${subject.id}`] }]);

  mark = cloud.calls.length;
  await page.locator('.topic', { hasText: 'Software crisis' }).click();
  await until(() => cloud.records.get(`subject/${subject.id}`).data.units[0].topics[0].done === true, 'the tick in the database');
  await page.waitForTimeout(1500);
  assert.deepEqual(writes(mark), [{ table: 'records', method: 'POST', rows: [`subject/${subject.id}`] }], 'the workspace document is left alone');

  // One topic and one unit are left, with six days to the exam: two study blocks and the two revision days.
  mark = cloud.calls.length;
  await page.locator('.page-head button:has-text("Plan for the exam")').click();
  await dialog.locator('button[type="submit"]').click();
  await until(() => cloud.workspace.data.tasks.some(task => task.subject === subject.id), 'the planned blocks in the workspace');
  const blocks = cloud.workspace.data.tasks.filter(task => task.subject === subject.id);
  assert.deepEqual(blocks.map(task => [task.type, task.generated, task.unit === undefined]),
    [['Study', true, false], ['Study', true, false], ['Revision', true, true], ['Revision', true, true]]);
  await page.waitForTimeout(1500);
  assert.deepEqual(writes(mark), [{ table: 'workspace', method: 'PATCH' }], 'and the subject record is not written again');
  await page.reload({ waitUntil: 'networkidle' });
  await page.locator('.topic[aria-pressed="true"]', { hasText: 'Software crisis' }).waitFor();
  assert.equal(await page.locator('.subject-blocks small.muted').first().innerText(), '4 planned blocks waiting');
  await go('dsa/problems');
  await rows.first().waitFor();
});

await step('a weekly review is one record for its week, and planning a task again writes the workspace', async () => {
  await go('analytics/review');
  await page.locator('.stat-strip').waitFor();
  const thisMonday = dayKey(-((new Date().getDay() + 6) % 7));
  let mark = cloud.calls.length;
  await page.locator('label:has-text("What went well") textarea').fill('The subjects are in.');
  await page.locator('input[aria-label="Priority 1"]').fill('Software Engineering, unit 1');
  await page.locator('button:has-text("Save review")').click();
  await until(() => rowsOf('review').length === 1, 'the review in the database');
  const saved = rowsOf('review')[0];
  const week = cloud.workspace.data.tasks.filter(task => task.date >= thisMonday && task.date <= dayKey(6 - ((new Date().getDay() + 6) % 7)));
  assert.deepEqual([saved.id, saved.data.well, saved.data.priorities, saved.data.planned, saved.data.missed],
    [thisMonday, 'The subjects are in.', ['Software Engineering, unit 1'], week.length, week.filter(task => task.missed).length]);
  await page.waitForTimeout(1500);
  assert.deepEqual(writes(mark), [{ table: 'records', method: 'POST', rows: [`review/${thisMonday}`] }]);

  // The task marked not completed earlier is planned again: its copy and the mark on the original go into the workspace.
  mark = cloud.calls.length;
  await page.locator('button[aria-label="Plan BCA - Software Engineering again"]').click();
  await until(() => cloud.workspace.data.tasks.filter(task => task.title === 'BCA - Software Engineering').length === 2, 'the copy in the workspace');
  const [original, copy] = cloud.workspace.data.tasks.filter(task => task.title === 'BCA - Software Engineering');
  assert.deepEqual([original.missed, original.carried, copy.date, copy.missed, copy.carried], [true, true, dayKey(7), false, undefined]);
  await page.waitForTimeout(1500);
  assert.deepEqual(writes(mark), [{ table: 'workspace', method: 'PATCH' }]);
  await go('dsa/problems');
  await rows.first().waitFor();
});

await step('a study session is kept on this device while it runs, and is one record once it is saved', async () => {
  await go('dashboard');
  await page.locator('.page-head button:has-text("Start studying")').click();
  await dialog.locator('label:has-text("Main work") select').selectOption('free');
  // Whatever is due in this workspace is left out, so the session is its main work alone.
  const leave = dialog.locator('.auto-plan button[aria-label^="Leave out"]');
  while (await leave.count()) await leave.first().click();
  assert.deepEqual(await dialog.locator('.auto-plan li').evaluateAll(steps => steps.map(each => each.dataset.kind)), ['free']);
  let mark = cloud.calls.length;
  await dialog.locator('button[type="submit"]').click();
  const bar = page.locator('.auto-bar');
  await bar.waitFor();
  assert.match(await bar.innerText(), /^Step 1 of 1 · [^\n]+\s+Free study\s+(25:00|24:5\d)/);
  const live = await page.evaluate(key => JSON.parse(localStorage.getItem(key) || 'null'), `studyos.session.${user.id}`);
  assert.deepEqual([live.minutes, live.index, live.ended, live.steps.map(each => each.kind)], [25, 0, false, ['free']], 'kept under the member’s own key');
  await page.waitForTimeout(1500);
  assert.deepEqual(writes(mark).filter(call => call.table === 'records'), [], 'a session under way writes no record');

  // Two minutes on: the saved clock is moved back, as if the tab had been closed for that long, and the page is opened again.
  await page.evaluate(() => {
    const clock = JSON.parse(localStorage.getItem('studyos.timer'));
    localStorage.setItem('studyos.timer', JSON.stringify({ ...clock, until: clock.until - 125000 }));
  });
  await page.reload({ waitUntil: 'networkidle' });
  await bar.waitFor();
  assert.match(await bar.innerText(), /^Step 1 of 1 · [^\n]+\s+Free study\s+22:[45]\d/);
  await bar.locator('button[aria-label="End the session"]').click();
  await page.locator('[role="alertdialog"] button:has-text("End session")').click();
  assert.match(await dialog.locator('.auto-total').innerText(), /^2m\s+of study in a session planned for 25m$/);
  await dialog.locator('label:has-text("One line about this session") input').fill('Read ahead for tomorrow.');
  mark = cloud.calls.length;
  await dialog.locator('button:has-text("Save session")').click();
  await until(() => rowsOf('session').length === 1, 'the session in the database');
  const saved = rowsOf('session')[0];
  assert.deepEqual([saved.id, saved.data.date, saved.data.minutes, saved.data.note, saved.data.steps.map(each => [each.kind, each.title, each.minutes, each.done])],
    [live.id, today, 25, 'Read ahead for tomorrow.', [['free', 'Free study', 25, false]]]);
  assert.ok(saved.data.seconds >= 125 && saved.data.seconds < 185 && saved.data.steps[0].seconds === saved.data.seconds, `two minutes of study, not ${saved.data.seconds}s`);
  await page.waitForTimeout(1500);
  assert.deepEqual(writes(mark).filter(call => call.table === 'records'), [{ table: 'records', method: 'POST', rows: [`session/${saved.id}`] }]);
  assert.equal(await page.evaluate(key => localStorage.getItem(key), `studyos.session.${user.id}`), null);

  // Its week lists it, and deleting it there removes the one row.
  await go(`analytics/review/${today}`);
  const kept = page.locator('.session-row');
  await kept.waitFor();
  assert.match((await kept.innerText()).replace(/\s+/g, ' '), / · 2m of study 0 of 1 step seen through · planned for 25m Read ahead for tomorrow\.$/);
  mark = cloud.calls.length;
  await kept.locator('button[aria-label="Delete this session"]').click();
  await page.locator('[role="alertdialog"] button:has-text("Delete")').click();
  await until(() => rowsOf('session').length === 0, 'the session gone from the database');
  await kept.waitFor({ state: 'detached' });
  await page.waitForTimeout(1500);
  assert.deepEqual(writes(mark).filter(call => call.table === 'records'), [{ table: 'records', method: 'DELETE', rows: [`session/${saved.id}`] }]);
  await go('dsa/problems');
  await rows.first().waitFor();
});

await step('a failed save is shown, retried, and blocks signing out until it is through', async () => {
  cloud.fail = true;
  await rows.filter({ hasText: 'Graph Valid Tree' }).locator('.dp-star').click();
  const alert = page.locator('.sync-alert.second');
  await alert.waitFor();
  assert.equal(cloud.records.get('problem/graph-valid-tree').data.favorite, false);
  await go('settings');
  await page.locator('button:has-text("Sign out")').click();
  await page.locator('.toast:has-text("Wait for your changes to save")').waitFor();
  cloud.fail = false;
  await alert.locator('button:has-text("Retry")').click();
  await alert.waitFor({ state: 'detached' });
  assert.equal(cloud.records.get('problem/graph-valid-tree').data.favorite, true, 'the change reached the database');
  await page.locator('button:has-text("Sign out")').click();
  await page.locator('input[name="email"]').waitFor();
});

await browser.close();
if (errors.length) console.log('Console errors:\n' + errors.slice(0, 10).join('\n'));
if (results.some(result => result.startsWith('FAIL')) || errors.length) process.exit(1);
