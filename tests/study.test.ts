import assert from 'node:assert/strict';
import test from 'node:test';
import { sample } from '../lib/sample';
import {
  activeDays, arrange, blank, breakdown, chapterAt, complete, completeChapter, dayKey, descendants, keepDone, longestStreak, move, newLesson,
  parseChapters, parseYouTube, pathFor, plans, progress, removeCourse, removePlan, schedule, schema, setTaskState, shift, splitEvenly, stamp, streak,
  taskState, toMinutes, waiting, type Data, type Plan, type Task,
} from '../lib/study';

function workspace(seconds: number[]): Data {
  const data = blank('Tester');
  data.courses.push({
    id: 'course', name: 'Algorithms', creator: '', category: '', color: '#5355de', archived: false, current: '', touched: 0,
    playlist: '', lessons: seconds.map((s, i) => ({ ...newLesson({ video: `abcdefghij${i}`, title: `Lesson ${i + 1}`, seconds: s }), id: `l${i}` })),
  });
  return data;
}
const plan = (patch: Partial<Plan> = {}): Plan => ({
  courses: ['course'], from: '2026-01-05', through: '2026-01-10', minutes: 60, weekdays: [0, 1, 2, 3, 4, 5, 6],
  start: '09:00', speed: 1, revision: 0, ...patch,
});
const task = (patch: Partial<Task>): Task => ({
  id: 'manual', title: 'Manual practice', type: 'Practice', date: '2026-01-05', time: '09:00', minutes: 30,
  done: false, missed: false, lesson: '', start: 0, end: 0, generated: false, ...patch,
});
function covered(tasks: Task[], lesson: string, seconds: number) {
  const parts = tasks.filter(t => t.lesson === lesson).sort((a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time));
  assert.equal(parts[0].start, 0);
  parts.slice(1).forEach((p, i) => assert.equal(p.start, parts[i].end, `${lesson} segments are contiguous`));
  assert.equal(parts.at(-1)!.end, seconds);
}

test('recognizes YouTube videos and playlists only on YouTube hosts', () => {
  assert.deepEqual(parseYouTube('https://www.youtube.com/watch?v=dQw4w9WgXcQ&list=PL590L5WQmH8fJ54F369BLDSqIwcs-TCfs'),
    { video: 'dQw4w9WgXcQ', playlist: 'PL590L5WQmH8fJ54F369BLDSqIwcs-TCfs' });
  assert.deepEqual(parseYouTube('youtu.be/dQw4w9WgXcQ?t=42'), { video: 'dQw4w9WgXcQ', playlist: '' });
  assert.deepEqual(parseYouTube('https://m.youtube.com/shorts/dQw4w9WgXcQ'), { video: 'dQw4w9WgXcQ', playlist: '' });
  assert.deepEqual(parseYouTube('https://youtube.com/playlist?list=PLabc123456'), { video: '', playlist: 'PLabc123456' });
  for (const bad of ['https://youtube.com.example.org/watch?v=dQw4w9WgXcQ', 'https://example.com/watch?v=dQw4w9WgXcQ', 'not a link', 'https://youtube.com/watch?v=short']) {
    assert.deepEqual(parseYouTube(bad), { video: '', playlist: '' }, bad);
  }
});

test('splits long lectures into daily blocks that respect the budget', () => {
  const data = workspace([3600, 1200, 7200]);
  const result = schedule(data, plan({ revision: 1 }));
  assert.equal(result.missing, 0);
  assert.equal(result.slots, 6);
  for (let i = 0; i < 6; i++) {
    const day = result.tasks.filter(t => t.date === shift('2026-01-05', i));
    assert.ok(day.reduce((n, t) => n + t.minutes, 0) <= 60);
  }
  ['l0', 'l1', 'l2'].forEach((lesson, i) => covered(result.tasks, lesson, [3600, 1200, 7200][i]));
  const revision = result.tasks.filter(t => t.type === 'Revision');
  assert.deepEqual(revision.map(t => t.date), ['2026-01-10']);
  assert.equal(revision[0].title, 'Revise Algorithms');
});

test('packs around existing timed work and honours speed and progress', () => {
  const data = workspace([3600, 1800]);
  data.courses[0].lessons[0].position = 1800;
  data.tasks.push(task({}));
  const result = schedule(data, plan({ speed: 2, through: '2026-01-05' }));
  const day = result.tasks.sort((a, b) => a.time.localeCompare(b.time));
  assert.equal(result.missing, 0);
  assert.equal(day[0].time, '09:30', 'starts after the manual task');
  assert.equal(day[0].start, 1800, 'resumes at the saved position');
  assert.equal(day[0].minutes, 15, '30 minutes of video at 2x');
  assert.equal(day.reduce((n, t) => n + t.minutes, 0), 30, 'manual task consumes half the budget');
  for (const t of day) assert.ok(toMinutes(t.time) >= toMinutes('09:30'));
});

test('reports overflow instead of exceeding the plan', () => {
  const result = schedule(workspace([10800]), plan({ through: '2026-01-06' }));
  assert.equal(result.tasks.reduce((n, t) => n + t.minutes, 0), 120);
  assert.equal(Math.round(result.missing), 3600);
});

test('rebuilds only pending generated blocks for the selected lectures', () => {
  const data = workspace([1200]);
  const generated = task({ id: 'old', generated: true, lesson: 'l0', date: '2026-01-01', type: 'Lesson' });
  const done = task({ id: 'done', generated: true, lesson: 'l0', done: true, type: 'Lesson', end: 600 });
  data.tasks.push(generated, done, task({ id: 'manual', date: '2026-01-07' }));
  const result = schedule(data, plan());
  assert.deepEqual(result.replacing, ['old']);
  assert.equal(result.tasks[0].start, 600, 'continues after a completed segment');
});

test('keeps category paths and descendants safe from cycles', () => {
  const categories = [
    { id: 'a', name: 'AI', parent: 'b', color: '#000000' },
    { id: 'b', name: 'ML', parent: 'a', color: '#000000' },
    { id: 'c', name: 'DL', parent: 'b', color: '#000000' },
  ];
  assert.equal(pathFor(categories, 'c'), 'AI / ML / DL');
  assert.deepEqual([...descendants(categories, 'b')].sort(), ['a', 'b', 'c']);
  const items = [1, 2, 3];
  move(items, 0, 2);
  assert.deepEqual(items, [2, 3, 1]);
  move(items, 0, 9);
  assert.deepEqual(items, [2, 3, 1]);
});

test('formats time and counts study streaks', () => {
  assert.equal(stamp(96), '1:36');
  assert.equal(stamp(3725), '1:02:05');
  const data = blank();
  ['2026-02-10', '2026-02-09', '2026-02-07'].forEach(d => { data.log[d] = { watch: 0, focus: 0, study: 900, courses: {}, practice: 0 }; });
  assert.equal(streak(data, '2026-02-10'), 2);
  assert.equal(streak(data, '2026-02-11'), 2, 'today can still be studied');
  assert.equal(streak(data, '2026-02-12'), 0);
});

test('demo and empty workspaces satisfy the storage schema', () => {
  assert.ok(schema.safeParse(blank()).success);
  const demo = sample();
  assert.ok(schema.safeParse(demo).success);
  const bad = structuredClone(demo);
  bad.problems[0].url = 'javascript:alert(1)';
  assert.equal(schema.safeParse(bad).success, false);
});
test('spreads lectures evenly up to the deadline when requested', () => {
  const data = workspace([3600, 3600]);
  const result = schedule(data, plan({ spread: true, minutes: 120, through: '2026-01-08' }));
  assert.equal(result.missing, 0);
  assert.equal(result.cap, 30, '120 minutes over 4 days');
  assert.equal(result.finish, '2026-01-08');
  for (const day of ['2026-01-05', '2026-01-06', '2026-01-07', '2026-01-08']) {
    assert.equal(result.tasks.filter(t => t.date === day).reduce((n, t) => n + t.minutes, 0), 30);
  }
  covered(result.tasks, 'l0', 3600);
  covered(result.tasks, 'l1', 3600);
  const early = schedule(data, plan({ minutes: 120, through: '2026-01-08' }));
  assert.equal(early.finish, '2026-01-05', 'without spreading the full budget is used');
});
const description = `FastAPI Full Course — build & deploy a real API.
Timestamps:
00:00:00 Course Overview & Introduction
00:02:40 What is an API? (Client-Server Architecture)
00:08:00 - What is FastAPI & Why Developers Love It
[00:11:30] Virtual Environment Setup & Installation
⌨️ (0:15:00) Writing Your First FastAPI Endpoint
5. 17:45 Exploring Interactive Swagger UI (/docs)
HTTP Methods Overview (GET, POST, PUT, DELETE) - 24:00
1:02:03 – Deep dive
Follow us for live classes at 10:00 AM every day
Duration: 8:37:56`;

test('reads chapter timestamps from real-world description formats', () => {
  const chapters = parseChapters(description, 31076);
  assert.deepEqual(chapters.map(c => c.start), [0, 160, 480, 690, 900, 1065, 1440, 3723]);
  assert.deepEqual(chapters.map(c => c.title), [
    'Course Overview & Introduction', 'What is an API? (Client-Server Architecture)', 'What is FastAPI & Why Developers Love It',
    'Virtual Environment Setup & Installation', 'Writing Your First FastAPI Endpoint', 'Exploring Interactive Swagger UI (/docs)',
    'HTTP Methods Overview (GET, POST, PUT, DELETE)', 'Deep dive',
  ]);
  assert.ok(chapters.every(c => !c.done));
  assert.deepEqual(parseChapters('0:30 Setup\n5:00 Routing').map(c => [c.start, c.title]), [[0, 'Introduction'], [30, 'Setup'], [300, 'Routing']]);
  assert.deepEqual(parseChapters('Only one 0:00 timestamp here'), []);
  assert.deepEqual(parseChapters('No timestamps at all'), []);
});

test('splits a long video evenly without a tiny final part', () => {
  assert.equal(splitEvenly(31076, 30).length, 18);
  assert.deepEqual(splitEvenly(3630, 30).map(c => c.start), [0, 1800]);
  assert.deepEqual(splitEvenly(1200, 30), []);
});

function topics(): Data {
  const data = workspace([3600]);
  data.courses[0].lessons[0].chapters = parseChapters('0:00 Intro\n10:00 Basics\n25:00 Routing\n40:00 Deploy', 3600);
  return data;
}

test('tracks progress and completion per topic', () => {
  const data = topics();
  const lesson = data.courses[0].lessons[0];
  data.tasks.push(task({ id: 'first', lesson: lesson.id, type: 'Lesson', start: 0, end: 1500 }));
  assert.deepEqual(progress(data.courses[0]), { done: 0, total: 4, percent: 0, remaining: 3600, unit: 'topics' });
  completeChapter(data, lesson, 0, true);
  assert.equal(data.tasks[0].done, false, 'task needs both topics it covers');
  completeChapter(data, lesson, 1, true);
  assert.equal(data.tasks[0].done, true);
  lesson.position = 1800;
  assert.equal(progress(data.courses[0]).remaining, 1800, 'counts the unwatched part of the current topic');
  completeChapter(data, lesson, 2, true);
  completeChapter(data, lesson, 3, true);
  assert.equal(lesson.done, true, 'finishing every topic completes the video');
  completeChapter(data, lesson, 3, false);
  assert.equal(lesson.done, false);
  complete(data, lesson, true);
  assert.ok(lesson.chapters.every(c => c.done));
  assert.equal(chapterAt(lesson, 1499), 1);
  assert.deepEqual(keepDone(parseChapters('0:00 Intro\n12:00 Basics'), lesson.chapters).map(c => c.done), [true, false]);
});

test('plans topics as merged daily blocks', () => {
  const data = topics();
  const packed = schedule(data, plan({ through: '2026-01-06' }));
  assert.equal(packed.tasks.length, 1);
  assert.equal(packed.tasks[0].title, 'Intro + 3 more topics');
  assert.equal(packed.tasks[0].end, 3600);
  const spread = schedule(data, plan({ through: '2026-01-06', spread: true }));
  assert.equal(spread.cap, 30);
  assert.deepEqual(spread.tasks.map(t => [t.date, t.title, t.start, t.end]), [
    ['2026-01-05', 'Intro + 2 more topics', 0, 1800],
    ['2026-01-06', 'Routing (continued) + 1 more topic', 1800, 3600],
  ]);
  data.courses[0].lessons[0].chapters[0].done = true;
  assert.equal(schedule(data, plan({ through: '2026-01-06' })).tasks[0].start, 600, 'finished topics are skipped');
});

test('workspaces saved before topics and timer settings still load', () => {
  const old = structuredClone(sample()) as unknown as Record<string, unknown> & { courses: { lessons: Record<string, unknown>[] }[] };
  delete old.timer;
  delete old.autoplay;
  delete old.speed;
  old.courses.forEach(c => c.lessons.forEach(l => { delete l.chapters; }));
  const parsed = schema.parse(old);
  assert.equal(parsed.timer.focus, 25);
  assert.equal(parsed.autoplay, true);
  assert.equal(parsed.speed, 1);
  assert.deepEqual(parsed.courses[0].lessons[0].chapters, []);
});
test('splits the 8.6-hour FastAPI course into its 40 description chapters', async () => {
  const { readFile } = await import('node:fs/promises');
  const text = await readFile(new URL('./fixtures/fastapi-description.txt', import.meta.url), 'utf8');
  const chapters = parseChapters(text, 31076);
  assert.equal(chapters.length, 40);
  assert.equal(chapters[0].title, 'Course Overview & Introduction');
  assert.deepEqual([chapters[9].start, chapters[9].title], [3050, 'Path Parameters & Error Handling (HTTPException)']);
  assert.deepEqual([chapters[39].start, chapters[39].title], [31020, 'Outro & Summary']);
});
test('splits learning time by top-level category, other videos and focus', () => {
  const data = blank();
  data.categories = [
    { id: 'ai', name: 'AI & ML', parent: '', color: '#b4532a' },
    { id: 'dl', name: 'Deep learning', parent: 'ai', color: '#3f624d' },
  ];
  data.courses.push(
    { ...workspace([600]).courses[0], id: 'nn', category: 'dl' },
    { ...workspace([600]).courses[0], id: 'misc', category: '' },
  );
  data.log['2026-03-02'] = { watch: 3000, focus: 1200, study: 3600, courses: { nn: 1800, misc: 600 }, practice: 0 };
  data.log['2026-03-03'] = { watch: 0, focus: 600, study: 600, courses: {}, practice: 0 };
  const result = breakdown(data, ['2026-03-02', '2026-03-03', '2026-03-04']);
  assert.deepEqual(result.segments.map(s => [s.name, s.seconds]), [
    ['AI & ML', 1800], ['Focus sessions', 1200], ['Other courses', 600], ['Other videos', 600],
  ]);
  assert.equal(result.total, 4200, 'study time plus nothing double counted');
});

test('finds the longest streak of active days', () => {
  assert.equal(longestStreak(new Set(['2026-01-01', '2026-01-02', '2026-01-03', '2026-01-05', '2026-01-06'])), 3);
  assert.equal(longestStreak(new Set()), 0);
  const data = blank();
  data.tasks.push(task({ done: true, date: '2026-01-09' }));
  data.log['2026-01-10'] = { watch: 0, focus: 0, study: 120, courses: {}, practice: 0 };
  data.log['2026-01-11'] = { watch: 0, focus: 0, study: 30, courses: {}, practice: 0 };
  assert.deepEqual([...activeDays(data)].sort(), ['2026-01-09', '2026-01-10'], 'under a minute does not count');
});

test('a study plan is listed per course and deleted without touching manual or completed work', () => {
  const data = workspace([1800, 1800, 1800]);
  data.tasks.push(...schedule(data, plan({ revision: 1, through: '2026-01-08' })).tasks, task({ id: 'manual' }));
  assert.ok(data.tasks.some(t => t.generated && t.type === 'Revision'), 'a revision block was planned');
  data.tasks.find(t => t.generated && t.lesson)!.done = true;
  const pending = data.tasks.filter(t => t.generated && !t.done).length;
  const [only] = plans(data);
  assert.equal(only.course.id, 'course');
  assert.equal(only.blocks, pending, 'pending lecture and revision blocks are part of the plan');
  assert.equal(removePlan(data, 'course'), pending);
  assert.deepEqual(plans(data), []);
  assert.ok(data.tasks.some(t => t.id === 'manual'), 'manual task kept');
  assert.equal(data.tasks.filter(t => t.generated).length, 1, 'completed block kept as history');
});

test('a task marked not completed is settled, and is neither done nor waiting', () => {
  const t = task({});
  assert.deepEqual([taskState(t), waiting(t)], ['todo', true]);
  setTaskState(t, 'missed');
  assert.deepEqual([t.done, t.missed, taskState(t), waiting(t)], [false, true, 'missed', false]);
  setTaskState(t, 'done');
  assert.deepEqual([t.done, t.missed, taskState(t), waiting(t)], [true, false, 'done', false], 'ticking it takes the mark off');
  setTaskState(t, 'todo');
  assert.deepEqual([t.done, t.missed, waiting(t)], [false, false, true]);

  const data = blank();
  data.tasks.push(task({ missed: true, date: '2026-01-09' }));
  assert.deepEqual([...activeDays(data)], [], 'a day with only a task that was not completed is not a study day');

  const old = structuredClone(sample()) as unknown as { tasks: Record<string, unknown>[] };
  old.tasks.forEach(saved => { delete saved.missed; });
  assert.ok(schema.parse(old).tasks.every(saved => saved.missed === false), 'workspaces saved before the mark existed still load');
});

test('Auto-plan and plan deletion leave blocks marked not completed alone, and plan their lectures again', () => {
  const data = workspace([1200]);
  data.tasks.push(
    task({ id: 'skipped', generated: true, lesson: 'l0', type: 'Lesson', date: '2026-01-05', time: '09:00', minutes: 20, end: 1200, missed: true }),
    task({ id: 'open', generated: true, lesson: 'l0', type: 'Lesson', date: '2026-01-06', minutes: 20, end: 1200 }),
  );
  const result = schedule(data, plan());
  assert.deepEqual(result.replacing, ['open'], 'only the block still waiting is rebuilt');
  assert.deepEqual(result.tasks.map(t => [t.date, t.time, t.start, t.minutes, t.missed]), [['2026-01-05', '09:00', 0, 20, false]],
    'the lecture is planned again from its start, in the time the skipped block had held');

  const planned = workspace([1800, 1800, 1800]);
  planned.tasks.push(...schedule(planned, plan({ through: '2026-01-08' })).tasks);
  const skipped = planned.tasks[0];
  setTaskState(skipped, 'missed');
  const open = planned.tasks.filter(waiting).length;
  assert.equal(open, planned.tasks.length - 1);
  assert.equal(plans(planned)[0].blocks, open, 'the plan counts what is still to do');
  assert.equal(removePlan(planned, 'course'), open);
  assert.deepEqual(planned.tasks.map(t => [t.id, t.missed]), [[skipped.id, true]], 'the block marked not completed stays as history');
});

test('finishing a lecture ticks its blocks, except one marked not completed on an earlier day', () => {
  const data = workspace([600]);
  const today = dayKey();
  data.tasks.push(
    task({ id: 'earlier', lesson: 'l0', type: 'Lesson', date: shift(today, -1), missed: true }),
    task({ id: 'today', lesson: 'l0', type: 'Lesson', date: today, missed: true }),
    task({ id: 'overdue', lesson: 'l0', type: 'Lesson', date: shift(today, -2) }),
  );
  complete(data, data.courses[0].lessons[0], true);
  assert.deepEqual(data.tasks.map(t => [t.id, taskState(t)]), [['earlier', 'missed'], ['today', 'done'], ['overdue', 'done']]);

  const split = topics();
  const lesson = split.courses[0].lessons[0];
  split.tasks.push(
    task({ id: 'earlier', lesson: lesson.id, type: 'Lesson', date: shift(today, -1), start: 0, end: 600, missed: true }),
    task({ id: 'today', lesson: lesson.id, type: 'Lesson', date: today, start: 0, end: 600, missed: true }),
  );
  completeChapter(split, lesson, 0, true);
  assert.deepEqual(split.tasks.map(t => [t.id, taskState(t)]), [['earlier', 'missed'], ['today', 'done']], 'the same holds topic by topic');
});

test('deleting a course removes its unfinished plan and keeps notes, links and history unlinked', () => {
  const data = workspace([1800, 1800]);
  data.tasks.push(...schedule(data, plan()).tasks);
  data.tasks[0].done = true;
  const completed = data.tasks[0].id;
  data.notes.push({ id: 'note', title: 'Idea', text: 'Loop invariant', lesson: 'l0', at: 30, updated: 0 });
  data.links.push({ id: 'link', title: 'Docs', url: 'https://example.com/', tags: '', course: 'course', category: '', favorite: false });
  removeCourse(data, 'course');
  assert.equal(data.courses.length, 0);
  assert.deepEqual(data.tasks.map(t => t.id), [completed], 'only the completed block remains');
  assert.equal(data.tasks[0].lesson, '');
  assert.equal(data.notes[0].lesson, '', 'note kept but unlinked');
  assert.equal(data.links[0].course, '', 'resource kept but unlinked');
  assert.ok(schema.safeParse(data).success, 'workspace stays valid');
});

test('courses can be put in study order without moving the others', () => {
  const data = blank('Tester');
  for (const [key, category] of [['js', 'web'], ['agentic', 'ai'], ['genai', 'ai'], ['fastapi', 'ai']]) {
    data.courses.push({ id: key, name: key, creator: '', category, color: '#5355de', archived: false, current: '', touched: 0, playlist: '', lessons: [] });
  }
  arrange(data, ['fastapi', 'genai', 'agentic']);
  assert.deepEqual(data.courses.map(c => c.id), ['js', 'fastapi', 'genai', 'agentic'], 'AI courses reordered, JavaScript stays first');
  arrange(data, ['agentic', 'js']);
  assert.deepEqual(data.courses.map(c => c.id), ['agentic', 'fastapi', 'genai', 'js'], 'only the listed courses swap places');
  arrange(data, ['fastapi', 'unknown']);
  assert.deepEqual(data.courses.map(c => c.id), ['agentic', 'fastapi', 'genai', 'js'], 'unknown ids change nothing');
});
