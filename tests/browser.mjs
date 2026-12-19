// End-to-end smoke test against a running StudyOS server in local mode.
// Usage: BASE_URL=http://127.0.0.1:3000 npm run test:browser
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';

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
  try {
    await run();
    results.push(`PASS ${name}`);
  } catch (error) {
    results.push(`FAIL ${name}: ${String(error.message || error).split('\n')[0]}`);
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
  assert.equal(await page.locator('.today-row').count(), 4);
  assert.ok(await page.locator('.segment').count() >= 3, 'time breakdown by category');
  assert.equal(await page.locator('.gantt-row').count(), 4);
  assert.equal(await page.locator('.glass-item').count(), 3);
  assert.ok(await page.locator('.activity-card button.heat-cell').count() > 350, 'year of activity cells');
  await page.locator('.activity-card .segmented button:has-text("30 weeks")').click();
  assert.equal(await page.locator('.activity-card .heat-week').count(), 30);
  await page.locator('.activity-card button.heat-cell[data-today="true"]').hover();
  await page.locator('.heat-tip').waitFor();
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

await step('DSA tracker records a solved problem', async () => {
  await go('dsa');
  await page.locator('button:has-text("Add problem")').click();
  await dialog.locator('label:has-text("Problem name") input').fill('Valid Parentheses');
  await dialog.locator('label:has-text("Topics") input').fill('Stack');
  await dialog.locator('label:has-text("Status") select').selectOption('Solved');
  await dialog.locator('button:has-text("Save problem")').click();
  await page.locator('.problem-row:has-text("Valid Parentheses")').waitFor();
  assert.match(await page.locator('.problem-stats').innerText(), /2 \/ 5 solved/);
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

  await go('dsa');
  const problems = await page.locator('.problem-row').count();
  await page.locator('.problem-row:not(.muted) button.min-w-0').first().click();
  await dialog.locator('button[aria-label="Delete this problem"]').click();
  await page.locator('[role="alertdialog"]').getByRole('button', { name: 'Delete', exact: true }).click();
  await dialog.waitFor({ state: 'detached' });
  assert.equal(await page.locator('.problem-row').count(), problems - 1);

  for (const route of ['resources', 'quizzes']) {
    await go(route);
    const cards = await page.locator('.course-grid > .card').count();
    const first = page.locator('.course-grid > .card').first();
    await confirmDelete(first, `Delete ${await first.locator('h2').innerText()}`);
    assert.equal(await page.locator('.course-grid > .card').count(), cards - 1, `${route} item deleted`);
  }
});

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

await browser.close();
if (errors.length) console.log('Console errors:\n' + errors.slice(0, 10).join('\n'));
if (results.some(r => r.startsWith('FAIL')) || errors.length) process.exit(1);
