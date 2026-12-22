// End-to-end smoke test against a running StudyOS server in local mode.
// Usage: BASE_URL=http://127.0.0.1:3000 npm run test:browser
// ONLY='part of a step name' runs just the steps whose name contains it. That suits the steps that bring a workspace of
// their own; the steps in the demo workspace build on one another.
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

const base = process.env.BASE_URL || 'http://127.0.0.1:3000';
const browserPath = [
  process.env.BROWSER_PATH,
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
].find(path => path && existsSync(path));
const browser = await chromium.launch({ executablePath: browserPath, headless: true });
const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await context.newPage();
page.setDefaultTimeout(12000);
page.on('dialog', d => d.accept());
const errors = [];
page.on('pageerror', e => errors.push(String(e)));
page.on('console', m => {
  if (m.type() === 'error' && !/youtube|googlevideo|doubleclick|ERR_BLOCKED/i.test(m.text())) errors.push(m.text());
});
const dialog = page.locator('[role="dialog"]');
const results = [];
async function step(name, run, target = page) {
  if (process.env.ONLY && !name.includes(process.env.ONLY)) return;
  try {
    await run();
    results.push(`PASS ${name}`);
  } catch (error) {
    // The first lines of the message: for a failed comparison they carry what was found and what was expected.
    results.push(`FAIL ${name}: ${String(error.message || error).split('\n').filter(line => line.trim()).slice(0, 12).join(' | ')}`);
    await target.screenshot({ path: `screenshots/fail-${results.length}.png` }).catch(() => {});
  }
  console.log(results.at(-1));
}
const go = async route => {
  await page.evaluate(r => { location.hash = r; }, route);
  await page.waitForTimeout(350);
};

await page.goto(`${base}/app`, { waitUntil: 'networkidle' });
await page.waitForSelector('.page h1');

await step('home page presents StudyOS and sends visitors, members and old links to the app', async () => {
  const site = await context.newPage();
  await site.goto(base, { waitUntil: 'networkidle' });
  assert.match(await site.locator('h1').innerText(), /YouTube playlists/);
  for (const id of ['how', 'features', 'ai', 'limits', 'faq']) assert.equal(await site.locator(`#${id}`).count(), 1, `section ${id}`);
  assert.equal(await site.locator('.lp-window img').count(), 6, 'six product clips');
  assert.equal(await site.locator('.lp-grid .lp-card').count(), 9, 'nine feature groups');
  assert.equal(await site.locator('.lp-limits .lp-card').count(), 4, 'four limits');
  const clip = await site.request.get(`${base}/landing/dashboard.webp`);
  assert.equal(clip.status(), 200);
  await site.locator('.lp-nav a.btn').click();
  await site.waitForURL(/\/app$/);
  // A signed-in member skips the home page, unless they ask for it; old "#route" links keep working.
  await site.evaluate(() => localStorage.setItem('sb-example-auth-token', '{}'));
  await site.goto(base);
  await site.waitForURL(/\/app$/);
  await site.goto(`${base}/?home`);
  await site.locator('.lp-hero h1').waitFor();
  await site.evaluate(() => localStorage.removeItem('sb-example-auth-token'));
  await site.goto(`${base}/#planner`);
  await site.waitForURL(/\/app#planner$/);
  await site.close();
});

await step('dashboard greets the demo learner', async () => {
  assert.match(await page.locator('.page h1').innerText(), /Alex/);
  // Four planned tasks, plus the day's DSA reviews as one block once the DSA records have loaded.
  await page.locator('.today-row', { hasText: 'DSA revision · 2 problems' }).waitFor();
  assert.equal(await page.locator('.today-row').count(), 5);
  assert.equal(await page.locator('.review-row', { hasText: 'DSA review' }).count(), 2, 'problems due for review');
  assert.equal(await page.locator('.review-row', { hasText: '5 flashcards' }).count(), 1, 'and the flashcards that are due');
  assert.deepEqual(await page.locator('.exam-row b').allInnerTexts(), ['Software Engineering', 'Database Management Systems'], 'the exams of the demo semester, nearest first');
  assert.ok(await page.locator('.segment').count() >= 3, 'time breakdown by category');
  assert.equal(await page.locator('.gantt-row').count(), 4);
  assert.equal(await page.locator('.glass-item').count(), 3);
  assert.ok(await page.locator('.activity-card button.heat-cell').count() > 350, 'year of activity cells');
  await page.locator('.activity-card .segmented button:has-text("30 weeks")').click();
  assert.equal(await page.locator('.activity-card .heat-week').count(), 30);
  await page.locator('.activity-card button.heat-cell[data-today="true"]').hover();
  await page.locator('.heat-tip').waitFor();
});

await step('the sidebar links to SPARK OS, which opens in a tab of its own', async () => {
  // The other site is answered here, so this does not depend on it being up.
  await context.route('https://sparkos-iota.vercel.app/**', route => route.fulfill({ contentType: 'text/html', body: '<title>SPARK OS</title>' }));
  const link = page.locator('.sidebar a.app-link');
  assert.deepEqual([await link.getAttribute('href'), await link.getAttribute('target'), await link.getAttribute('rel'), await link.getAttribute('aria-label')],
    ['https://sparkos-iota.vercel.app/', '_blank', 'noreferrer', 'Open SPARK OS in a new tab']);
  assert.equal((await link.innerText()).trim(), 'SPARK OS');
  assert.equal(await link.locator('img').evaluate(img => img.complete && img.naturalWidth > 0), true, 'its mark is served by StudyOS itself');
  assert.equal(await page.locator('.sidebar nav > *').last().getAttribute('class'), 'nav-link app-link', 'it comes after StudyOS’s own pages');
  const here = page.url();
  const [opened] = await Promise.all([context.waitForEvent('page'), link.click()]);
  await opened.waitForURL('https://sparkos-iota.vercel.app/');
  assert.equal(await opened.title(), 'SPARK OS');
  await opened.close();
  assert.equal(page.url(), here, 'StudyOS stays open where it was');
  // With the sidebar folded, the mark alone is the link.
  await page.locator('.topbar button[aria-label="Toggle sidebar"]').click();
  await page.locator('.app-shell.slim').waitFor();
  assert.equal((await link.innerText()).trim(), '');
  assert.equal(await link.locator('img').isVisible(), true);
  await page.locator('.topbar button[aria-label="Toggle sidebar"]').click();
  await page.keyboard.press('Control+k');
  await page.locator('input[aria-label="Quick access"]').fill('spark');
  assert.match(await page.locator('.command-list button').first().innerText(), /SPARK OS\s*Opens in a new tab/);
  const [again] = await Promise.all([context.waitForEvent('page'), page.keyboard.press('Enter')]);
  await again.waitForURL('https://sparkos-iota.vercel.app/');
  await again.close();
  await dialog.waitFor({ state: 'detached' });
  await context.unroute('https://sparkos-iota.vercel.app/**');
});

await step('Ctrl+K finds and opens a lecture', async () => {
  await page.keyboard.press('Control+k');
  await page.locator('input[aria-label="Quick access"]').fill('binary search');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => location.hash.startsWith('#learn/course-1/lesson-1-2'));
});

await step('classroom captures a timestamped note and completion', async () => {
  await page.locator('button:has-text("Note at")').click();
  const editor = page.locator('.class-notes .tiptap');
  await editor.click();
  await page.keyboard.type('Loop invariant: answer stays inside the interval.');
  await page.locator('button:has-text("Mark complete")').click();
  await page.locator('button:has-text("Completed")').waitFor();
  await go('notes');
  await page.locator('.note-item:has-text("Loop invariant")').waitFor();
});

await step('manual YouTube entry creates a custom course', async () => {
  await go('courses');
  await page.locator('.page-head button:has-text("Add course")').click();
  await dialog.locator('input[aria-label="YouTube link"]').fill('https://www.youtube.com/watch?v=dQw4w9WgXcQ');
  await dialog.locator('button:has-text("Enter title manually")').click();
  await dialog.locator('label:has-text("Lecture title") input').fill('Manual lecture');
  await dialog.locator('label:has-text("Duration") input').fill('12');
  await dialog.getByRole('button', { name: 'Add', exact: true }).click();
  await dialog.locator('input[aria-label="Lecture 1 title"]').waitFor();
  await dialog.locator('label:has-text("Course name") input').fill('My custom course');
  await dialog.locator('button:has-text("Create course")').click();
  await page.locator('.library-course:has-text("My custom course")').waitFor();
});

await step('single video import reads public metadata', async () => {
  await page.locator('.page-head button:has-text("Add course")').click();
  await dialog.locator('input[aria-label="YouTube link"]').fill('https://youtu.be/aircAruvnKk');
  await dialog.getByRole('button', { name: 'Add', exact: true }).click();
  await dialog.locator('text=1 lecture added').waitFor({ timeout: 20000 });
  assert.notEqual(await dialog.locator('label:has-text("Course name") input').inputValue(), '');
  await dialog.locator('button:has-text("Create course")').click();
  await dialog.waitFor({ state: 'detached' });
});

await step('categories can be nested', async () => {
  await page.locator('button:has-text("Categories")').click();
  await dialog.locator('label:has-text("Category name") input').fill('Machine learning');
  await dialog.locator('label:has-text("Parent category") select').selectOption({ label: 'AI & ML' });
  await dialog.locator('button:has-text("Create category")').click();
  await dialog.locator('.scroll-box .line-row:has-text("AI & ML / Machine learning")').waitFor();
  await page.keyboard.press('Escape');
});

await step('auto-planner applies a schedule', async () => {
  await go('planner');
  await page.locator('button:has-text("Auto-plan")').click();
  await dialog.locator('text=about').first().waitFor();
  await dialog.locator('button:has-text("Apply plan")').click();
  await page.locator('.toast:has-text("study blocks added")').waitFor();
});

const problemRows = page.locator('.dp-row:not(.dp-head)');
const confirmBox = page.locator('[role="alertdialog"]');
await step('DSA tracker adds a problem from a pasted link, with a solution, a first attempt and a mistake', async () => {
  await go('dsa/problems');
  await problemRows.first().waitFor();
  assert.match(await page.locator('.problem-stats').innerText(), /3 \/ 9 solved/);
  await page.locator('.page-head button:has-text("Add problem")').click();
  await dialog.locator('label:has-text("Problem link") input').fill('https://leetcode.com/problems/valid-parentheses/description/');
  assert.equal(await dialog.locator('label:has-text("Problem name") input').inputValue(), 'Valid Parentheses', 'the name is read from the link');
  assert.equal(await dialog.locator('label:has-text("Platform") input').inputValue(), 'LeetCode');
  await dialog.locator('input[aria-label="Topics"]').fill('Stack');
  await dialog.locator('input[aria-label="Topics"]').press('Enter');
  await dialog.locator('.tag-chip:has-text("Stack")').waitFor();
  await dialog.locator('[role="tab"]:has-text("Solution")').click();
  await dialog.locator('select[aria-label="Language"]').selectOption('Python');
  await dialog.locator('textarea[aria-label="Solution code"]').fill('def isValid(s):\n    stack = []\n    return not stack');
  assert.ok(await dialog.locator('.code-edit .hljs-keyword').count() >= 2, 'code is coloured as you type');
  await dialog.locator('[role="tab"]:has-text("Attempt")').click();
  await dialog.locator('label.check:has-text("Log an attempt")').click();
  await dialog.locator('label:has-text("Minutes spent") input').fill('18');
  await dialog.locator('.confidence button:has-text("4")').click();
  await dialog.locator('label:has-text("Key insight") textarea').fill('Push openers, pop on a matching closer.');
  await dialog.locator('button:has-text("Add a mistake")').click();
  await dialog.locator('input[aria-label="Mistake 1"]').fill('Forgot the empty stack check');
  await dialog.locator('[role="tab"]:has-text("Revision")').click();
  assert.match(await dialog.locator('.plan-options [aria-checked="true"]').innerText(), /Automatically/);
  await dialog.locator('button:has-text("Save problem")').click();
  await page.locator('.toast:has-text("Problem added")').waitFor();
  const row = problemRows.filter({ hasText: 'Valid Parentheses' });
  assert.match(await row.innerText(), /Solved[\s\S]*Stack[\s\S]*Tomorrow/, 'solved from the attempt, with the first review tomorrow');
  assert.match(await page.locator('.problem-stats').innerText(), /4 \/ 10 solved/);
  await page.locator('.dsa-tabs button.dsa-tab').click();
  assert.equal(await page.locator('.more-pop a[data-tab="mistakes"] small').innerText(), '3', 'the mistake went to the mistake notebook');
  await page.keyboard.press('Escape');
});

await step('Save & add another keeps the form open, and a half-filled form asks before closing', async () => {
  await page.locator('.page-head button:has-text("Add problem")').click();
  const name = dialog.locator('label:has-text("Problem name") input');
  await dialog.locator('button:has-text("Save problem")').click();
  await dialog.locator('.error:has-text("Give the problem a name")').waitFor();
  await name.fill('Min Stack');
  await dialog.locator('button:has-text("Save & add another")').click();
  await page.locator('.toast:has-text("Problem added")').waitFor();
  assert.equal(await name.inputValue(), '', 'the form is ready for the next problem');
  await name.fill('Half typed');
  await page.keyboard.press('Escape');
  await confirmBox.locator('button:has-text("Keep editing")').click();
  assert.equal(await name.inputValue(), 'Half typed');
  await dialog.locator('button[aria-label="Close"]').click();
  await confirmBox.locator('button:has-text("Discard")').click();
  await dialog.waitFor({ state: 'detached' });
  assert.equal(await problemRows.filter({ hasText: 'Half typed' }).count(), 0);
  assert.equal(await problemRows.filter({ hasText: 'Min Stack' }).count(), 1);
});

await step('problems can be filtered, saved as a view, shown in chosen columns and changed together', async () => {
  await page.locator('.view-chips > button:has-text("To solve")').click();
  assert.equal(await problemRows.count(), 5);
  await page.locator('.toolbar button:has-text("Filters")').click();
  await page.locator('.filter-panel button.pick:has-text("Hard")').click();
  assert.equal(await problemRows.count(), 2);
  await page.locator('.view-chips > button[aria-label="Save this view"]').click();
  await page.locator('.save-pop input').fill('Hard ones to solve');
  await page.locator('.save-pop button:has-text("Save view")').click();
  await page.locator('.toast:has-text("View saved")').waitFor();
  await page.locator('.view-chips > button:has-text("All")').click();
  assert.equal(await problemRows.count(), 11);
  await page.locator('.saved-view button:has-text("Hard ones to solve")').click();
  assert.equal(await problemRows.count(), 2);
  await page.locator('.toolbar button:has-text("Columns")').click();
  await page.locator('.column-pop label:has-text("Solve method") input').check();
  await page.keyboard.press('Escape');
  assert.match(await page.locator('.dp-head').innerText(), /Solve method/);
  await page.locator('.dp-head input[type="checkbox"]').check();
  await page.locator('.bulk-bar select').selectOption('Attempting');
  await page.locator('.toast:has-text("Status updated · 2 problems")').waitFor();
  assert.equal(await problemRows.filter({ hasText: 'Attempting' }).count(), 2);
  await page.locator('.bulk-bar input').fill('Two pointers again');
  await page.locator('.bulk-bar input').press('Enter');
  await page.locator('.toast:has-text("added · 2 problems")').waitFor();
  await page.locator('.bulk-bar button:has-text("Clear")').click();
  await page.locator('.toolbar input[type="search"]').fill('two pointers again');
  assert.equal(await problemRows.count(), 2, 'search reaches topics');
  await page.waitForTimeout(400);
  await page.reload({ waitUntil: 'networkidle' });
  await page.locator('.saved-view button:has-text("Hard ones to solve")').waitFor();
  assert.match(await page.locator('.dp-head').innerText(), /Solve method/, 'columns are remembered');
  assert.equal(await problemRows.count(), 11, 'every problem was saved');
});

await step('a problem page times a solve, carries the time into the attempt and keeps every attempt', async () => {
  await page.locator('.dp-name a:has-text("Trapping Rain Water")').click();
  await page.locator('.dp-hero h1:has-text("Trapping Rain Water")').waitFor();
  assert.equal(await page.locator('aside .numbers div:has-text("Attempts") dd').innerText(), '2');
  await page.locator('.watch-card button:has-text("Start solving")').click();
  await page.waitForTimeout(2200);
  await go('dashboard');
  await page.locator('.watch-float:has-text("Trapping Rain Water")').waitFor();
  await page.reload({ waitUntil: 'networkidle' });
  await page.locator('.watch-float .float-clock').click();
  await page.locator('.watch-card[data-running="true"]').waitFor();
  await page.locator('.watch-card button:has-text("Log attempt")').click();
  assert.ok(Number(await dialog.locator('label:has-text("Seconds") input').inputValue()) >= 2, 'the stopwatch kept running through the page change and the reload');
  await dialog.locator('label:has-text("Help used") select').selectOption('Hint');
  assert.match(await dialog.locator('.method-line').innerText(), /solved with a hint/);
  assert.match(await dialog.locator('label:has-text("Status after this attempt") select option').first().innerText(), /Suggested · Solved/);
  await dialog.locator('button[type="submit"]').click();
  await page.locator('.toast:has-text("Attempt logged")').waitFor();
  assert.equal(await page.locator('.watch-time').innerText(), '0:00', 'logging the attempt clears the stopwatch');
  await page.locator('.dp-tabs button:has-text("Attempts")').click();
  assert.equal(await page.locator('.timeline li').count(), 3);
  assert.match(await page.locator('.dp-hero .st').innerText(), /Solved/);
  assert.match(await page.locator('.rev-card').innerText(), /Tomorrow/, 'solving it scheduled the first review');
  await page.locator('.timeline li').first().locator('button[aria-label^="Edit the attempt"]').click();
  await dialog.locator('.choice button:has-text("Stuck")').click();
  await dialog.locator('button[type="submit"]').click();
  await page.locator('.toast:has-text("Attempt updated")').waitFor();
  assert.equal(await page.locator('.timeline li').count(), 3, 'editing does not add an attempt');
  assert.match(await page.locator('.dp-hero .st').innerText(), /Stuck/);
  await page.locator('.dp-tabs button:has-text("Solutions")').click();
  await page.locator('button:has-text("Add a solution")').click();
  await dialog.locator('label:has-text("Solution name") input').fill('Two pointers');
  await dialog.locator('textarea[aria-label="Solution code"]').fill('int trap(vector<int>& height) { return 0; }');
  await dialog.locator('button:has-text("Save solution")').click();
  await page.locator('text=Solutions are folded away').waitFor();
  await page.locator('button:has-text("Show 1 solution")').click();
  await page.locator('.solution-card .code-view').waitFor();
  await page.waitForTimeout(400);
  await page.reload({ waitUntil: 'networkidle' });
  await page.locator('.dp-tabs button:has-text("Attempts")').click();
  assert.equal(await page.locator('.timeline li').count(), 3, 'attempts are saved');
});

await step('Ctrl+K opens a problem', async () => {
  await page.keyboard.press('Control+k');
  await page.locator('input[aria-label="Quick access"]').fill('number of islands');
  await page.keyboard.press('Enter');
  await page.locator('.dp-hero h1:has-text("Number of Islands")').waitFor();
  assert.match(await page.locator('.dp-hero .st').innerText(), /Mastered/);
  assert.equal(await page.locator('.goal-list li[data-done="true"]').count(), 3);
});

await step('revision hides the solution until asked, reschedules by rating and ticks the planner block', async () => {
  await go('dsa/revision');
  assert.match(await page.locator('.rev-stats').innerText(), /due now\s*2/i);
  await page.locator('.page-head a:has-text("Start review")').click();
  await page.locator('.session-card h1:has-text("Coin Change")').waitFor();
  assert.equal(await page.locator('.session-card .code-view').count(), 0, 'the solution is hidden');
  assert.equal(await page.locator('.session-card .pill.pattern').count(), 0, 'and so are the hints');
  assert.match(await page.locator('.rate-row').innerText(), /Forgot\s*1 day\s*Hard\s*1 day\s*Good\s*3 days\s*Easy\s*7 days/);
  await page.locator('button:has-text("Show my solution")').click();
  await page.locator('.session-card .code-view').waitFor();
  await page.locator('.rate-row button:has-text("Good")').click();
  await page.locator('.toast:has-text("Back in 3 days")').waitFor();
  await page.locator('.session-card h1:has-text("Best Time to Buy and Sell Stock")').waitFor();
  await page.keyboard.press('1');
  await page.locator('text=Session complete · 2 reviews').waitFor();
  await page.locator('a:has-text("Back to revision")').click();
  assert.match(await page.locator('.rev-stats').innerText(), /due now\s*0[\s\S]*reviewed today\s*2/i);
  await go('planner');
  const block = page.locator('.task-row', { hasText: 'DSA revision' });
  await block.filter({ hasText: '2 reviewed' }).waitFor();
  assert.equal(await block.count(), 1, 'one revision block per day');
  assert.equal(await block.locator('.checkbox').getAttribute('aria-pressed'), 'true');
});

await step('DSA notebook has folders, templates, links both ways, favorites and a trash', async () => {
  await go('dsa/notebook');
  await page.locator('.nb .tiptap').waitFor();
  assert.equal(await page.locator('.nb-list .note-item').count(), 2);
  assert.equal(await page.locator('.nb .tiptap pre .hljs-keyword').count() > 0, true, 'code in notes is coloured');
  await page.locator('.nb-side button[aria-label="New folder"]').click();
  await page.locator('.nb-naming input').fill('Graphs');
  await page.locator('.nb-naming input').press('Enter');
  await page.locator('.nb-scope.selected:has-text("Graphs")').waitFor();
  await page.locator('.page-head button:has-text("New note")').click();
  await page.locator('.template-row:has-text("Algorithm")').click();
  await page.locator('.nb .tiptap h2:has-text("Complexity")').waitFor();
  assert.equal(await page.locator('select[aria-label="Folder"] option:checked').innerText(), 'Graphs', 'a new note lands in the open folder');
  await page.locator('.note-title').click();
  await page.keyboard.press('Control+a');
  await page.keyboard.type('Dijkstra notes');
  assert.equal(await page.locator('.note-title').inputValue(), 'Dijkstra notes', 'a title can be typed word by word');
  await page.locator('.nb-links summary').click();
  await page.locator('select[aria-label="Link a problem"]').selectOption({ label: 'Number of Islands' });
  await page.locator('select[aria-label="Link another note"]').selectOption({ label: 'Sliding window' });
  await page.locator('.nb-editor button[aria-label="Add to favorites"]').click();
  await page.locator('.nb-links .tag-chip a:has-text("Sliding window")').click();
  await page.locator('.link-group:has-text("Linked from") a:has-text("Dijkstra")').click();
  assert.equal(await page.locator('.note-title').inputValue(), 'Dijkstra notes');
  await page.locator('.nb-links .tag-chip a:has-text("Number of Islands")').click();
  await page.locator('.dp-tabs button:has-text("Notes")').click();
  await page.locator('.mistake-line:has-text("Dijkstra")').click();
  await page.locator('.nb-editor button[aria-label="Move Dijkstra notes to the trash"]').click();
  await page.locator('.toast:has-text("Moved to the trash")').waitFor();
  await page.locator('.nb-trash button').click();
  await page.locator('.nb-list .note-item:has-text("Dijkstra")').click();
  await page.locator('.nb-editor button:has-text("Restore")').click();
  await page.locator('.nb-side button:has-text("Favorites")').click();
  await page.locator('.nb-list .note-item:has-text("Dijkstra")').waitFor();
  await page.waitForTimeout(400);
  await page.reload({ waitUntil: 'networkidle' });
  await page.locator('.nb-scope:has-text("Graphs")').waitFor();
  assert.equal(await page.locator('.nb-list .note-item').count(), 3, 'notes are saved');
});

await step('mistake notebook records a slip, counts repeats and marks it fixed', async () => {
  await go('dsa/mistakes');
  assert.equal(await page.locator('.mistake-card').count(), 3);
  await page.locator('.page-head button:has-text("Add mistake")').click();
  await dialog.locator('label:has-text("What went wrong") input').fill('Read the constraints too late');
  await dialog.locator('label:has-text("The right idea") textarea').fill('Constraints first, then the approach.');
  await dialog.locator('button:has-text("Save mistake")').click();
  const card = page.locator('.mistake-card', { hasText: 'Read the constraints too late' });
  await card.locator('button:has-text("It happened again")').click();
  await card.locator('.pill:has-text("2 times")').waitFor();
  await card.locator('button:has-text("Mark as fixed")').click();
  await card.waitFor({ state: 'detached' });
  await page.locator('.choice button:has-text("Fixed")').click();
  await card.waitFor();
});

await step('a backup carries the DSA records and restores them', async () => {
  await go('settings');
  const [download] = await Promise.all([page.waitForEvent('download'), page.locator('button:has-text("Export backup")').click()]);
  const file = await download.path();
  const saved = JSON.parse(readFileSync(file, 'utf8'));
  assert.deepEqual([saved.dsa.problems.length, saved.dsa.notes.length, saved.dsa.mistakes.length, saved.dsa.folders.length, saved.dsa.settings.length], [11, 3, 4, 3, 1]);
  assert.ok(saved.dsa.attempts.length >= 13 && saved.courses.length >= 4, 'attempts and the rest of the workspace are in the same file');
  assert.deepEqual(saved.dsa.patterns, [], 'the library itself is not copied into a backup, only your changes to it');
  assert.deepEqual([saved.dsa.cards.length, saved.dsa.templates.length, saved.dsa.sheets.length], [13, 0, 0], 'flashcards are in it; built-in templates and lists are not');
  await go('dsa/problems');
  const row = problemRows.filter({ hasText: 'Min Stack' });
  await row.hover();
  await row.locator('button[aria-label="Delete Min Stack"]').click();
  await confirmBox.getByRole('button', { name: 'Delete', exact: true }).click();
  await row.waitFor({ state: 'detached' });
  await go('settings');
  await page.locator('input[type="file"]').setInputFiles(file);
  await page.locator('.toast:has-text("Backup restored")').waitFor();
  await go('dsa/problems');
  await row.waitFor();
  assert.equal(await problemRows.count(), 11);
});

await step('DSA overview shows today’s goals, says what to do next and opens the problems behind a topic', async () => {
  await go('dsa');
  await page.locator('.ov-grid').waitFor();
  assert.equal(await page.locator('.page-head h1').innerText(), 'DSA overview');
  const rings = page.locator('.goal-ring');
  assert.equal(await rings.count(), 3);
  assert.equal(await rings.nth(0).getAttribute('aria-label'), 'Solved today: 1 of 2', 'the problem solved in this run counts once');
  assert.match(await rings.nth(1).getAttribute('aria-label'), /^Minutes practised: 18 of 45$/);
  assert.match(await page.locator('.ov-foot').innerText(), /in a row[\s\S]*2 reviews done today/);
  await page.locator('.ov-today button[aria-label="Edit goals"]').click();
  await page.locator('.goal-pop label:has-text("Problems to solve a day") input').fill('1');
  await page.locator('.goal-ring[data-done="true"]').first().waitFor();
  assert.equal(await rings.nth(0).getAttribute('aria-label'), 'Solved today: 1 of 1');
  await page.locator('.goal-pop label:has-text("Problems to solve a week") input').fill('0');
  assert.equal(await rings.nth(2).locator('small').first().innerText(), 'no goal', '0 switches a goal off');
  await page.keyboard.press('Escape');
  const advice = page.locator('.advice li');
  assert.ok(await advice.count() >= 2 && await advice.count() <= 4, 'a short list of suggestions');
  assert.match(await advice.first().innerText(), /Go through 5 flashcards[\s\S]*Study/, 'what is due comes first');
  const stuck = advice.filter({ hasText: 'Go back to Longest Substring Without Repeating Characters' });
  assert.match(await stuck.innerText(), /got stuck on it yesterday/);
  assert.match(await page.locator('.ov-lists').innerText(), /DSA roadmap[\s\S]*Next: Contains Duplicate · stage 1 of 16[\s\S]*\/ 117/);
  assert.equal(await page.locator('.ov-chart .bar').count(), 14);
  assert.ok(await page.locator('.ov-recent .mistake-line').count() >= 5, 'recent attempts and reviews');
  const topic = page.locator('.mastery-row', { hasText: 'Arrays' });
  const total = Number((await topic.innerText()).match(/\/ (\d+) solved/)[1]);
  await topic.click();
  await problemRows.first().waitFor();
  assert.equal(await problemRows.count(), total, 'the topic opens its problems');
  assert.equal(await page.locator('.filter-panel button.pick[aria-pressed="true"]').innerText(), 'Arrays');
  await go('dsa');
  await stuck.locator('button:has-text("Open")').click();
  await page.locator('.dp-hero h1:has-text("Longest Substring")').waitFor();
  await page.waitForTimeout(400);
  await page.reload({ waitUntil: 'networkidle' });
  await go('dsa/settings');
  assert.equal(await page.locator('.settings label:has-text("Problems a day") input').inputValue(), '1', 'goals are saved');
  await page.locator('.settings label:has-text("Problems a week") input').fill('10');
  await page.locator('.settings label:has-text("Problems a day") input').fill('2');
});

await step('pattern library explains a pattern, ties it to problems, and can be edited, reset, removed and extended', async () => {
  await go('dsa/patterns');
  const cards = page.locator('.pattern-card');
  await cards.first().waitFor();
  assert.equal(await cards.count(), 25);
  assert.match(await cards.filter({ hasText: 'Sliding window' }).innerText(), /0 \/ 1 solved/, 'a pattern shows how its problems stand');
  await page.locator('.toolbar input[type="search"]').fill('without repeating');
  assert.deepEqual(await cards.locator('h2').allInnerTexts(), ['Sliding window'], 'search reaches the cues');
  await cards.first().click();
  await page.locator('.dp-hero h1:has-text("Sliding window")').waitFor();
  assert.equal(await page.locator('.pattern-points').count(), 4);
  assert.match(await page.locator('.code-view pre').innerText(), /longestWithKDistinct/);
  assert.ok(await page.locator('.code-view .hljs-keyword').count() > 3, 'the template is coloured');
  const mine = page.locator('.dp-layout aside .card').first();
  assert.match(await mine.innerText(), /Longest Substring Without Repeating Characters/);
  assert.match(await page.locator('.dp-layout aside').innerText(), /Restarted instead of shrinking the window/, 'open mistakes on its problems');

  // A new name follows through to the problem, and the problem links back.
  await page.locator('.dp-hero-actions button:has-text("Edit")').click();
  await dialog.locator('label:has-text("Pattern name") input').fill('Variable window');
  await dialog.locator('button:has-text("Save pattern")').click();
  await page.locator('.toast:has-text("Pattern saved")').waitFor();
  await page.locator('.dp-hero h1:has-text("Variable window")').waitFor();
  assert.match(await page.locator('.dp-badges').innerText(), /Edited/);
  await mine.locator('a:has-text("Longest Substring")').click();
  await page.locator('.dp-tags a.pill.pattern:has-text("Variable window")').click();
  await page.locator('.dp-hero h1:has-text("Variable window")').waitFor();
  await page.locator('aside button:has-text("Back to the original")').click();
  await confirmBox.locator('button:has-text("Use the original")').click();
  await page.locator('.dp-hero h1:has-text("Sliding window")').waitFor();
  assert.match(await mine.innerText(), /Longest Substring Without Repeating Characters/, 'the problem got the original name back');

  await page.locator('aside button:has-text("Remove from my library")').click();
  await confirmBox.locator('button:has-text("Remove")').click();
  await cards.first().waitFor();
  assert.equal(await cards.count(), 24);
  await page.locator('.removed-patterns summary').click();
  await page.locator('.removed-patterns button:has-text("Restore")').click();
  await page.locator('.toast:has-text("back in your library")').waitFor();
  assert.equal(await cards.count(), 25);

  await page.locator('.page-head button:has-text("New pattern")').click();
  await dialog.locator('button:has-text("Save pattern")').click();
  await dialog.locator('.error:has-text("Give the pattern a name")').waitFor();
  await dialog.locator('label:has-text("Pattern name") input').fill('Two pointers');
  await dialog.locator('button:has-text("Save pattern")').click();
  await dialog.locator('.error:has-text("already have a pattern")').waitFor();
  await dialog.locator('label:has-text("Pattern name") input').fill('Meet in the middle');
  await dialog.locator('label:has-text("When to reach for it") textarea').fill('n is around 40\nBrute force over halves is fine');
  await dialog.locator('textarea[aria-label="Template code"]').fill('long long count = 0;');
  await dialog.locator('button:has-text("Save pattern")').click();
  await page.locator('.toast:has-text("Pattern added")').waitFor();
  await page.locator('.dp-hero h1:has-text("Meet in the middle")').waitFor();
  assert.equal(await page.locator('.pattern-points li').count(), 2, 'one point per line');
  await page.locator('.dp-hero-actions button:has-text("Add problem")').click();
  await dialog.locator('.tag-chip:has-text("Meet in the middle")').waitFor();
  await dialog.locator('label:has-text("Problem name") input').fill('Subset Sum Halves');
  await dialog.locator('button:has-text("Save problem")').click();
  await page.locator('.toast:has-text("Problem added")').waitFor();
  await mine.locator('a:has-text("Subset Sum Halves")').waitFor();
  await page.waitForTimeout(400);
  await page.reload({ waitUntil: 'networkidle' });
  await page.locator('.dp-hero h1:has-text("Meet in the middle")').waitFor();
  await go('dsa/patterns');
  await page.locator('.choice button:has-text("Yours")').click();
  assert.deepEqual(await cards.locator('h2').allInnerTexts(), ['Meet in the middle'], 'your own pattern is saved');
  await page.keyboard.press('Control+k');
  await page.locator('input[aria-label="Quick access"]').fill('union find');
  await page.locator('.command-list button:has-text("Union find")').waitFor();
  await page.keyboard.press('Enter');
  await page.locator('.dp-hero h1:has-text("Union find")').waitFor();
});

await step('practice session picks by mode, runs against the clock without tags, survives a reload and logs the attempt', async () => {
  await go('dsa');
  await page.locator('.page-head button:has-text("Practise")').click();
  const plan = page.locator('.practice-plan');
  await plan.waitFor();
  await plan.locator('.mode-options button:has-text("Without help")').click();
  assert.match(await plan.locator('.form-foot').innerText(), /2 problems to draw from/, 'the two problems solved only with help');
  await plan.locator('.mode-options button:has-text("One topic or pattern")').click();
  await plan.locator('label:has-text("Topic or pattern") select').selectOption('Arrays');
  await plan.locator('.choice button:has-text("Hard")').click();
  assert.match(await plan.locator('.form-foot').innerText(), /1 problem to draw from/);
  await plan.locator('.choice button:has-text("Any")').click();
  await plan.locator('.choice button', { hasText: /^3$/ }).click();
  await plan.locator('label.check:has-text("Against the clock") input').check();
  await plan.locator('label.check:has-text("Hide topics and patterns") input').check();
  await plan.locator('button:has-text("Start with 3 problems")').click();

  const card = page.locator('.session-card');
  await card.locator('h1:has-text("Trapping Rain Water")').waitFor();
  assert.equal(await card.locator('.pill:has-text("Arrays")').count(), 0, 'tags are hidden');
  assert.match(await page.locator('.watch-card').innerText(), /Time limit[\s\S]*40:00 left of 40:00/, 'a Hard problem gets 40 minutes');
  await page.locator('.watch-card button:has-text("Start solving")').click();
  await card.locator('button:has-text("Show a hint")').click();
  assert.match(await card.locator('.insight').innerText(), /Hint 1 · Topic\s*Arrays/i);
  await page.waitForTimeout(1200);
  await page.reload({ waitUntil: 'networkidle' });
  await card.locator('h1:has-text("Trapping Rain Water")').waitFor();
  assert.equal(await card.locator('.insight').count(), 1, 'the session and its opened hint survive a reload');
  await card.locator('.recall button:has-text("Log attempt")').click();
  assert.match(await dialog.locator('.sheet-about').innerText(), /timed, 40 min allowed/);
  assert.equal(await dialog.locator('label:has-text("Help used") select').inputValue(), 'Hint', 'the hint is recorded as help');
  assert.ok(Number(await dialog.locator('label:has-text("Seconds") input').inputValue()) >= 1, 'the clock time is carried over');
  await dialog.locator('button[type="submit"]').click();
  await page.locator('.toast:has-text("Attempt logged")').waitFor();
  await page.locator('.session >> text=2 of 3').waitFor();
  const second = await card.locator('h1').innerText();
  assert.notEqual(second, 'Trapping Rain Water');
  await card.locator('button:has-text("Show the solution")').click();
  await card.locator('.revealed').waitFor();
  await card.locator('.revealed button:has-text("Log attempt")').click();
  assert.equal(await dialog.locator('label:has-text("Help used") select').inputValue(), 'Solution');
  assert.match(await dialog.locator('.choice [aria-checked="true"]').innerText(), /Not solved/);
  await dialog.locator('button[type="submit"]').click();
  await page.locator('.session >> text=3 of 3').waitFor();
  await card.locator('button:has-text("Skip")').click();
  await page.locator('text=Session complete · 1 of 3 solved').waitFor();
  assert.deepEqual(await page.locator('.result-list .pill').allInnerTexts(), ['Solved', 'Not solved', 'Skipped']);
  await page.locator('.result-list a:has-text("Trapping Rain Water")').click();
  await page.locator('.dp-tabs button:has-text("Attempts")').click();
  assert.match(await page.locator('.timeline li').first().innerText(), /Solved[\s\S]*Solved with a hint/);
  await go('dsa/practice');
  await page.locator('button:has-text("Practise again")').click();
  assert.equal(await plan.locator('label:has-text("Topic or pattern") select').inputValue(), 'Arrays', 'the same setup is offered again');
});

await step('DSA analytics add up the records for a period and open the problems behind a number', async () => {
  await go('dsa/analytics');
  const kpis = page.locator('.kpis > div');
  await kpis.first().waitFor();
  assert.equal(await kpis.count(), 8);
  const number = async label => (await kpis.filter({ has: page.locator('.eyebrow', { hasText: new RegExp(`^${label}$`) }) }).locator('strong').innerText()).trim();
  const attempts = Number(await number('Attempts'));
  assert.ok(attempts >= 15, 'every logged attempt of the last 30 days');
  assert.equal(await number('Inside the limit'), '1 / 1', 'the timed attempt that had time on the clock, solved inside its limit');
  assert.equal(await page.locator('.bars .bar').count(), 30);
  await page.locator('.choice button:has-text("12 weeks")').click();
  assert.equal(await page.locator('.bars .bar').count(), 12);
  await page.locator('.choice button:has-text("Attempts")').click();
  const labels = await page.locator('.bar-stack b').allInnerTexts();
  assert.equal(labels.reduce((sum, text) => sum + Number(text), 0), Number(await number('Attempts')), 'the bars add up to the total');
  await page.locator('.choice button:has-text("12 months")').click();
  assert.equal(await page.locator('.bars .bar').count(), 12);
  await page.locator('.choice button:has-text("All time")').click();
  assert.ok(await page.locator('.bars .bar').count() >= 1);
  assert.match(await page.locator('.status-list').innerText(), /Mastered\s*1/);
  await page.locator('.choice button:has-text("Patterns")').click();
  await page.locator('.mastery-line', { hasText: 'Sliding window' }).click();
  await problemRows.first().waitFor();
  assert.deepEqual(await problemRows.locator('.dp-name b').allInnerTexts(), ['Longest Substring Without Repeating Characters']);
  await go('dsa/analytics');
  await page.locator('.status-list button:has-text("Mastered")').click();
  await problemRows.first().waitFor();
  assert.deepEqual(await problemRows.locator('.dp-name b').allInnerTexts(), ['Number of Islands']);
  await page.locator('.view-chips > button:has-text("All")').click();
  assert.equal(await problemRows.count(), 12);
});

await step('a roadmap reads its progress from the tracker, files the problems you start or tick, and shows on the overview', async () => {
  await go('dsa/roadmaps');
  const lists = page.locator('.sheet-card');
  await lists.first().waitFor();
  assert.deepEqual(await lists.locator('h2').allInnerTexts(), ['DSA roadmap', 'Blind 75']);
  const card = lists.filter({ hasText: 'DSA roadmap' });
  assert.match(await card.innerText(), /Following[\s\S]*16 stages · 117 problems[\s\S]*\d+ \/ 117 solved/);
  const solved = Number((await card.innerText()).match(/(\d+) \/ 117 solved/)[1]);
  assert.ok(solved >= 3, 'what was solved before the roadmap existed counts');
  assert.match(await page.locator('.loose-list').innerText(), /NeetCode 150[\s\S]*of 5 problems solved/);
  await card.click();
  await page.locator('.dp-hero h1:has-text("DSA roadmap")').waitFor();
  const stages = page.locator('.stage');
  assert.equal(await stages.count(), 16);
  assert.equal(await page.locator('.stage[open]').count(), 1, 'a roadmap opens at the stage you are on');
  const first = stages.first();
  const row = title => first.locator('.sheet-row', { hasText: title });
  assert.match(await first.locator('summary').innerText(), /Arrays and hashing[\s\S]*Count, look up and group[\s\S]*\/ 8/);
  assert.equal(await first.locator('.stage-learn li').count(), 3);
  assert.deepEqual(await first.locator('.stage-links a.pill').allInnerTexts(), ['Hash map lookup', 'Prefix sum', '2-D prefix sums', 'Difference array']);
  assert.match(await row('Top K Frequent Elements').locator('.st').innerText(), /Unattempted/, 'found in the tracker by its link');
  assert.equal(await row('Two Sum').locator('.st').count(), 1);
  assert.match(await row('Contains Duplicate').innerText(), /Easy[\s\S]*Not in tracker/);

  // Ticking a problem adds it as solved; opening one adds it unattempted, filed under the stage's topics and its pattern.
  await row('Contains Duplicate').locator('.tick').click();
  await page.locator('.toast:has-text("Marked as solved")').waitFor();
  assert.equal(await row('Contains Duplicate').getAttribute('data-done'), 'true');
  assert.match(await row('Contains Duplicate').locator('.st').innerText(), /Solved/);
  assert.match(await page.locator('.sheet-meter').innerText(), new RegExp(`^${solved + 1} of 117 solved`));
  await row('Valid Anagram').locator('.sheet-title').click();
  await page.locator('.dp-hero h1:has-text("Valid Anagram")').waitFor();
  assert.match(await page.locator('.dp-badges').innerText(), /Easy[\s\S]*Unattempted[\s\S]*LeetCode 242 · DSA roadmap/);
  assert.deepEqual(await page.locator('.dp-tags .pill').allInnerTexts(), ['Arrays', 'Hashing', 'Hash map lookup']);
  await go('dsa/roadmaps/roadmap');
  assert.match(await row('Valid Anagram').locator('.st').innerText(), /Unattempted/);
  assert.match(await page.locator('.dp-layout aside').innerText(), /Up next[\s\S]*Stage 1 of 16 · Arrays and hashing[\s\S]*Valid Anagram[\s\S]*Open it/);
  await first.locator('button:has-text("to my tracker")').click();
  await page.locator('.toast:has-text("4 problems added to your tracker")').waitFor();
  assert.equal(await first.locator('.sheet-row:has-text("Not in tracker")').count(), 0);

  // Following a list puts it on the overview with its next problem.
  const follow = page.locator('.dp-hero-actions button[aria-pressed]');
  assert.equal(await follow.getAttribute('aria-pressed'), 'true');
  await go('dsa');
  assert.match(await page.locator('.ov-lists').innerText(), /DSA roadmap[\s\S]*Next: Valid Anagram · stage 1 of 16/);
  await page.locator('.ov-lists .list-row').click();
  await follow.click();
  await page.locator('.dp-hero-actions button[aria-pressed="false"]').waitFor();
  await go('dsa');
  await page.locator('.ov-grid').waitFor();
  assert.equal(await page.locator('.ov-lists').count(), 0);
  await go('dsa/roadmaps/roadmap');
  await follow.click();
  await page.locator('.dp-hero-actions button[aria-pressed="true"]').waitFor();

  await go('dsa/roadmaps/blind-75');
  await page.locator('.dp-hero h1:has-text("Blind 75")').waitFor();
  assert.equal(await page.locator('.sheet-row').count(), 75);
  assert.equal(await page.locator('.sheet-row .pill:has-text("Premium")').count(), 6);
  assert.equal(await page.locator('.stage[open]').count(), 10, 'a sheet shows every section that has something left');
});

await step('a pasted list becomes a sheet of your own, matched to the tracker by link or name', async () => {
  await go('dsa/roadmaps');
  const lists = page.locator('.sheet-card');
  await page.locator('.page-head button:has-text("New list")').click();
  await dialog.locator('button:has-text("Save list")').click();
  await dialog.locator('.error:has-text("Give the list a name")').waitFor();
  await dialog.locator('label:has-text("List name") input').fill('blind 75');
  await dialog.locator('textarea.sheet-paste').fill('# Warm-up\nTwo Sum | https://leetcode.com/problems/two-sum/ | Easy\n- [Climbing Stairs](https://leetcode.com/problems/climbing-stairs/) (Easy)\n\n# Graphs\n1. Number of Islands\nhttps://codeforces.com/problemset/problem/4/A');
  assert.match(await dialog.locator('.notice').innerText(), /Read as 4 problems in 2 sections: Two Sum, Climbing Stairs, Number of Islands…/);
  await dialog.locator('button:has-text("Save list")').click();
  await dialog.locator('.error:has-text("already have a list")').waitFor();
  await dialog.locator('label:has-text("List name") input').fill('Interview week');
  await dialog.locator('button:has-text("Save list")').click();
  await page.locator('.toast:has-text("List added")').waitFor();
  await page.locator('.dp-hero h1:has-text("Interview week")').waitFor();
  const row = title => page.locator('.sheet-row', { hasText: title });
  assert.equal(await page.locator('.stage').count(), 2);
  assert.equal(await row('Number of Islands').getAttribute('data-done'), 'true', 'found in the tracker by its name');
  assert.match(await row('Number of Islands').locator('.st').innerText(), /Mastered/);
  assert.match(await row('Two Sum').innerText(), /Easy/);
  assert.match(await row('codeforces.com/problemset/problem/4/A').innerText(), /Not in tracker/);
  await page.locator('.dp-layout aside button:has-text("Add the other 2")').click();
  await page.locator('.toast:has-text("2 problems added to your tracker")').waitFor();
  await page.locator('.dp-layout aside button:has-text("Show the 2 filed under it")').click();
  await problemRows.first().waitFor();
  assert.deepEqual((await problemRows.locator('.dp-name b').allInnerTexts()).sort(), ['Climbing Stairs', 'codeforces.com/problemset/problem/4/A']);
  assert.match(await problemRows.filter({ hasText: 'codeforces.com' }).innerText(), /Unattempted[\s\S]*Graphs/, 'the section it was in became its topic');

  // Renaming the list renames it on the problems filed under it.
  await go('dsa/roadmaps');
  await lists.filter({ hasText: 'Interview week' }).click();
  await page.locator('.dp-layout aside button:has-text("Edit")').click();
  assert.match(await dialog.locator('textarea.sheet-paste').inputValue(), /^# Warm-up\nTwo Sum \| https:\/\/leetcode\.com\/problems\/two-sum\/ \| Easy\nClimbing Stairs \| /);
  await dialog.locator('label:has-text("List name") input').fill('Interview fortnight');
  await dialog.locator('button:has-text("Save list")').click();
  await page.locator('.toast:has-text("List saved")').waitFor();
  await page.locator('.dp-hero h1:has-text("Interview fortnight")').waitFor();
  await page.locator('.dp-layout aside button:has-text("Show the 2 filed under it")').waitFor();

  // A sheet name typed on problems can be turned into a list; deleting the list leaves the problems alone.
  await go('dsa/roadmaps');
  await page.locator('.loose-list:has-text("NeetCode 150") button:has-text("Make it a list")').click();
  await page.locator('.dp-hero h1:has-text("NeetCode 150")').waitFor();
  assert.equal(await page.locator('.sheet-row').count(), 5);
  assert.equal(await page.locator('.sheet-row:has-text("Not in tracker")').count(), 0);
  await page.locator('.dp-layout aside button[aria-label="Delete this list"]').click();
  await confirmBox.getByRole('button', { name: 'Delete', exact: true }).click();
  await page.locator('.toast:has-text("List deleted")').waitFor();
  await page.locator('.loose-list:has-text("NeetCode 150")').waitFor();
  await page.waitForTimeout(400);
  await page.reload({ waitUntil: 'networkidle' });
  await lists.first().waitFor();
  assert.deepEqual(await lists.locator('h2').allInnerTexts(), ['DSA roadmap', 'Blind 75', 'Interview fortnight'], 'your list is saved');
  await page.keyboard.press('Control+k');
  await page.locator('input[aria-label="Quick access"]').fill('interview fortnight');
  await page.locator('.command-list button', { hasText: 'Interview fortnight' }).filter({ hasText: 'List' }).click();
  await page.locator('.dp-hero h1:has-text("Interview fortnight")').waitFor();
});

await step('code templates show checked code, link to their patterns, and can be edited, reset, removed and added', async () => {
  await go('dsa/templates');
  const cards = page.locator('.template-card');
  await cards.first().waitFor();
  assert.equal(await cards.count(), 28);
  assert.deepEqual(await page.locator('.template-group > .eyebrow').allTextContents(), ['Setup', 'Arrays', 'Data structures', 'Graphs', 'Strings', 'Maths']);
  await page.locator('.toolbar input[type="search"]').fill('prefix sum');
  assert.deepEqual(await cards.locator('h2').allInnerTexts(), ['2-D prefix sums', 'Difference array', 'Fenwick tree'], 'search reaches the patterns a template goes with');
  await cards.nth(2).click();
  await page.locator('.dp-hero h1:has-text("Fenwick tree")').waitFor();
  assert.match(await page.locator('.code-view pre').innerText(), /struct Fenwick/);
  assert.ok(await page.locator('.code-view .hljs-keyword').count() > 5, 'the code is coloured');
  assert.equal(await page.locator('.template-notes li').count(), 4);
  await page.locator('.dp-layout aside a.pill.pattern:has-text("Prefix sum")').click();
  await page.locator('.dp-hero h1:has-text("Prefix sum")').waitFor();
  const linked = page.locator('.dp-layout aside .card', { hasText: 'Code templates' });
  assert.deepEqual(await linked.locator('.mistake-line b').allInnerTexts(), ['2-D prefix sums', 'Difference array', 'Fenwick tree'], 'the pattern lists its templates');
  await linked.locator('a:has-text("Difference array")').click();
  await page.locator('.dp-hero h1:has-text("Difference array")').waitFor();

  await page.locator('.dp-hero-actions button:has-text("Edit")').click();
  await dialog.locator('textarea[aria-label="Template code"]').fill('// mine\nstruct Diff {};');
  await dialog.locator('button:has-text("Save template")').click();
  await page.locator('.toast:has-text("Template saved")').waitFor();
  await page.locator('.code-view pre:has-text("struct Diff {}")').waitFor();
  assert.match(await page.locator('.dp-badges').innerText(), /Edited/);
  await page.locator('.dp-layout aside button:has-text("Back to the original")').click();
  await confirmBox.locator('button:has-text("Use the original")').click();
  await page.locator('.code-view pre:has-text("struct DifferenceArray")').waitFor();
  await page.locator('.dp-layout aside button:has-text("Remove from my library")').click();
  await confirmBox.locator('button:has-text("Remove")').click();
  await cards.first().waitFor();
  assert.equal(await cards.count(), 27);
  await page.locator('.removed-patterns summary').click();
  await page.locator('.removed-patterns button:has-text("Restore")').click();
  await page.locator('.toast:has-text("back in your library")').waitFor();
  assert.equal(await cards.count(), 28);

  await page.locator('.page-head button:has-text("New template")').click();
  await dialog.locator('button:has-text("Save template")').click();
  await dialog.locator('.error:has-text("Give the template a name")').waitFor();
  await dialog.locator('label:has-text("Template name") input').fill('Trie');
  await dialog.locator('button:has-text("Save template")').click();
  await dialog.locator('.error:has-text("Paste or type the code")').waitFor();
  await dialog.locator('select[aria-label="Language"]').selectOption('Python');
  await dialog.locator('textarea[aria-label="Template code"]').fill('def read_grid(rows):\n    return [input() for _ in range(rows)]');
  await dialog.locator('button:has-text("Save template")').click();
  await dialog.locator('.error:has-text("already have a template")').waitFor();
  await dialog.locator('label:has-text("Template name") input').fill('Read a grid');
  await dialog.locator('label:has-text("Group") select').selectOption('Setup');
  await dialog.locator('label:has-text("Good to know") textarea').fill('Strip the newline\nRows first');
  await dialog.locator('input[aria-label="Patterns it goes with"]').fill('Graph traversal');
  await dialog.locator('input[aria-label="Patterns it goes with"]').press('Enter');
  await dialog.locator('button:has-text("Save template")').click();
  await page.locator('.toast:has-text("Template added")').waitFor();
  await page.locator('.dp-hero h1:has-text("Read a grid")').waitFor();
  assert.match(await page.locator('.dp-badges').innerText(), /Setup[\s\S]*Yours[\s\S]*Python/);
  assert.equal(await page.locator('.template-notes li').count(), 2, 'one point per line');
  assert.ok(await page.locator('.code-view .hljs-keyword').count() >= 3, 'coloured as Python');
  await page.waitForTimeout(400);
  await page.reload({ waitUntil: 'networkidle' });
  await page.locator('.dp-hero h1:has-text("Read a grid")').waitFor();
  await go('dsa/templates');
  await page.locator('.choice button:has-text("Yours")').click();
  assert.deepEqual(await cards.locator('h2').allInnerTexts(), ['Read a grid'], 'your own template is saved');
  await go('dsa/patterns/graph-traversal');
  await page.locator('.dp-layout aside .card:has-text("Code templates") a:has-text("Read a grid")').waitFor();
  await page.keyboard.press('Control+k');
  await page.locator('input[aria-label="Quick access"]').fill('segment tree with lazy');
  await page.locator('.command-list button:has-text("Segment tree with lazy propagation")').waitFor();
  await page.keyboard.press('Enter');
  await page.locator('.dp-hero h1:has-text("Segment tree with lazy propagation")').waitFor();
});

await step('flashcards come back on a schedule, bring a forgotten card round again, and are made from decks, mistakes and problems', async () => {
  await go('dsa/cards');
  const rows = page.locator('.card-row');
  await rows.first().waitFor();
  assert.equal(await rows.count(), 13);
  const stat = async label => (await page.locator('.rev-stats > div', { has: page.locator('.eyebrow', { hasText: new RegExp(`^${label}$`) }) }).locator('strong').innerText()).trim();
  const badge = page.locator('.dsa-tabs a[data-tab="cards"] small');
  assert.deepEqual([await stat('Due now'), await stat('New'), await stat('Reviewed today'), await stat('Remembered')], ['5', '7', '0', '93%']);
  assert.equal(await badge.innerText(), '5');
  assert.match(await page.locator('.deck-row', { hasText: 'DSA essentials' }).innerText(), /12 cards · 6 new[\s\S]*4 due/);
  const show = async () => {
    await page.locator('.recall').waitFor();
    await page.keyboard.press('Space');
    await page.locator('.rate-row').waitFor();
  };

  // One deck: the answer stays hidden until asked for, and a forgotten card comes round again without moving its date twice.
  await page.locator('.deck-row', { hasText: 'Mistakes' }).locator('a.btn').click();
  await page.locator('.flash').waitFor();
  assert.match(await page.locator('.flash-face').first().innerText(), /Used hi = mid with lo <= hi[\s\S]*What is the right idea/);
  assert.equal(await page.locator('.flash-face.revealed').count(), 0);
  await page.keyboard.press('3');
  assert.equal(await page.locator('.recall').count(), 1, 'a card cannot be rated before its answer is shown');
  await show();
  assert.match(await page.locator('.flash-face.revealed').innerText(), /lo <= hi goes with hi = mid - 1[\s\S]*Trace a two-element array by hand[\s\S]*Open the mistake notebook/);
  assert.deepEqual(await page.locator('.rate-row button small').allInnerTexts(), ['1 day', '1 day', '1 day', '3 days'], 'a new card comes back tomorrow unless it was easy');
  await page.keyboard.press('1');
  await page.locator('.flash .pill:has-text("Second look")').waitFor();
  assert.match(await page.locator('.flash-session > .row small').innerText(), /Second look · 1 card left · Mistakes/);
  await show();
  await page.keyboard.press('1');
  await show();
  await page.locator('.rate-row.pair-row button:has-text("Got it")').click();
  await page.locator('.empty h3:has-text("Session complete · 1 card")').waitFor();
  assert.match(await page.locator('.empty').innerText(), /1 forgot/);
  await page.locator('.empty a:has-text("Back to flashcards")').click();
  await rows.first().waitFor();
  assert.deepEqual([await stat('Due now'), await stat('Reviewed today')], ['4', '1']);

  // Everything that is due: a card seen before moves up the ladder, and the keys rate.
  await page.locator('.page-head a:has-text("Study · 4")').click();
  await show();
  assert.match(await page.locator('.flash-face').first().innerText(), /The limit is about one second/);
  assert.deepEqual(await page.locator('.rate-row button small').allInnerTexts(), ['1 day', '1 day', '3 days', '7 days']);
  await page.keyboard.press('3');
  for (const key of ['3', '4', '2']) {
    await show();
    await page.keyboard.press(key);
  }
  await page.locator('.empty h3:has-text("Session complete · 4 cards")').waitFor();
  assert.match(await page.locator('.empty').innerText(), /1 hard · 2 good · 1 easy/);
  await go('dsa/cards');
  await rows.first().waitFor();
  assert.deepEqual([await stat('Due now'), await stat('New'), await stat('Reviewed today')], ['0', '3', '5']);
  assert.equal(await badge.count(), 0, 'nothing due, no badge');
  await go('dsa');
  assert.match(await page.locator('.ov-foot').innerText(), /5 cards done/);

  // Ready-made cards arrive ten a day; a deck is offered once.
  await go('dsa/cards');
  const offer = name => page.locator('.offer', { hasText: name });
  assert.match(await offer('DSA essentials').innerText(), /Add 28 cards/);
  await offer('Name the pattern').locator('button').click();
  await page.locator('.toast:has-text("26 cards added, ten new ones a day")').waitFor();
  assert.equal(await offer('Name the pattern').count(), 0);
  assert.deepEqual([await stat('Due now'), await stat('New')], ['10', '29']);
  await go('dsa/patterns/kadane');
  await page.locator('.dp-layout aside a:has-text("In your flashcards")').waitFor();

  // From a mistake and from a problem: the form opens filled in, and the source remembers its card.
  await go('dsa/mistakes');
  const slip = page.locator('.mistake-card', { hasText: 'Restarted instead of shrinking the window' });
  await slip.locator('button:has-text("Make a flashcard")').click();
  assert.match(await dialog.locator('label:has-text("Question") textarea').inputValue(), /^Restarted instead of shrinking the window\n\nWhat is the right idea/);
  assert.equal(await dialog.locator('label:has-text("Deck") input').inputValue(), 'Mistakes');
  await dialog.locator('button:has-text("Save card")').click();
  await page.locator('.toast:has-text("Card added")').waitFor();
  await slip.locator('button:has-text("Its flashcard")').waitFor();
  await go('dsa/problems');
  await page.locator('.dp-name a:has-text("Two Sum")').click();
  await page.locator('button:has-text("Make a flashcard of the key idea")').click();
  assert.match(await dialog.locator('label:has-text("Answer") textarea').inputValue(), /^Insert after the lookup/);
  await dialog.locator('button:has-text("Save card")').click();
  await page.locator('button:has-text("Open its flashcard")').click();
  assert.match(await dialog.locator('label:has-text("Question") textarea').inputValue(), /^Two Sum\n\nWhat is the key idea\?$/);
  await dialog.locator('button:has-text("Cancel")').click();

  // A card of your own, with code. Pausing it takes it out of the session it is in.
  await go('dsa/cards');
  await page.locator('.page-head button:has-text("New card")').click();
  await dialog.locator('button:has-text("Save card")').click();
  await dialog.locator('.error:has-text("Write the question")').waitFor();
  await dialog.locator('label:has-text("Question") textarea').fill('How do you reverse a vector in C++?');
  await dialog.locator('label.check:has-text("The answer includes code") input').check();
  assert.equal(await dialog.locator('select[aria-label="Language"]').inputValue(), 'C++', 'your usual language is offered');
  await dialog.locator('select[aria-label="Language"]').selectOption('');
  await dialog.locator('textarea[aria-label="Answer code"]').fill('reverse(v.begin(), v.end());');
  await dialog.locator('label:has-text("Deck") input').fill('C++');
  await dialog.locator('button:has-text("Save & add another")').click();
  await page.locator('.toast:has-text("Card added")').waitFor();
  assert.equal(await dialog.locator('label:has-text("Question") textarea').inputValue(), '', 'the form is ready for the next card');
  assert.equal(await dialog.locator('label:has-text("Deck") input').inputValue(), 'C++', 'in the same deck');
  await dialog.locator('button:has-text("Cancel")').click();
  await page.locator('.deck-row', { hasText: 'C++' }).locator('a.btn').click();
  await show();
  assert.equal(await page.evaluate(() => location.hash), '#dsa/cards/review/C%2B%2B');
  assert.match(await page.locator('.flash .code-view pre').innerText(), /reverse\(v\.begin\(\), v\.end\(\)\);/, 'code is shown even when its language cannot be told');
  await page.locator('.flash button[aria-label="Edit this card"]').click();
  await dialog.locator('label.check:has-text("Keep this card coming back") input').uncheck();
  await dialog.locator('button:has-text("Save card")').click();
  await page.locator('.empty h3:has-text("Nothing is due in C++")').waitFor();
  await go('dsa/cards');
  await page.locator('.choice button:has-text("Paused")').click();
  assert.deepEqual(await rows.locator('b').allInnerTexts(), ['How do you reverse a vector in C++?']);
  await rows.first().click();
  await dialog.locator('button[aria-label="Delete this card"]').click();
  await confirmBox.getByRole('button', { name: 'Delete', exact: true }).click();
  await page.locator('.toast:has-text("Card deleted")').waitFor();
  await page.locator('.choice button:has-text("All")').click();
  assert.equal(await rows.count(), 41);
  await page.waitForTimeout(400);
  await page.reload({ waitUntil: 'networkidle' });
  await rows.first().waitFor();
  assert.equal(await rows.count(), 41, 'cards and their reviews are saved');
  assert.deepEqual([await stat('Due now'), await stat('Reviewed today')], ['12', '5']);
});

await step('achievements are worked out from the records, and a new level is announced once and kept', async () => {
  await go('dsa/awards');
  const list = page.locator('.award');
  await list.first().waitFor();
  assert.equal(await list.count(), 16);
  assert.match(await page.locator('.award-count').innerText(), /\d+\s*of 77 across 16 achievements/);
  const award = name => list.filter({ has: page.locator('h2', { hasText: new RegExp(`^${name}$`) }) });
  assert.equal(await award('Problem solver').getAttribute('data-reached'), 'true');
  assert.match(await award('Problem solver').innerText(), /Level 2 at 10[\s\S]*already yours when achievements arrived/, 'what was there on the first look is recorded without a date');
  // Nineteen flashcard reviews so far: the twentieth reaches the first level of "Card sharp".
  assert.match(await award('Card sharp').innerText(), /19\s*Level 1 at 20[\s\S]*Not reached yet/);
  await go('dsa/cards/review');
  await page.locator('.recall').waitFor();
  await page.keyboard.press('Space');
  await page.locator('.rate-row').waitFor();
  await page.keyboard.press('3');
  await page.locator('.award-toast').waitFor();
  assert.match(await page.locator('.award-toast').innerText(), /Achievement reached\s*Card sharp · level 1/);
  await go('dsa/awards');
  assert.match(await award('Card sharp').innerText(), /20\s*Level 2 at 100[\s\S]*Level 1 reached /);
  assert.equal(await award('Card sharp').locator('.award-pips i[data-on="true"]').count(), 1);
  await page.waitForTimeout(600);
  await page.reload({ waitUntil: 'networkidle' });
  await list.first().waitFor();
  assert.match(await award('Card sharp').innerText(), /Level 1 reached /, 'the level and its date are saved');
  await page.waitForTimeout(1500);
  assert.equal(await page.locator('.award-toast').count(), 0, 'and it is not announced again');
});

await step('resources are saved and searchable', async () => {
  await go('resources');
  await page.locator('button:has-text("Add resource")').click();
  await dialog.locator('label:has-text("Title") input').fill('MDN Web Docs');
  await dialog.locator('label:has-text("URL") input').fill('https://developer.mozilla.org/');
  await dialog.locator('label:has-text("Tags") input').fill('Docs, Web');
  await dialog.locator('button:has-text("Save link")').click();
  await page.locator('input[aria-label="Find by tag, course or title"]').fill('mdn');
  assert.equal(await page.locator('.course-grid > .card').count(), 1);
});

await step('quiz attempt is scored', async () => {
  await go('quizzes');
  await page.locator('button:has-text("Start quiz")').first().click();
  for (const group of await dialog.locator('fieldset').all()) await group.locator('.quiz-option').nth(1).click();
  await dialog.locator('button:has-text("Check answers")').click();
  await dialog.locator('text=Score:').waitFor();
  await dialog.locator('button:has-text("Done")').click();
});

await step('focus timer counts down', async () => {
  await page.locator('.focus-mini button[aria-label="Focus timer"]').click();
  await dialog.locator('button:has-text("Start")').click();
  await page.waitForTimeout(2300);
  await dialog.locator('button:has-text("Pause")').click();
  assert.match(await dialog.locator('.big-clock').innerText(), /^24:5\d$/);
  await dialog.locator('button:has-text("Reset")').click();
  await page.keyboard.press('Escape');
});

await step('theme and accent persist after reload', async () => {
  await go('settings');
  await page.locator('button[aria-label="Color #3f5e8c"]').click();
  await page.getByRole('button', { name: 'dark', exact: true }).click();
  await page.waitForTimeout(400);
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForSelector('.page h1');
  assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), 'dark');
  assert.equal(await page.evaluate(() => document.documentElement.dataset.accent), 'custom');
  assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--accent-custom').trim()), '#3f5e8c');
  await go('courses');
  await page.locator('.library-course:has-text("My custom course")').waitFor();
});

await step('personal workspace is separate from the demo', async () => {
  await go('dashboard');
  await page.locator('button.demo').click();
  await page.locator('text=Start your first course').waitFor();
  await go('settings');
  await page.locator('button:has-text("View demo workspace")').click();
  await page.locator('.page h1:has-text("Alex")').waitFor();
});

await step('API rejects cross-site and malformed requests', async () => {
  const post = (headers, body) => fetch(`${base}/api/study`, { method: 'POST', headers, body: JSON.stringify(body) });
  assert.equal((await post({ 'Content-Type': 'application/json' }, { action: 'video', video: 'aircAruvnKk' })).status, 403);
  assert.equal((await post({ 'Content-Type': 'application/json', Origin: 'https://evil.example' }, { action: 'video', video: 'aircAruvnKk' })).status, 403);
  const origin = new URL(base).origin;
  assert.equal((await post({ 'Content-Type': 'application/json', Origin: origin }, { action: 'video', video: 'bad' })).status, 400);
  assert.equal((await post({ 'Content-Type': 'application/json', Origin: origin }, { action: 'quiz', text: 'short' })).status, 400, 'invalid AI input is rejected before any AI call');
});

await step('courses can be put in the order you will study them', async () => {
  await go('courses');
  const names = await page.locator('.library-course h2').allInnerTexts();
  const last = names.at(-1);
  await page.locator('.toolbar button:has-text("Reorder")').click();
  for (let i = names.length - 1; i > 0; i--) await dialog.locator(`button[aria-label=${JSON.stringify(`Move ${last} up`)}]`).click();
  await dialog.locator('button:has-text("Save order")').click();
  await page.locator('.toast:has-text("Course order saved")').waitFor();
  assert.deepEqual(await page.locator('.library-course h2').allInnerTexts(), [last, ...names.slice(0, -1)]);
  await page.reload({ waitUntil: 'networkidle' });
  await page.locator('.library-course').first().waitFor();
  assert.equal(await page.locator('.library-course h2').first().innerText(), last, 'order is saved');
});

await step('courses, plans, tasks, notes, problems, resources and quizzes can be deleted', async () => {
  const confirmDelete = async (scope, label) => {
    await scope.locator(`button[aria-label=${JSON.stringify(label)}]`).click();
    const confirm = page.locator('[role="alertdialog"]');
    await confirm.getByRole('button', { name: 'Delete', exact: true }).click();
    await confirm.waitFor({ state: 'detached' });
  };
  await go('planner');
  await page.locator('.page-head button:has-text("Auto-plan")').click();
  await dialog.locator('button:has-text("Apply plan")').click();
  await page.locator('.toast:has-text("study blocks added")').waitFor();
  const planRow = page.locator('.plan-row').first();
  const planCourse = await planRow.locator('b').innerText();
  await confirmDelete(planRow, `Delete the study plan for ${planCourse}`);
  await page.locator('.toast:has-text("Plan deleted")').waitFor();
  assert.equal(await page.locator('.plan-row', { hasText: planCourse }).count(), 0, 'plan removed');

  await page.locator('.page-head button:has-text("Add task")').click();
  await dialog.locator('label:has-text("Task name") input').fill('Throwaway task');
  await dialog.locator('button[type="submit"]').click();
  const row = page.locator('.task-row', { hasText: 'Throwaway task' });
  await row.hover();
  await confirmDelete(row, 'Delete Throwaway task');
  await row.waitFor({ state: 'detached' });

  await go('courses');
  const courses = await page.locator('.library-course').count();
  const card = page.locator('.library-course').first();
  await confirmDelete(card, `Delete ${await card.locator('h2').innerText()}`);
  await page.locator('.toast:has-text("Course deleted")').waitFor();
  assert.equal(await page.locator('.library-course').count(), courses - 1);

  await go('notes');
  const notes = await page.locator('.note-item').count();
  await confirmDelete(page.locator('.note-editor'), `Delete ${await page.locator('.note-title').inputValue()}`);
  await page.locator('.toast:has-text("Note deleted")').waitFor();
  assert.equal(await page.locator('.note-item').count(), notes - 1);

  await go('dsa/problems');
  const problems = await problemRows.count();
  await page.locator('.dp-name a').first().click();
  await page.locator('.dp-hero button:has-text("Edit")').click();
  await dialog.locator('button[aria-label="Delete this problem"]').click();
  await confirmBox.getByRole('button', { name: 'Delete', exact: true }).click();
  await page.locator('.toast:has-text("Problem deleted")').waitFor();
  await problemRows.first().waitFor();
  assert.equal(await problemRows.count(), problems - 1, 'deleting from the problem page returns to the list');

  for (const route of ['resources', 'quizzes']) {
    await go(route);
    const cards = await page.locator('.course-grid > .card').count();
    const first = page.locator('.course-grid > .card').first();
    await confirmDelete(first, `Delete ${await first.locator('h2').innerText()}`);
    assert.equal(await page.locator('.course-grid > .card').count(), cards - 1, `${route} item deleted`);
  }
});

// A personal workspace saved by the previous version keeps its problems inside the workspace document.
const oldContext = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const old = await oldContext.newPage();
old.setDefaultTimeout(12000);
old.on('pageerror', e => errors.push(String(e)));
const oldProblem = (id, title, status, extra = {}) => ({ id, title, url: '', platform: 'LeetCode', topics: 'Arrays, Hashing', difficulty: 'Easy', status,
  approach: '', solution: '', time: '', space: '', lesson: '', review: '', solved: '', ...extra });
const oldWorkspace = {
  format: 1, sample: false, name: 'Returning learner', theme: 'light', accent: '#b4532a', autoplay: true, speed: 1, daily: 90, weekly: 10,
  timer: { focus: 25, short: 5, long: 15, every: 4, auto: false, sound: true, notify: false },
  courses: [], categories: [], links: [], quizzes: [], tasks: [], notes: [], log: {},
  problems: [
    oldProblem('old-two-sum', 'Two Sum', 'Solved', { solved: '2026-11-02', approach: 'Look up the complement.', solution: 'unordered_map<int, int> seen;', time: 'O(n)' }),
    oldProblem('old-search', 'Binary Search', 'Revisit', { review: '2026-11-20' }),
  ],
};
// Puts a workspace of our own in a fresh browser profile, as the personal workspace of local mode.
async function seedWorkspace(target, workspace) {
  await target.goto(`${base}/?home`, { waitUntil: 'networkidle' });
  await target.evaluate(data => new Promise((resolve, reject) => {
    localStorage.setItem('studyos.mode', 'mine');
    const open = indexedDB.open('keyval-store');
    open.onupgradeneeded = () => open.result.createObjectStore('keyval');
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const write = open.result.transaction('keyval', 'readwrite');
      write.objectStore('keyval').put({ version: 1, data }, 'studyos.v1.mine');
      write.oncomplete = () => resolve();
      write.onerror = () => reject(write.error);
    };
  }), workspace);
}
await step('problems from the previous version move into the new tracker once, with nothing invented', async () => {
  await seedWorkspace(old, oldWorkspace);
  await old.goto(`${base}/app#dsa/problems`, { waitUntil: 'networkidle' });
  const rows = old.locator('.dp-row:not(.dp-head)');
  await rows.first().waitFor();
  assert.equal(await rows.count(), 2);
  assert.match(await rows.filter({ hasText: 'Binary Search' }).innerText(), /Needs Revision[\s\S]*days late/, 'the old status and review date are kept');
  assert.equal(await old.locator('.dsa-tabs a[data-tab="revision"] small').innerText(), '1');
  await old.locator('.dp-name a:has-text("Two Sum")').click();
  await old.locator('.dp-tabs button:has-text("Solutions")').click();
  assert.match(await old.locator('.code-view pre').innerText(), /unordered_map<int, int> seen;/);
  await old.locator('.dp-tabs button:has-text("Attempts")').click();
  await old.locator('text=No attempts logged yet').waitFor();
  assert.match(await old.locator('.dp-page .notice').innerText(), /Marked as solved on Nov 2(, 2026)? without a recorded attempt[\s\S]*old tracker/);
  assert.match(await old.locator('.dp-layout aside').innerText(), /Solved before tracking/);
  // Deleting a moved problem is final: the old list does not bring it back on the next visit.
  await old.locator('.dp-hero button:has-text("Edit")').click();
  await old.locator('[role="dialog"] button[aria-label="Delete this problem"]').click();
  await old.locator('[role="alertdialog"]').getByRole('button', { name: 'Delete', exact: true }).click();
  await rows.first().waitFor();
  await old.waitForTimeout(400);
  await old.reload({ waitUntil: 'networkidle' });
  await rows.first().waitFor();
  assert.equal(await rows.count(), 1);
}, old);
await oldContext.close();

// A planner of our own: a task whose time has passed, one for any time today, and one left over from yesterday.
// They are written as earlier versions saved them, without the not-completed mark.
const plannerContext = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const planner = await plannerContext.newPage();
planner.setDefaultTimeout(12000);
planner.on('pageerror', e => errors.push(String(e)));
const pad = n => String(n).padStart(2, '0');
const dayKey = (offset = 0) => {
  const date = new Date();
  date.setDate(date.getDate() + offset);
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
};
const savedTask = (id, title, date, time, minutes = 30) => ({ id, title, type: 'Study', date, time, minutes, done: false, lesson: '', start: 0, end: 0, generated: false });
const plannerWorkspace = {
  ...oldWorkspace, name: 'Planner', problems: [],
  tasks: [savedTask('bca', 'BCA - Software Engineering', dayKey(), '00:00', 1), savedTask('notes', 'Read the notes', dayKey(), ''),
    savedTask('late', 'Finish the worksheet', dayKey(-1), '18:00')],
};
await step('a task can be marked not completed, which settles it without calling it done', async () => {
  await seedWorkspace(planner, plannerWorkspace);
  await planner.goto(`${base}/app`, { waitUntil: 'networkidle' });
  const row = planner.locator('.today-row', { hasText: 'BCA - Software Engineering' });
  const status = row.locator('button.status');
  const summary = planner.locator('.today-card small.muted').first();
  const waiting = planner.locator('.nav-link[href="#planner"] .count');
  const box = row.locator('.checkbox');
  const choose = async name => {
    await status.click();
    await row.locator('.state-menu').getByRole('button', { name, exact: true }).click();
    await row.locator('.state-menu').waitFor({ state: 'hidden' });
  };
  await row.waitFor();
  assert.match(await status.innerText(), /^Overdue\s+12:00 AM$/);
  assert.match(await summary.innerText(), /^0 of 2 done · 31m planned$/);
  assert.equal(await waiting.innerText(), '2');

  // The status opens the three states; the one it is in is marked.
  await status.click();
  assert.deepEqual(await row.locator('.state-menu button').allInnerTexts(), ['To do', 'Done', 'Not done']);
  assert.equal(await row.locator('.state-menu button[aria-pressed="true"]').innerText(), 'To do');
  await row.locator('.state-menu').getByRole('button', { name: 'Not done', exact: true }).click();
  await row.locator('.state-menu').waitFor({ state: 'hidden' });
  assert.match(await status.innerText(), /^Not done\s+12:00 AM$/);
  assert.match(await row.getAttribute('class'), /\bmissed\b/);
  assert.deepEqual([await box.getAttribute('aria-pressed'), await box.getAttribute('aria-label')], ['false', 'Reopen BCA - Software Engineering'],
    'the box is crossed, not ticked');
  assert.match(await summary.innerText(), /^0 of 2 done · 1 not done · 31m planned$/);
  assert.equal(await waiting.innerText(), '1', 'it is no longer waiting to be done');
  assert.equal(await planner.locator('.gantt-row .slot.missed').count(), 1, 'the schedule shows the block as not used');

  // It is saved, and a click on the crossed box takes the mark off again.
  await planner.waitForTimeout(300);
  await planner.reload({ waitUntil: 'networkidle' });
  await row.waitFor();
  assert.match(await status.innerText(), /^Not done/);
  await box.click();
  assert.match(await status.innerText(), /^Overdue/);
  assert.equal(await waiting.innerText(), '2');
  assert.equal(await box.getAttribute('aria-label'), 'Complete BCA - Software Engineering');
  // Done and not done replace each other.
  await choose('Done');
  assert.equal(await box.getAttribute('aria-pressed'), 'true');
  await choose('Not done');
  assert.equal(await box.getAttribute('aria-pressed'), 'false');
  assert.match(await summary.innerText(), /^0 of 2 done · 1 not done/);

  // The planner says it in words and counts it apart from what is complete.
  await planner.evaluate(() => { location.hash = 'planner'; });
  const day = planner.locator('.calendar-layout > section').nth(1);
  const task = day.locator('.task-row', { hasText: 'BCA - Software Engineering' });
  await task.waitFor();
  assert.equal(await task.locator('.miss-tag').innerText(), 'Not completed');
  assert.match(await day.locator('small.muted').first().innerText(), /^0 of 2 complete · 1 not completed · 31m scheduled$/);
  // A row marks itself with its own button, and takes the mark off the same way.
  const other = day.locator('.task-row', { hasText: 'Read the notes' });
  const mark = other.locator('button[aria-label="Mark Read the notes as not completed"]');
  await other.hover();
  await mark.click();
  assert.equal(await mark.getAttribute('aria-pressed'), 'true');
  assert.match(await day.locator('small.muted').first().innerText(), /2 not completed/);
  await mark.click();
  assert.equal(await mark.getAttribute('aria-pressed'), 'false');
  assert.equal(await other.locator('.miss-tag').count(), 0);

  // Yesterday's unfinished task is overdue until it is marked; then nothing is overdue.
  const overdue = day.locator('details');
  assert.equal(await overdue.locator('summary').innerText(), 'Overdue · 1');
  await overdue.locator('summary').click();
  const late = overdue.locator('.task-row', { hasText: 'Finish the worksheet' });
  await late.waitFor();
  assert.equal(await late.locator('.miss-btn').evaluate(button => getComputedStyle(button).opacity), '1', 'on a leftover task the button is in view without pointing at it');
  await late.locator('.miss-btn').click();
  await overdue.waitFor({ state: 'detached' });

  // The task form offers the same three states.
  await task.locator('.task-icon').click();
  const form = planner.locator('[role="dialog"]');
  const states = form.locator('.state-field .segmented button');
  assert.deepEqual(await states.allInnerTexts(), ['To do', 'Completed', 'Not completed']);
  assert.equal(await form.locator('.state-field button[aria-pressed="true"]').innerText(), 'Not completed');
  await states.nth(1).click();
  await form.locator('button[type="submit"]').click();
  await form.waitFor({ state: 'detached' });
  assert.equal(await task.locator('.checkbox').getAttribute('aria-pressed'), 'true');
  assert.equal(await task.locator('.miss-tag').count(), 0);
  await task.locator('.task-icon').click();
  await states.nth(2).click();
  await form.locator('button[type="submit"]').click();
  await form.waitFor({ state: 'detached' });
  await task.locator('.miss-tag').waitFor();
  assert.equal(await task.locator('.checkbox').getAttribute('aria-pressed'), 'false');

  // Dragging a task marked not completed onto a coming day plans it again.
  await task.dragTo(planner.locator(`.day-cell[aria-label^="${dayKey(1)}:"]`));
  await planner.locator('.toast:has-text("Task moved and reopened")').waitFor();
  assert.match(await day.locator('h2').innerText(), new RegExp(`\\b${Number(dayKey(1).slice(-2))}$`), 'the planner shows the day it moved to');
  assert.equal(await task.locator('.miss-tag').count(), 0);
  assert.equal(await task.locator('.checkbox').getAttribute('aria-label'), 'Complete BCA - Software Engineering');
}, planner);
await plannerContext.close();

// College subjects, in a workspace of our own with nothing in it yet.
const collegeContext = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const college = await collegeContext.newPage();
college.setDefaultTimeout(12000);
college.on('pageerror', e => errors.push(String(e)));
await step('a college subject is built from a pasted syllabus, follows progress up to its exam, and plans its study blocks', async () => {
  await seedWorkspace(college, { ...oldWorkspace, name: 'Student', problems: [] });
  await college.goto(`${base}/app#subjects`, { waitUntil: 'networkidle' });
  await college.locator('.empty h3:has-text("No subjects yet")').waitFor();
  assert.equal(await college.locator('.nav-link[href="#subjects"]').getAttribute('aria-current'), 'page');
  const form = college.locator('[role="dialog"]');
  const stats = college.locator('.stat-strip > div');
  const units = college.locator('.unit');
  const blocks = college.locator('.subject-blocks');
  const hop = route => college.evaluate(target => { location.hash = target; }, route);

  // A syllabus pasted the way it is printed is cut into units and topics.
  await college.locator('.page-head button:has-text("Add subject")').click();
  await form.locator('label:has-text("Subject name") input').fill('Software Engineering');
  await form.locator('label:has-text("Code") input').fill('BCA-301');
  await form.locator('label:has-text("Semester") input').fill('Semester 3');
  await form.locator('label:has-text("Exam date") input').fill(dayKey(10));
  await form.locator('textarea.syllabus').fill(['UNIT I',
    'Introduction: The evolving role of software, software crisis, software myths, the software process and its layered technology.', '',
    'UNIT II', 'Requirements', 'Use cases', 'The SRS document', '', 'Unit 3: Testing'].join('\n'));
  assert.equal(await form.locator('details.import-pane summary').innerText(), '3 units · 6 topics');
  await form.locator('button[type="submit"]').click();
  await college.waitForURL(/#subjects\/[\w-]+$/);
  assert.equal(await college.locator('.page h1').innerText(), 'Software Engineering');
  assert.equal(await college.locator('.page-head .exam-chip').innerText(), 'Exam in 10 days');
  assert.deepEqual(await units.locator('.unit-name b').allInnerTexts(), ['UNIT I: Introduction', 'UNIT II: Requirements', 'Unit 3: Testing']);
  assert.deepEqual(await units.nth(0).locator('.topic').allInnerTexts(),
    ['The evolving role of software', 'software crisis', 'software myths', 'the software process and its layered technology']);
  assert.match(await stats.nth(0).innerText(), /Progress\s*0%\s*0 of 7 topics/i);
  assert.match(await stats.nth(2).innerText(), /Exam\s*10\s*days/i);

  // Topics are ticked one by one, a whole unit at once, and a unit without topics as itself.
  await units.nth(0).locator('.topic', { hasText: 'software crisis' }).click();
  assert.equal(await units.nth(0).locator('.unit-name small').innerText(), '1 of 4 topics');
  assert.equal(await units.nth(0).locator('.unit-head .checkbox').getAttribute('class'), 'checkbox partial');
  await units.nth(1).locator('.unit-head .checkbox').click();
  assert.equal(await units.nth(1).locator('.topic[aria-pressed="true"]').count(), 2);
  await units.nth(2).locator('.unit-head .checkbox').click();
  assert.match(await stats.nth(0).innerText(), /57%\s*4 of 7 topics/);
  assert.match(await stats.nth(1).innerText(), /2\s*of 3/);
  await units.nth(0).locator('.rate button').nth(1).click();
  assert.match(await stats.nth(3).innerText(), /2\.0\s*of 5[\s\S]*Weakest · UNIT I: Introduction/);
  await college.waitForTimeout(300);
  await college.reload({ waitUntil: 'networkidle' });
  await units.first().waitFor();
  assert.match(await stats.nth(0).innerText(), /57%/, 'it is saved');

  // Editing the syllabus keeps the ticks of what stayed.
  await college.locator('button:has-text("Edit syllabus")').click();
  const syllabus = form.locator('textarea.syllabus');
  assert.match(await syllabus.inputValue(), /^UNIT I: Introduction\n- The evolving role of software\n- software crisis\n/);
  await syllabus.fill(`${(await syllabus.inputValue()).replace('UNIT II: Requirements', 'UNIT II: Requirements engineering')}\n- Test plans`);
  await form.locator('button[type="submit"]').click();
  await form.waitFor({ state: 'detached' });
  assert.deepEqual(await units.locator('.unit-name b').allInnerTexts(), ['UNIT I: Introduction', 'UNIT II: Requirements engineering', 'Unit 3: Testing']);
  assert.match(await stats.nth(0).innerText(), /43%\s*3 of 7 topics/, 'the renamed unit kept its ticks, and the new topic is still to do');

  // Planning for the exam spreads what is left and keeps the last days for revision.
  await college.locator('.page-head button:has-text("Plan for the exam")').click();
  assert.equal(await form.locator('label:has-text("Last study day") input').inputValue(), dayKey(9), 'the day before the exam');
  await form.locator('label:has-text("Start time") input').fill('19:00');
  assert.equal(await form.locator('.import-pane > b').innerText(), '4 study blocks and 2 revision blocks of 1h');
  await form.locator('button[type="submit"]').click();
  await college.locator('.toast:has-text("6 study blocks added")').waitFor();
  assert.equal(await blocks.locator('small.muted').first().innerText(), '6 planned blocks waiting');
  const first = blocks.locator('.task-row').first();
  assert.equal(await first.locator('b').innerText(), 'UNIT I: Introduction · The evolving role of software');

  // The dashboard names the subject on the block and counts down to the exam; the block leads back to the subject.
  await hop('dashboard');
  const row = college.locator('.today-row', { hasText: 'UNIT I: Introduction' });
  await row.waitFor();
  assert.equal(await row.locator('.today-title small').innerText(), 'Software Engineering · 1h');
  assert.match(await college.locator('.exam-row').innerText(), /Software Engineering\s*Exam in 10 days/);
  await row.locator('.today-title').click();
  await college.waitForURL(/#subjects\//);

  // A block ticked on the subject's page stays; planning again replaces only what is still waiting.
  await first.locator('.checkbox').click();
  assert.equal(await first.locator('.checkbox').getAttribute('aria-pressed'), 'true');
  await college.locator('.page-head button:has-text("Plan for the exam")').click();
  assert.match(await form.locator('.import-pane').innerText(), /Replaces the 5 blocks planned earlier for this subject that are still waiting/);
  await form.locator('button[type="submit"]').click();
  await college.locator('.toast:has-text("6 study blocks added")').waitFor();
  assert.equal(await blocks.locator('small.muted').first().innerText(), '6 planned blocks waiting');

  // A task of your own can be linked to the subject and one of its units.
  await blocks.locator('button:has-text("Add task")').click();
  assert.equal(await form.locator('label:has-text("Task name") input').inputValue(), 'Software Engineering');
  assert.equal(await form.locator('label:has-text("Linked subject") select').evaluate(select => select.selectedOptions[0].textContent), 'Software Engineering');
  await form.locator('label', { hasText: /^Unit/ }).locator('select').selectOption({ label: 'Unit 3: Testing' });
  await form.locator('label:has-text("Task name") input').fill('Viva practice');
  await form.locator('button[type="submit"]').click();
  await form.waitFor({ state: 'detached' });
  await hop('planner');
  const day = college.locator('.calendar-layout > section').nth(1);
  const own = day.locator('.task-row', { hasText: 'Viva practice' });
  assert.match(await own.locator('small').innerText(), /Anytime\s*·\s*30m\s*·\s*Software Engineering/);
  await own.locator('button[aria-label="Open subject"]').click();
  await college.waitForURL(/#subjects\//);

  // Deleting the subject removes its waiting planned blocks; what was done and your own task stay, no longer linked.
  await college.locator('.page-head button:has-text("Edit")').click();
  await form.locator('button[aria-label="Delete this subject"]').click();
  const confirm = college.locator('[role="alertdialog"]');
  assert.match(await confirm.innerText(), /Its 6 planned blocks still waiting will be removed too/);
  await confirm.getByRole('button', { name: 'Delete', exact: true }).click();
  await college.locator('.toast:has-text("Subject deleted")').waitFor();
  await college.locator('.empty h3:has-text("No subjects yet")').waitFor();
  await hop('planner');
  await day.locator('.task-row').first().waitFor();
  assert.deepEqual(await day.locator('.task-row b').allInnerTexts(), ['UNIT I: Introduction · The evolving role of software', 'Viva practice']);
  assert.equal(await day.locator('.task-subject').count(), 0);
  assert.equal(await college.locator('.day-cell .task-dots i').count(), 2, 'no planned block is left on any day');
}, college);
await collegeContext.close();

// The weekly review, in a workspace with one week behind it: two tasks done, one marked not completed and two left waiting,
// all three of those in the evening. On a Sunday the week under review is the one that is ending; on any other day, the last one.
const reviewContext = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const reviewer = await reviewContext.newPage();
reviewer.setDefaultTimeout(12000);
reviewer.on('pageerror', e => errors.push(String(e)));
const weekday = (new Date().getDay() + 6) % 7;
const weekStart = weekday === 6 ? -6 : -weekday - 7;
const inWeek = n => dayKey(weekStart + n);
const studied = seconds => ({ watch: 0, focus: seconds, study: seconds, courses: {}, practice: 0 });
const reviewWorkspace = {
  ...oldWorkspace, name: 'Reviewer', problems: [], weekly: 5, daily: 60,
  tasks: [{ ...savedTask('r1', 'Read chapter one', inWeek(0), '09:00'), done: true }, { ...savedTask('r2', 'Read chapter two', inWeek(1), '09:00'), done: true },
    { ...savedTask('r3', 'Evening problems', inWeek(2), '19:00'), missed: true }, savedTask('r4', 'Evening revision', inWeek(3), '20:00'),
    savedTask('r5', 'Write the summary', inWeek(4), '18:30')],
  log: { [inWeek(0)]: studied(3600), [inWeek(1)]: studied(5400) },
};
await step('the weekly review adds the week up, says what stood out, carries over what was left and keeps your notes', async () => {
  await seedWorkspace(reviewer, reviewWorkspace);
  await reviewer.goto(`${base}/app`, { waitUntil: 'networkidle' });
  const strip = reviewer.locator('.week-strip');
  await strip.waitFor();
  assert.match(await strip.innerText(), weekday === 6 ? /^This week is ready to review/ : /^Last week is ready to review/);
  await strip.locator('button:has-text("Start the review")').click();
  await reviewer.waitForURL(new RegExp(`#analytics/review/${inWeek(0)}$`));
  assert.equal(await reviewer.locator('.page h1').innerText(), 'Weekly review');
  assert.equal(await reviewer.locator('.nav-link[href="#analytics"]').getAttribute('aria-current'), 'page');
  assert.equal(await reviewer.locator('.review-bar .pill').innerText(), 'Review waiting');
  const tiles = async () => (await reviewer.locator('.stat-strip > div').allInnerTexts()).map(text => text.replace(/\s+/g, ' '));
  assert.deepEqual((await tiles()).slice(0, 3), ['TASKS DONE 2 of 5 40% of what was planned', 'NOT COMPLETED 1 2 still waiting', 'STUDY TIME 2h 30m of your 5h goal']);
  assert.match((await tiles())[3], /^ACTIVE DAYS 2 of 7 Tuesday was the strongest$/);
  const said = await reviewer.locator('.insights li').allInnerTexts();
  assert.equal(said.length, 3);
  assert.equal(said[0], 'You finished 2 of 5 planned tasks (40%).');
  assert.match(said[1], /2h 30m of your 5h goal/);
  assert.equal(said[2], '3 of the 3 timed tasks you did not finish were planned for the evening. Try giving that work another time of day.');
  assert.equal(await reviewer.locator('.goal-bars span[data-met="true"]').count(), 2, 'the two days that reached the daily goal');

  // What was left is planned again: it stays on its day as not completed, and a copy goes to the coming week.
  const left = reviewer.locator('.left-row');
  assert.deepEqual(await left.locator('b').allInnerTexts(), ['Evening problems', 'Evening revision', 'Write the summary']);
  assert.match(await left.nth(0).innerText(), /Not completed/);
  assert.match(await left.nth(1).innerText(), /Left waiting/);
  await left.nth(1).locator('button[aria-label="Plan Evening revision again"]').click();
  await reviewer.locator('.toast:has-text("1 task planned again for the coming week")').waitFor();
  assert.equal(await left.nth(1).locator('.pill').innerText(), 'Planned again');
  await reviewer.locator('button:has-text("Plan all 2 again")').click();
  await reviewer.locator('.toast:has-text("2 tasks planned again for the coming week")').waitFor();
  assert.equal(await left.locator('.pill:has-text("Planned again")').count(), 3);
  assert.deepEqual((await tiles()).slice(0, 2), ['TASKS DONE 2 of 5 40% of what was planned', 'NOT COMPLETED 3 Nothing left waiting'], 'the week keeps its own count');

  // Notes and priorities are saved with the week's figures.
  await reviewer.locator('label:has-text("What went well") textarea').fill('The morning blocks happened.');
  await reviewer.locator('label:has-text("What to change") textarea').fill('Nothing after seven in the evening.');
  await reviewer.locator('input[aria-label="Priority 1"]').fill('Finish chapter three');
  await reviewer.locator('input[aria-label="Priority 3"]').fill('  Summary by Friday ');
  await reviewer.locator('button:has-text("Save review")').click();
  await reviewer.locator('.toast:has-text("Review saved")').waitFor();
  assert.match(await reviewer.locator('.review-bar .pill').innerText(), /^Reviewed /);
  assert.match(await reviewer.locator('.past-week').innerText(), /2 of 5 tasks · 2h 30m\s*Next · Finish chapter three/);
  await reviewer.waitForTimeout(300);
  await reviewer.reload({ waitUntil: 'networkidle' });
  assert.equal(await reviewer.locator('label:has-text("What to change") textarea').inputValue(), 'Nothing after seven in the evening.');
  assert.deepEqual([await reviewer.locator('input[aria-label="Priority 1"]').inputValue(), await reviewer.locator('input[aria-label="Priority 2"]').inputValue()],
    ['Finish chapter three', 'Summary by Friday'], 'an empty line is left out');
  await reviewer.locator('button:has-text("Update review")').waitFor();

  // The weeks can be paged through; one that has not started cannot be opened.
  if (weekday !== 6) {
    await reviewer.locator('button:has-text("This week")').click();
    assert.equal(await reviewer.locator('.review-bar .pill').innerText(), 'In progress');
  }
  assert.equal(await reviewer.locator('button[aria-label="Next week"]').isDisabled(), true);
  await reviewer.locator('button[aria-label="Previous week"]').click();
  await reviewer.locator('button[aria-label="Next week"]:not([disabled])').waitFor();

  // The copy waits on the same weekday of the coming week, at the same time; nothing is overdue any more.
  let target = weekStart + 3 + 7;
  while (target < 0) target += 7;
  await reviewer.evaluate(day => { location.hash = `planner/${day}`; }, dayKey(target));
  const copy = reviewer.locator('.calendar-layout > section').nth(1).locator('.task-row', { hasText: 'Evening revision' });
  await copy.waitFor();
  assert.equal(await copy.locator('.checkbox').getAttribute('aria-label'), 'Complete Evening revision');
  assert.match(await copy.locator('small').innerText(), /^8:00 PM/);
  assert.equal(await reviewer.locator('.calendar-layout details').count(), 0);

  // With the review saved, the dashboard shows the priorities in the week they were written for.
  await reviewer.evaluate(() => { location.hash = 'dashboard'; });
  await reviewer.locator('.today-card').waitFor();
  if (weekday === 6) assert.equal(await strip.count(), 0, 'they apply from Monday');
  else assert.deepEqual(await strip.locator('li').allInnerTexts(), ['Finish chapter three', 'Summary by Friday']);

  // The review day is a setting, and the review sits beside the analytics overview.
  await reviewer.evaluate(() => { location.hash = 'analytics'; });
  await reviewer.locator('.segmented button[aria-pressed="true"]:has-text("Overview")').waitFor();
  await reviewer.locator('.segmented button:has-text("Weekly review")').click();
  await reviewer.locator('.stat-strip').waitFor();
  await reviewer.evaluate(() => { location.hash = 'settings'; });
  await reviewer.locator('label:has-text("Weekly review day") select').selectOption({ label: 'Friday' });
  await reviewer.locator('button:has-text("Save profile")').click();
  await reviewer.locator('.toast:has-text("Profile updated")').waitFor();
  await reviewer.waitForTimeout(300);
  await reviewer.reload({ waitUntil: 'networkidle' });
  assert.equal(await reviewer.locator('label:has-text("Weekly review day") select').evaluate(select => select.selectedOptions[0].textContent), 'Friday');
}, reviewer);
await reviewContext.close();

// A stand-in for the YouTube IFrame API makes player integration deterministic and offline.
const playerContext = await browser.newContext({ viewport: { width: 1440, height: 900 } });
await playerContext.addInitScript(() => {
  const players = [];
  window.__players = players;
  window.YT = {
    PlayerState: { UNSTARTED: -1, ENDED: 0, PLAYING: 1, PAUSED: 2, BUFFERING: 3, CUED: 5 },
    Player: class {
      constructor(element, options) {
        this.options = options;
        this.time = options.playerVars.start || 0;
        this.rate = 1;
        players.push(this);
        element.replaceWith(document.createElement('iframe'));
        setTimeout(() => options.events.onReady({ target: this }), 30);
      }
      getDuration() { return 935; }
      getCurrentTime() { return this.time; }
      getPlaybackRate() { return this.rate; }
      seekTo(seconds) { this.time = seconds; }
      playVideo() { this.played = true; }
      setPlaybackRate(rate) { this.rate = rate; }
      destroy() {}
      emit(state) { this.options.events.onStateChange({ data: state, target: this }); }
    },
  };
});
const player = await playerContext.newPage();
player.setDefaultTimeout(12000);
player.on('pageerror', e => errors.push(String(e)));
const latest = () => player.evaluate(() => {
  const p = window.__players.at(-1);
  return { count: window.__players.length, start: p.options.playerVars.start, autoplay: p.options.playerVars.autoplay, rate: p.rate };
});
await player.goto(`${base}/app#learn/course-2/lesson-2-1`, { waitUntil: 'networkidle' });

await step('player applies speed, saves position and resumes', async () => {
  await player.waitForFunction(() => window.__players?.length === 1);
  await player.waitForTimeout(150);
  assert.equal((await latest()).rate, 1);
  await player.selectOption('select[aria-label="Playback speed"]', '1.5');
  assert.equal((await latest()).rate, 1.5);
  await player.evaluate(() => window.__players[0].emit(1));
  await player.evaluate(() => { window.__players[0].time = 600; });
  await player.waitForTimeout(2200);
  await player.evaluate(() => window.__players[0].emit(2));
  await player.locator('.lesson-list button:has-text("3. Understanding useEffect")').click();
  await player.waitForFunction(() => window.__players.length === 2);
  await player.locator('.lesson-list button:has-text("2. Understanding useState")').click();
  await player.waitForFunction(() => window.__players.length === 3);
  assert.equal((await latest()).start, 600);
  assert.equal((await latest()).autoplay, 0);
  await player.goto(`${base}/app#analytics`);
  await player.reload({ waitUntil: 'networkidle' });
  assert.match(await player.locator('.chart').innerText(), /Dec|Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov/);
});

await step('finished lecture is completed and the next one autoplays', async () => {
  await player.goto(`${base}/app#learn/course-2/lesson-2-1`, { waitUntil: 'networkidle' });
  await player.waitForFunction(() => window.__players?.length >= 1);
  await player.waitForTimeout(100);
  await player.evaluate(() => {
    const p = window.__players.at(-1);
    p.emit(1);
    p.time = 935;
    p.emit(0);
  });
  await player.waitForFunction(() => location.hash.includes('lesson-2-2'));
  await player.waitForFunction(() => window.__players.length >= 2);
  assert.equal((await latest()).autoplay, 1);
  await player.waitForFunction(() => window.__players.at(-1).rate === 1.5, null, { timeout: 5000 });
  await player.locator('button[aria-label="Mark Understanding useState incomplete"]').waitFor();
}, player);

await step('long video splits into topics that tick off while watching', async () => {
  await player.goto(`${base}/app#learn/course-2/lesson-2-3`, { waitUntil: 'networkidle' });
  await player.waitForFunction(() => window.__players?.length >= 1);
  await player.locator('button[aria-label="Split into topics"]').click();
  await player.locator('.chapter-fields textarea').fill('Timestamps:\n0:00 - Intro\n5:00 - Components\n10:00 - State & effects');
  await player.locator('text=3 topics').waitFor();
  await player.locator('button:has-text("Save topics")').click();
  await player.locator('.topics li').nth(2).waitFor();
  assert.match(await player.locator('.lecture-pane .row.spread small').innerText(), /\/ 6 topics/, 'three lectures plus three topics');
  await player.evaluate(() => {
    const p = window.__players.at(-1);
    p.time = 296;
    p.emit(1);
  });
  for (const time of [297.5, 299, 300.5, 302]) {
    await player.evaluate(t => { window.__players.at(-1).time = t; }, time);
    await player.waitForTimeout(1100);
  }
  await player.locator('button[aria-label="Mark Intro not done"]').waitFor();
  assert.equal(await player.locator('button[aria-label="Mark Components done"]').count(), 1, 'later topics stay open');
  await player.evaluate(() => { window.__players.at(-1).time = 900; });
  await player.waitForTimeout(1200);
  assert.equal(await player.locator('button[aria-label="Mark State & effects done"]').count(), 1, 'seeking ahead does not tick topics');
  await player.locator('.topics li:has-text("State & effects") .topic-main').click();
  assert.equal(await player.evaluate(() => window.__players.at(-1).time), 600);
  await player.locator('.now-topic:has-text("Topic 3 of 3")').waitFor();
  await player.locator('.topics li.playing:has-text("State & effects")').waitFor();
}, player);

await step('scheduling from a split video targets the current topic', async () => {
  await player.locator('button[aria-label="Schedule study"]').click();
  const form = player.locator('[role="dialog"]');
  assert.equal(await form.locator('label:has-text("Task name") input').inputValue(), 'State & effects');
  assert.equal(await form.locator('label:has-text("From topic") select').inputValue(), '2');
  await form.locator('label:has-text("From topic") select').selectOption('1');
  assert.equal(await form.locator('label:has-text("Task name") input').inputValue(), 'Components + 1 more topic');
  await form.locator('button:has-text("Add task")').click();
  await form.waitFor({ state: 'detached' });
}, player);
await playerContext.close();

// The Pomodoro cycle runs against a controllable clock so long sessions take milliseconds.
const timerContext = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const timer = await timerContext.newPage();
timer.setDefaultTimeout(12000);
timer.on('pageerror', e => errors.push(String(e)));
await timer.clock.install();
await timer.goto(`${base}/app#dashboard`, { waitUntil: 'networkidle' });
const timerDialog = timer.locator('.timer-dialog');
const minutes = async (name, value) => {
  const input = timerDialog.locator(`label:has-text("${name}") input`);
  await input.fill(String(value));
  await input.blur();
};

await step('Pomodoro runs a custom cycle with automatic breaks and a long break', async () => {
  await timer.locator('.focus-mini button[aria-label="Focus timer"]').click();
  await timerDialog.locator('.timer-settings summary').click();
  await minutes('Focus · min', 1);
  await minutes('Short break · min', 1);
  await minutes('Long break · min', 2);
  await minutes('Long break after', 2);
  await timerDialog.locator('label:has-text("automatically") input').check();
  assert.equal(await timerDialog.locator('.big-clock').innerText(), '1:00');
  const focusedBefore = await timerDialog.locator('text=/Today: .* focused/').innerText();
  await timerDialog.locator('button.start-btn').click();
  await timer.clock.runFor(61000);
  await timerDialog.locator('.segmented .selected:has-text("Short break")').waitFor();
  assert.notEqual(await timerDialog.locator('text=/Today: .* focused/').innerText(), focusedBefore, 'focus minute logged');
  await timer.clock.runFor(61000);
  await timerDialog.locator('text=Session 2 of 2').waitFor();
  await timer.clock.runFor(61000);
  await timerDialog.locator('.segmented .selected:has-text("Long break")').waitFor();
  assert.match(await timerDialog.locator('.big-clock').innerText(), /^[12]:\d\d$/);
  await timerDialog.locator('button:has-text("Skip to focus")').click();
  await timerDialog.locator('text=Session 1 of 2').waitFor();
  await timerDialog.locator('button[aria-label="Add 5 minutes"]').click();
  assert.equal(await timerDialog.locator('.big-clock').innerText(), '6:00');
}, timer);

await step('running timer survives a refresh and shows the floating widget', async () => {
  await timerDialog.locator('button.start-btn').click();
  await timer.clock.runFor(10000);
  await timer.keyboard.press('Escape');
  await timer.locator('.timer-float').waitFor();
  await timer.reload({ waitUntil: 'networkidle' });
  await timer.locator('.timer-float:has-text("Focus")').waitFor();
  assert.match(await timer.locator('.timer-float b').innerText(), /^5:[45]\d$/);
  assert.match(await timer.title(), /^5:[45]\d · Focus · StudyOS$/);
  await timer.locator('.timer-float button[aria-label="Pause"]').click();
  await timer.locator('.timer-float button[aria-label="Resume"]').waitFor();
}, timer);
await timerContext.close();

// A study session runs on the same kind of clock, set to noon so its plan does not depend on when the tests run.
const sessionContext = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const study = await sessionContext.newPage();
study.setDefaultTimeout(12000);
study.on('pageerror', e => errors.push(String(e)));
const noon = new Date();
noon.setHours(12, 0, 0, 0);
await study.clock.install({ time: noon });
await study.goto(`${base}/app#dashboard`, { waitUntil: 'networkidle' });

await step('a study session plans the time you have, waits at the end of each step and is saved with what was done', async () => {
  const sheet = study.locator('[role="dialog"]');
  const bar = study.locator('.auto-bar');
  const clock = bar.locator('.auto-clock');
  const kinds = () => sheet.locator('.auto-plan li').evaluateAll(rows => rows.map(row => row.dataset.kind));
  const planned = async () => (await sheet.locator('.auto-plan .auto-minutes').allInnerTexts()).reduce((sum, text) => sum + parseInt(text, 10), 0);
  const choose = async name => {
    const value = await sheet.locator('label:has-text("Main work") option').evaluateAll((options, start) =>
      options.find(option => option.textContent.startsWith(start) || option.value.startsWith(start)).value, name);
    await sheet.locator('label:has-text("Main work") select').selectOption(value);
  };

  // What is due comes first, then the task whose time has come; a longer session has room for practice and a break.
  await study.locator('.page-head button:has-text("Start studying")').click();
  await sheet.locator('.auto-plan li').first().waitFor();
  assert.deepEqual(await kinds(), ['reviews', 'cards', 'task']);
  assert.equal(await planned(), 25);
  assert.match(await sheet.locator('.auto-plan li').first().innerText(), /^Review \d+ DSA problems?\s+Spaced revision that is due\s+5 min$/);
  await sheet.locator('.segmented button:has-text("50 min")').click();
  assert.deepEqual(await kinds(), ['reviews', 'cards', 'task', 'practice']);
  assert.equal(await planned(), 50);
  await sheet.locator('.segmented button:has-text("90 min")').click();
  assert.deepEqual((await kinds()).filter(kind => kind === 'break' || kind === 'practice'), ['break', 'practice'], 'the break comes before the practice problem');
  assert.equal(await planned(), 90);
  // A length of your own; a part can be left out, and its time goes to the main work.
  await sheet.locator('input[aria-label="Minutes"]').fill('40');
  assert.deepEqual([await kinds(), await planned()], [['reviews', 'cards', 'task'], 40]);
  assert.equal(await sheet.locator('.segmented .selected').count(), 0, 'none of the three lengths is the one in use');
  await sheet.locator('button[aria-label="Leave out the flashcards"]').click();
  assert.deepEqual([await kinds(), await planned()], [['reviews', 'task'], 40]);
  assert.match(await sheet.locator('.auto-out').innerText(), /^Left out: the flashcards\./);
  await sheet.locator('.auto-out button:has-text("Put back")').click();
  assert.deepEqual(await kinds(), ['reviews', 'cards', 'task']);
  // The main work can be anything under way: here, a college subject.
  await choose('subject:');
  await sheet.locator('.segmented button:has-text("25 min")').click();
  assert.deepEqual([await kinds(), await planned()], [['reviews', 'cards', 'subject'], 25]);
  assert.match(await sheet.locator('.auto-plan li').last().innerText(), /^Software Engineering\s+Next · /);
  await sheet.locator('button[type="submit"]').click();

  // The first step opens its screen and starts the Pomodoro clock at the step's own length.
  await bar.waitFor();
  await study.waitForURL(/#dsa\/revision\/session$/);
  assert.match(await bar.innerText(), /^Step 1 of 3 · Spaced revision that is due\s+Review \d+ DSA problems?\s+(5:00|4:5\d)/);
  assert.match(await study.locator('.toast').innerText(), /^Review \d+ DSA problems? · 5 min$/);
  assert.equal(await study.locator('.timer-float').count(), 0, 'the bar stands in for the floating timer');
  await study.clock.runFor(60000);
  assert.match(await clock.innerText(), /^(4:00|3:5\d)$/);
  assert.match(await study.title(), /^(4:00|3:5\d) · Focus · StudyOS$/);
  // Folded, the bar is the clock and the way on, in the corner; a click on the clock opens it again.
  const pill = study.locator('.auto-bar.small');
  await bar.locator('button[aria-label="Fold the bar down to the clock"]').click();
  assert.match(await pill.innerText(), /^(4:00|3:5\d)\s+Next$/);
  assert.match(await pill.locator('.auto-open').getAttribute('aria-label'), /^Step 1 of 3: Review \d+ DSA problems?\. (4:00|3:5\d) left\. Show the session bar$/);
  assert.equal(await study.locator('.auto-step').count(), 0);
  await pill.locator('.auto-open').click();
  await bar.locator('.auto-step').waitFor();
  // A click on the bar does not keep the keyboard there: Space still belongs to the review under it.
  await bar.locator('.auto-more').click();
  assert.match(await clock.innerText(), /^(9:00|8:5\d)$/);
  await study.keyboard.press('Space');
  await study.locator('.page button:has-text("Show my solution")').waitFor({ state: 'detached' });
  assert.match(await clock.innerText(), /^(9:00|8:5\d)$/, 'the five minutes were added once');
  await bar.locator('button:has-text("Next")').click();
  await study.waitForURL(/#dsa\/cards\/review$/);
  assert.match(await bar.innerText(), /^Step 2 of 3 · Flashcards that are due\s+\d+ flashcards?\s+(2:00|1:5\d)/);
  assert.match(await study.locator('.toast').innerText(), /^\d+ flashcards? · 2 min$/);

  // A step whose time runs out waits where it is: nothing is taken away from you, and no time is counted.
  // A folded bar opens by itself to say so.
  await bar.locator('button[aria-label="Fold the bar down to the clock"]').click();
  await pill.waitFor();
  await study.clock.runFor(121000);
  await bar.locator('.auto-state:has-text("Time’s up · Next: Software Engineering")').waitFor();
  assert.equal(await bar.locator('button[aria-label="Fold the bar down to the clock"]').count(), 0);
  assert.deepEqual([await bar.getAttribute('data-over'), await clock.innerText()], ['true', '0:00']);
  assert.match(study.url(), /#dsa\/cards\/review$/);
  assert.equal(await study.title(), 'Time’s up · StudyOS');
  assert.equal(await bar.locator('button[aria-label="Pause the session"], button[aria-label="Resume the session"]').count(), 0);
  await study.clock.runFor(300000);
  assert.deepEqual([await bar.getAttribute('data-over'), await clock.innerText()], ['true', '0:00']);
  await study.locator('.focus-mini button[aria-label="Start timer"]').click();
  await study.locator('.toast:has-text("This step’s time is up")').waitFor();
  // Five more minutes go to the same step, and the bar folds down again as it was left.
  await bar.locator('.auto-more').click();
  assert.match(await pill.innerText(), /^(5:00|4:5\d)\s+Next$/);
  await pill.locator('.auto-open').click();
  assert.equal(await bar.getAttribute('data-over'), 'false');
  await study.clock.runFor(60000);
  // Paused, the step keeps its time; while the session holds the clock, the Pomodoro's own moves are refused.
  await bar.locator('button[aria-label="Pause the session"]').click();
  const held = await clock.innerText();
  assert.match(held, /^(4:00|3:5\d)$/);
  await study.clock.runFor(30000);
  assert.equal(await clock.innerText(), held);
  await bar.locator('button[aria-label="Resume the session"]').click();
  await study.locator('.focus-mini button[aria-label="Focus timer"]').click();
  const pomodoro = study.locator('.timer-dialog');
  await pomodoro.locator('button:has-text("Reset")').click();
  await study.locator('.toast:has-text("A study session is running")').waitFor();
  await pomodoro.locator('button:has-text("Skip to break")').click();
  assert.equal(await pomodoro.locator('.segmented .selected').innerText(), 'Focus');
  assert.match(await pomodoro.locator('.big-clock').innerText(), /^(4:00|3:[45]\d)$/, 'the step still has its time');
  await study.keyboard.press('Escape');
  await pomodoro.waitFor({ state: 'detached' });

  // The last step, a reload in the middle of it, and the way back to it from the dashboard.
  await bar.locator('button:has-text("Next")').click();
  await study.waitForURL(/#subjects\/[\w-]+$/);
  assert.match(await bar.innerText(), /^Step 3 of 3 · Next · [^\n]+\s+Software Engineering\s+(18:00|17:5\d)/);
  assert.equal(await bar.locator('button:has-text("Finish")').count(), 1);
  await study.clock.runFor(120000);
  await study.reload({ waitUntil: 'networkidle' });
  await bar.waitFor();
  assert.match(await bar.innerText(), /^Step 3 of 3[\s\S]*Software Engineering\s+(16:00|15:[45]\d)/);
  await study.evaluate(() => { location.hash = 'dashboard'; });
  await study.locator('.page-head button:has-text("Session running")').click();
  await study.waitForURL(/#subjects\/[\w-]+$/);
  // One session at a time: asked for again from quick access, it leads back to the one under way.
  await study.evaluate(() => { location.hash = 'notes'; });
  await study.keyboard.press('Control+k');
  await study.locator('input[aria-label="Quick access"]').fill('start a study session');
  await study.locator('.command-list button:has-text("Start a study session")').waitFor();
  await study.keyboard.press('Enter');
  await sheet.locator('p:has-text("A session is already under way: Software Engineering.")').waitFor();
  await sheet.locator('button:has-text("Back to the session")').click();
  await study.waitForURL(/#subjects\/[\w-]+$/);
  await sheet.waitFor({ state: 'detached' });

  // Ending early is asked about first. The wrap-up tells each step in a line, and the session is kept as one record.
  const ask = study.locator('[role="alertdialog"]');
  await bar.locator('button[aria-label="End the session"]').click();
  assert.match(await ask.innerText(), /^End the session here\?\s+The time you have put in is kept/);
  await ask.locator('button:has-text("Keep going")').click();
  await ask.waitFor({ state: 'detached' });
  assert.equal(await bar.count(), 1);
  await bar.locator('button[aria-label="End the session"]').click();
  await ask.locator('button:has-text("End session")').click();
  await sheet.locator('.auto-total').waitFor();
  const told = (await sheet.locator('.auto-plan li').allInnerTexts()).map(text => text.replace(/\s+/g, ' '));
  assert.match(told[0], /^Review \d+ DSA problems? Done · 1m$/);
  assert.match(told[1], /^\d+ flashcards? Done · 3m$/, 'the two minutes that ran out and the one of the five more');
  assert.match(told[2], /^Software Engineering Cut short · 2m$/);
  assert.match(await sheet.locator('.auto-total').innerText(), /^6m\s+of study in a session planned for 25m$/);
  assert.equal(await sheet.locator('.auto-outcome').count(), 0, 'no planned task was part of this session');
  await sheet.locator('label:has-text("One line about this session") input').fill('Units one and two are clear now.');
  await sheet.locator('button:has-text("Save session")').click();
  await study.locator('.toast:has-text("Session saved")').waitFor();
  await bar.waitFor({ state: 'detached' });
  assert.equal(await study.evaluate(() => Object.keys(localStorage).filter(key => key.startsWith('studyos.session.')).length), 0, 'nothing of the session is left under way');
  await study.evaluate(day => { location.hash = `analytics/review/${day}`; }, dayKey());
  const kept = study.locator('.session-row');
  await kept.waitFor();
  assert.match((await kept.innerText()).replace(/\s+/g, ' '), /^[A-Z][a-z]{2} · 12:00 PM · 6m of study 2 of 3 steps seen through · planned for 25m Units one and two are clear now\.$/);
  assert.match(await study.locator('.stat-chips').innerText(), /1 study session/);

  // A second session on a planned task with no screen of its own: skipped steps are told as skipped, Finish ends it without
  // a question, and the wrap-up asks how the task went.
  await study.evaluate(() => { location.hash = 'dashboard'; });
  await study.locator('.page-head button:has-text("Start studying")').click();
  await choose('Solve two array problems');
  assert.deepEqual(await kinds(), ['reviews', 'cards', 'task']);
  await sheet.locator('button[type="submit"]').click();
  await study.waitForURL(/#dsa\/revision\/session$/);
  await bar.locator('button:has-text("Next")').click();
  await study.waitForURL(/#dsa\/cards\/review$/);
  await bar.locator('button:has-text("Next")').click();
  await bar.locator('b:has-text("Solve two array problems")').waitFor();
  assert.match(study.url(), /#dsa\/cards\/review$/, 'a step with no screen of its own stays where you are');
  assert.equal(await bar.locator('.auto-step').isDisabled(), true);
  await study.clock.runFor(61000);
  await bar.locator('button:has-text("Finish")').click();
  await sheet.locator('.auto-total').waitFor();
  assert.deepEqual((await sheet.locator('.auto-plan li .auto-minutes').allInnerTexts()).map(text => text.trim()), ['Skipped', 'Skipped', 'Done · 1m']);
  const outcome = sheet.locator('.auto-outcome');
  assert.equal(await outcome.locator('b').innerText(), 'Solve two array problems');
  assert.equal(await outcome.locator('.selected').innerText(), 'Still to do');
  await outcome.locator('button:has-text("Done")').click();
  assert.equal(await outcome.locator('.selected').innerText(), 'Done');
  await sheet.locator('button:has-text("Save session")').click();
  await bar.waitFor({ state: 'detached' });
  await study.evaluate(() => { location.hash = 'dashboard'; });
  await study.locator('.today-row.finished', { hasText: 'Solve two array problems' }).waitFor();

  // In a short window the bar starts folded, and its Next moves the session on all the same.
  await study.setViewportSize({ width: 1366, height: 700 });
  await study.locator('.page-head button:has-text("Start studying")').click();
  await sheet.locator('button[type="submit"]').click();
  await pill.waitFor();
  await study.waitForURL(/#dsa\/revision\/session$/);
  await pill.locator('button:has-text("Next")').click();
  await study.waitForURL(/#dsa\/cards\/review$/);
  // Away for longer than the step had left (a closed lid, a tab the browser put to sleep): back, the step is found run
  // out, and the folded bar has opened to say so.
  await study.goto('about:blank');
  await study.clock.runFor(180000);
  await study.goto(`${base}/app#dsa/cards/review`, { waitUntil: 'networkidle' });
  await bar.locator('.auto-state:has-text("Time’s up · Next: Backpropagation calculus")').waitFor();
  assert.match(await bar.innerText(), /^Step 2 of 3 · /);
  // Ended there, the step whose time ran out counts as done. Discard keeps nothing of the session.
  await bar.locator('button[aria-label="End the session"]').click();
  assert.match(await ask.innerText(), /^End the session here\?\s+1 step is still ahead\. /);
  await ask.locator('button:has-text("End session")').click();
  await sheet.locator('.auto-total').waitFor();
  assert.deepEqual((await sheet.locator('.auto-plan li .auto-minutes').allInnerTexts()).map(text => text.trim()), ['Skipped', 'Done · 2m', 'Not reached']);
  // The wrap-up waits in every tab that is open; answered in one, it is over in the others too.
  const other = await sessionContext.newPage();
  await other.goto(`${base}/app#dashboard`, { waitUntil: 'networkidle' });
  await other.locator('[role="dialog"] .auto-total').waitFor();
  await sheet.locator('button:has-text("Discard")').click();
  await sheet.waitFor({ state: 'detached' });
  await other.locator('[role="dialog"]').waitFor({ state: 'detached' });
  await other.close();
  assert.equal(await bar.count(), 0);

  // Ended in its first minute, a session leaves nothing behind; a deleted one is gone from its week.
  await study.evaluate(() => { location.hash = 'dashboard'; });
  await study.locator('.page-head button:has-text("Start studying")').click();
  await sheet.locator('button[type="submit"]').click();
  await pill.waitFor();
  await study.clock.runFor(20000);
  await pill.locator('.auto-open').click();
  await bar.locator('button[aria-label="End the session"]').click();
  await study.locator('.toast:has-text("Under a minute of study, so nothing was saved")').waitFor();
  assert.deepEqual([await bar.count(), await sheet.count(), await ask.count()], [0, 0, 0]);
  await study.evaluate(day => { location.hash = `analytics/review/${day}`; }, dayKey());
  await kept.first().waitFor();
  assert.equal(await kept.count(), 2);
  await kept.first().locator('button[aria-label="Delete this session"]').click();
  await ask.locator('button:has-text("Delete")').click();
  await study.locator('.toast:has-text("Session deleted")').waitFor();
  assert.equal(await kept.count(), 1);
  assert.doesNotMatch(await kept.innerText(), /Units one and two/);
}, study);
await sessionContext.close();

await browser.close();
if (errors.length) console.log('Console errors:\n' + errors.slice(0, 10).join('\n'));
if (results.some(r => r.startsWith('FAIL')) || errors.length) process.exit(1);
