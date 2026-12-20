// Live pre-deploy check: real YouTube and Cloudflare Workers AI calls through StudyOS's own API and UI.
// It needs a production build running in local mode (no Supabase values) so the API admits this computer:
//   $env:NEXT_PUBLIC_SUPABASE_URL=' '; $env:NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=' '; npm run build
//   $env:NEXT_PUBLIC_SUPABASE_URL=' '; $env:NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=' '; npx next start --port 3250
// Then: $env:BASE_URL='http://127.0.0.1:3250'; npm run test:live
// Uses a little of the free YouTube quota (about 30 units) and Cloudflare AI allowance (eight short generations).
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';

const base = process.env.BASE_URL || 'http://127.0.0.1:3000';
const origin = new URL(base).origin;
const playlists = {
  neural: 'PLZHQObOWTQDNU6R1_67000Dx_ZCJB-3pi', // 3Blue1Brown · Neural networks (10 videos)
  javascript: 'PLGjplNEQ1it_oTvuLRNqXfz_v_0pq6unW', // Shradha Khapra · JavaScript Full Course
  dsa: 'PLgUwDviBIf0oF6QL8m22w1hIDC1vJ_BHz', // take U forward · Striver's A2Z DSA (300+ videos, several pages)
};
const chaptersVideo = 'pGQfWLN2tMY'; // FastAPI course with a timestamp list in its description
const studyText = `Binary search finds a target in a sorted array by repeatedly halving the search interval.
Keep two indices, left and right. Compute mid = left + (right - left) // 2 to avoid overflow.
If the middle value equals the target, return mid. If it is smaller, the target can only be in the right half,
so set left = mid + 1; otherwise set right = mid - 1. The loop invariant is that if the target exists, it lies
between left and right. Each step halves the interval, so the running time is O(log n) and the extra space is O(1).
Binary search needs random access and sorted data; on a linked list it loses its advantage.`;
const planGoal = 'I can study about 90 minutes on weekdays and 2 hours on Saturday. I want to finish in 4 weeks and keep the last 3 days for revision.';

const results = [];
async function step(name, run) {
  const started = Date.now();
  try {
    const note = await run();
    results.push(`PASS ${name} (${((Date.now() - started) / 1000).toFixed(1)}s)${note ? ` — ${note}` : ''}`);
  } catch (error) {
    results.push(`FAIL ${name}: ${String(error.message || error).split('\n')[0]}`);
  }
  console.log(results.at(-1));
}
async function call(body, headers = {}) {
  const response = await fetch(`${base}/api/study`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: origin, ...headers },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
  return { status: response.status, body: await response.json().catch(() => ({})) };
}
const hours = seconds => `${(seconds / 3600).toFixed(1)} h`;
let dsaFirstVideo = '';

console.log(`Live API checks against ${base}`);

await step('single video: title, length and description topics', async () => {
  const { status, body } = await call({ action: 'video', video: chaptersVideo });
  assert.equal(status, 200, body.message);
  const [video] = body.items;
  assert.ok(body.title && body.creator, 'title and creator');
  assert.ok(video.seconds > 3600, `length ${video.seconds}s`);
  assert.ok(video.chapters.length >= 10, `${video.chapters.length} topics`);
  assert.ok(video.chapters.every((c, i, all) => c.title && c.start >= 0 && c.start < video.seconds && (!i || c.start > all[i - 1].start)), 'ordered topics');
  return `"${body.title}" · ${hours(video.seconds)} · ${video.chapters.length} topics`;
});

await step('small playlist: one page with real lectures', async () => {
  const { status, body } = await call({ action: 'playlist', playlist: playlists.neural });
  assert.equal(status, 200, body.message);
  assert.equal(body.creator, '3Blue1Brown');
  assert.ok(body.items.length >= 8, `${body.items.length} lectures`);
  assert.ok(body.items.every(v => /^[\w-]{11}$/.test(v.video) && v.title && v.seconds > 0), 'every lecture has id, title and length');
  assert.equal(body.next, '');
  return `"${body.title}" · ${body.items.length} lectures · ${hours(body.items.reduce((n, v) => n + v.seconds, 0))}`;
});

await step('web-dev playlist imports', async () => {
  const { status, body } = await call({ action: 'playlist', playlist: playlists.javascript });
  assert.equal(status, 200, body.message);
  assert.ok(body.items.length >= 5, `${body.items.length} lectures`);
  return `"${body.title}" by ${body.creator} · ${body.items.length} lectures`;
});

await step('large playlist: pages through every lecture', async () => {
  let token = '';
  let pages = 0;
  let skipped = 0;
  let title = '';
  const ids = [];
  do {
    const { status, body } = await call({ action: 'playlist', playlist: playlists.dsa, ...(token ? { token } : {}) });
    assert.equal(status, 200, body.message);
    title ||= body.title;
    ids.push(...body.items.map(v => v.video));
    skipped += body.skipped || 0;
    token = body.next;
    pages++;
  } while (token && pages < 20);
  assert.ok(pages >= 6, `${pages} pages`);
  assert.ok(ids.length >= 250, `${ids.length} lectures`);
  assert.equal(new Set(ids).size, ids.length, 'no duplicate lectures');
  dsaFirstVideo = ids[0];
  return `"${title}" · ${pages} pages · ${ids.length} lectures · ${skipped} unavailable skipped`;
});

await step('unknown playlist gets a clear message', async () => {
  const { status, body } = await call({ action: 'playlist', playlist: 'PLnotARealPlaylist000000000000000' });
  assert.equal(status, 400);
  assert.match(body.message, /No public playlist/);
});

await step('AI writes a quiz from study text', async () => {
  const { status, body } = await call({ action: 'quiz', text: studyText });
  assert.equal(status, 200, body.message);
  assert.ok(body.questions.length >= 3 && body.questions.length <= 8, `${body.questions.length} questions`);
  for (const q of body.questions) {
    assert.equal(q.options.length, 4);
    assert.equal(new Set(q.options).size, 4, 'distinct options');
    assert.ok(q.answer >= 0 && q.answer <= 3);
  }
  const first = body.questions[0];
  return `${body.questions.length} questions · e.g. "${first.question}" → "${first.options[first.answer]}"`;
});

await step('AI turns a goal into plan settings', async () => {
  const { status, body } = await call({ action: 'plan', text: planGoal });
  assert.equal(status, 200, body.message);
  assert.ok(body.minutes >= 60 && body.minutes <= 180, `${body.minutes} min/day`);
  assert.deepEqual([...body.weekdays].sort(), [1, 2, 3, 4, 5, 6], `weekdays ${body.weekdays} should be Mon–Sat`);
  assert.ok(body.days >= 27 && body.days <= 29, `${body.days} days, expected about 28 (4 weeks)`);
  assert.equal(body.revision, 3, 'three revision days');
  return `${body.minutes} min/day · days ${body.weekdays.join(',')} · ${body.days} days · ${body.revision} revision · "${body.reason}"`;
});

const mentorProblem = 'Problem: Two Sum (LeetCode 1)\nDifficulty: Easy\nLink: https://leetcode.com/problems/two-sum/\nTopics: Arrays, Hashing';
await step('AI mentor gives three hints and no code', async () => {
  const { status, body } = await call({ action: 'mentor', mode: 'hints', text: `${mentorProblem}\n\nWhere they got stuck:\nSorting loses the original indices.` });
  assert.equal(status, 200, body.message);
  assert.equal(body.hints.length, 3);
  assert.ok(body.hints.every(hint => hint.length > 10 && !/[{};]\s*$|unordered_map<|for \(/.test(hint)), 'hints are prose, not code');
  assert.match(body.hints.join(' '), /hash/i, 'the later hints name the technique');
  return body.hints.map(hint => `"${hint}"`).join(' → ');
});

await step('AI mentor finds the planted bug in a solution', async () => {
  const code = 'vector<int> twoSum(vector<int>& nums, int target) {\n    unordered_map<int, int> seen;\n    for (int i = 0; i <= nums.size(); i++) {\n' +
    '        auto match = seen.find(target - nums[i]);\n        if (match != seen.end()) return {match->second, i};\n        seen[nums[i]] = i;\n    }\n    return {};\n}';
  const { status, body } = await call({ action: 'mentor', mode: 'review', text: `${mentorProblem}\n\nLanguage: C++\n\nThe learner's code:\n${code}` });
  assert.equal(status, 200, body.message);
  assert.equal(body.verdict, 'bug', `verdict ${body.verdict}: ${body.summary}`);
  assert.match([body.summary, ...body.issues].join(' '), /bound|size\(\)|<=|past the end|out of range/i, 'it points at the loop that runs one step too far');
  return `${body.verdict} · ${body.time} · "${body.issues[0] ?? body.summary}"`;
});

await step('AI mentor answers a question and coaches from numbers alone', async () => {
  const asked = await call({ action: 'mentor', mode: 'ask', text: 'Question: What does a binary heap push cost, and why?\n\nThe learner writes C++.' });
  assert.equal(asked.status, 200, asked.body.message);
  assert.match(asked.body.answer, /log/i);
  const coached = await call({ action: 'mentor', mode: 'coach', text: 'Today is 2026-12-20.\nProblems tracked: 9. Where they stand now: 2 Unattempted, 2 Stuck, 2 Needs Revision, 2 Solved, 1 Mastered.\n' +
    'Waiting today: 2 problem reviews due, 5 flashcards due, 2 problems started but not finished.\nTopics (mastery out of 100, solved of tracked, share of attempts solved):\n- Arrays: 49, 2/4, 67%\n- Two Pointers: 15, 0/1, 0%\n' +
    'Open mistakes by type: Off-by-one 2.\nNot following a roadmap or sheet.' });
  assert.equal(coached.status, 200, coached.body.message);
  assert.ok(coached.body.summary && coached.body.focus.length >= 1 && coached.body.focus.every(item => item.title && item.steps.length >= 1), 'a summary and focus items with steps');
  return `answer of ${asked.body.answer.length} characters · focus: ${coached.body.focus.map(item => item.title).join(', ')}`;
});

await step('requests from other sites or without JSON are refused', async () => {
  assert.equal((await call({ action: 'video', video: chaptersVideo }, { Origin: 'https://evil.example' })).status, 403);
  assert.equal((await call({ action: 'video', video: chaptersVideo }, { 'Content-Type': 'text/plain' })).status, 403);
});

await step('bad input is refused before any outside call', async () => {
  assert.equal((await call({ action: 'video', video: 'bad' })).status, 400);
  assert.equal((await call({ action: 'quiz', text: 'short' })).status, 400);
  assert.equal((await call({ action: 'quiz', text: 'x'.repeat(14001) })).status, 400);
  assert.equal((await call({ action: 'delete-everything' })).status, 400);
  assert.equal((await call('{not json')).status, 400);
  assert.equal((await call({ action: 'quiz', text: 'y'.repeat(90000) })).status, 413);
});

console.log('\nLive UI checks (fresh personal workspace)');
const browserPath = [
  process.env.BROWSER_PATH,
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
].find(path => path && existsSync(path));
const browser = await chromium.launch({ executablePath: browserPath, headless: true });
const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
page.setDefaultTimeout(15000);
page.on('dialog', d => d.accept());
const errors = [];
page.on('pageerror', e => errors.push(String(e)));
page.on('console', m => {
  if (m.type() === 'error' && !/youtube|googlevideo|doubleclick|ERR_BLOCKED|ytimg|ggpht|play\.google/i.test(m.text())) errors.push(m.text());
});
const dialog = page.locator('[role="dialog"]');
const go = async route => {
  await page.evaluate(r => { location.hash = r; }, route);
  await page.waitForTimeout(350);
};
await page.goto(`${base}/app`, { waitUntil: 'networkidle' });
await page.locator('button.demo').click();
await page.locator('text=Start your first course').waitFor();

async function addCourse(url, { whole = false, expect }) {
  await go('courses');
  await page.locator('.page-head button:has-text("Add course")').click();
  await dialog.locator('input[aria-label="YouTube link"]').fill(url);
  if (whole) await dialog.locator('label:has-text("Import the entire playlist") input').check();
  await dialog.getByRole('button', { name: 'Add', exact: true }).click();
  const hint = dialog.locator('small.success');
  await hint.waitFor({ timeout: 120000 });
  const text = await hint.innerText();
  assert.match(text, expect);
  const name = await dialog.locator('label:has-text("Course name") input').inputValue();
  assert.ok(name, 'course name filled from YouTube');
  await dialog.locator('button:has-text("Create course")').click();
  await dialog.waitFor({ state: 'detached' });
  await page.locator(`.library-course:has-text(${JSON.stringify(name)})`).waitFor();
  return `"${name}" · ${text}`;
}

await step('UI: playlist link becomes a course', () =>
  addCourse(`https://www.youtube.com/playlist?list=${playlists.neural}`, { expect: /^\d+ lectures added/ }));

await step('UI: video-in-playlist link imports the whole 300+ playlist', () => {
  assert.ok(dsaFirstVideo, 'needs the large playlist check above');
  return addCourse(`https://www.youtube.com/watch?v=${dsaFirstVideo}&list=${playlists.dsa}`, { whole: true, expect: /^[2-9]\d\d lectures added/ });
});

await step('UI: long video splits into description topics', () =>
  addCourse(`https://youtu.be/${chaptersVideo}`, { expect: /1 lecture added · \d+ topics detected/ }));

await step('UI: search opens an imported lecture in the real YouTube player', async () => {
  await page.keyboard.press('Control+k');
  await page.locator('input[aria-label="Quick access"]').fill('gradient descent');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => location.hash.startsWith('#learn/'));
  const frame = page.locator('.video-box iframe[src*="youtube.com/embed/"]');
  await frame.waitFor({ timeout: 30000 });
  return (await frame.getAttribute('src')).split('?')[0];
});

await step('UI: AI generates a quiz that can be taken', async () => {
  await go('quizzes');
  await page.locator('.page-head button:has-text("Create quiz")').click();
  await dialog.locator('label:has-text("Quiz title") input').fill('Binary search check');
  await dialog.locator('summary:has-text("Generate from notes or text")').click();
  await dialog.locator('textarea[aria-label="Quiz source text"]').fill(studyText);
  await dialog.locator('button:has-text("Generate questions")').click();
  await page.waitForFunction(() => document.querySelector('input[aria-label="Question 1"]')?.value.trim(), null, { timeout: 60000 });
  const count = await dialog.locator('input[aria-label^="Question "]').count();
  await dialog.locator('button:has-text("Save quiz")').click();
  await dialog.waitFor({ state: 'detached' });
  await page.locator('.card:has-text("Binary search check")').locator('button:has-text("Start quiz")').click();
  for (const group of await dialog.locator('fieldset').all()) await group.locator('.quiz-option').first().click();
  await dialog.locator('button:has-text("Check answers")').click();
  const score = await dialog.locator('text=Score:').innerText();
  await dialog.locator('button:has-text("Done")').click();
  return `${count} questions · ${score.trim()}`;
});

await step('UI: AI suggests plan settings that apply cleanly', async () => {
  await go('planner');
  await page.locator('button:has-text("Auto-plan")').click();
  await dialog.locator('summary:has-text("Optional AI schedule suggestions")').click();
  await dialog.locator('textarea').fill(planGoal);
  await dialog.locator('button:has-text("Suggest settings")').click();
  await dialog.locator('button:has-text("Suggest settings")').waitFor({ timeout: 60000 });
  const reason = await dialog.locator('p.notice').innerText();
  const minutes = await dialog.getByRole('spinbutton', { name: /^Daily budget/ }).inputValue();
  assert.ok(Number(minutes) >= 60 && Number(minutes) <= 180, `${minutes} min/day`);
  await dialog.locator('button:has-text("Apply plan")').click();
  const toast = await page.locator('.toast:has-text("study blocks added")').innerText();
  return `${minutes} min/day · ${toast} · "${reason}"`;
});

await step('UI: everything is still there after a reload', async () => {
  await page.reload({ waitUntil: 'networkidle' });
  await go('courses');
  assert.equal(await page.locator('.library-course').count(), 3);
  await go('quizzes');
  await page.locator('.card:has-text("Binary search check")').waitFor();
});

await browser.close();
if (errors.length) console.log(`\nConsole errors:\n${errors.slice(0, 10).join('\n')}`);
const failed = results.filter(r => r.startsWith('FAIL')).length;
console.log(`\n${results.length - failed}/${results.length} live checks passed`);
if (failed || errors.length) process.exit(1);
