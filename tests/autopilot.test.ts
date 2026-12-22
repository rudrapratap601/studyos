import assert from 'node:assert/strict';
import test from 'node:test';
import { buildSession, choices, type SessionOptions } from '../lib/autopilot';
import { blankProblem, cardSchema, check, emptyDsa, exportDsa, fromRows, parseDsa, settingsOf, toRows, type Dsa } from '../lib/dsa';
import { weekReview } from '../lib/review';
import { sessionSchema, type Session } from '../lib/session';
import { blank, newLesson, type Data, type Task } from '../lib/study';
import { blankSubject } from '../lib/subjects';

const today = '2026-01-07';
const noon = 12 * 60;
const task = (id: string, patch: Partial<Task> = {}): Task => ({
  id, title: id, type: 'Study', date: today, time: '', minutes: 30, done: false, missed: false, lesson: '', start: 0, end: 0, generated: false, ...patch,
});
const ask = (patch: Partial<SessionOptions> = {}): SessionOptions => ({ minutes: 25, focus: '', reviews: true, cards: true, practice: true, ...patch });
function state(): { data: Data; records: Dsa } {
  const data = blank('Tester');
  data.courses.push({ id: 'course', name: 'FastAPI', creator: '', category: '', color: '#3f5e8c', archived: false, current: 'l1', touched: 5, playlist: '', lessons: [
    { ...newLesson({ video: 'abcdefghij0', title: 'Routing', seconds: 1200 }), id: 'l0', done: true },
    { ...newLesson({ video: 'abcdefghij1', title: 'Models', seconds: 3600 }), id: 'l1', position: 700,
      chapters: [{ title: 'Fields', start: 0, done: true }, { title: 'Validation', start: 600, done: false }, { title: 'Nesting', start: 1800, done: false }] },
  ] });
  data.tasks.push(
    task('later', { time: '17:00', minutes: 45 }), task('due', { time: '10:30', minutes: 20 }), task('anytime'),
    task('lecture', { time: '11:00', minutes: 30, lesson: 'l1', type: 'Lesson', start: 600, end: 1800 }),
    task('finished', { time: '08:00', done: true }), task('skipped', { time: '09:00', missed: true }),
    task('dsa-rev-2026-01-07', { type: 'Revision' }), task('old', { date: '2026-01-05' }), task('tomorrow', { date: '2026-01-08' }),
  );
  const records = emptyDsa();
  const settings = settingsOf(records);
  const due = { on: true, stage: 0, due: today, history: [] };
  records.problems.p1 = { ...blankProblem(settings, 1), id: 'p1', title: 'Two Sum', topics: ['Arrays'], status: 'Solved', revision: due };
  records.problems.p2 = { ...blankProblem(settings, 2), id: 'p2', title: 'Number of Islands', topics: ['Graphs'], status: 'Stuck', revision: due };
  for (let i = 0; i < 5; i++) records.cards[`c${i}`] = cardSchema.parse({ id: `c${i}`, front: `Card ${i}`, created: i, updated: i, revision: due });
  records.subjects.se = { ...blankSubject('#3f5e8c', 2), id: 'se', name: 'Software Engineering', exam: '2026-01-20',
    units: [{ id: 'u1', title: 'Unit 1', done: false, confidence: 0, topics: [] }] };
  records.subjects.db = { ...blankSubject('#3f624d', 1), id: 'db', name: 'Databases', units: [{ id: 'u1', title: 'Unit 1', done: false, confidence: 0, topics: [] }] };
  records.subjects.done = { ...blankSubject('#3f624d', 3), id: 'done', name: 'Finished', exam: '2026-01-09', units: [{ id: 'u', title: 'Unit', done: true, confidence: 0, topics: [] }] };
  return { data, records };
}
const shape = (steps: { kind: string; title: string; minutes: number }[]) => steps.map(step => [step.kind, step.title, step.minutes]);

test('what a session can be spent on is listed in the order it would be picked', () => {
  const { data, records } = state();
  assert.deepEqual(choices(data, records, today, noon).map(c => [c.key, c.title, c.detail, c.route, c.minutes]), [
    ['task:due', 'due', 'Planned for 10:30 AM', '', 20],
    ['task:lecture', 'lecture', 'FastAPI · Planned for 11:00 AM', 'learn/course/l1/700', 30],
    ['task:anytime', 'anytime', 'Planned for today', '', 30],
    ['task:later', 'later', 'Planned for 5:00 PM', '', 45],
    ['task:old', 'old', 'Left from Mon, Jan 5', '', 30],
    ['course:course', 'Continue FastAPI', 'Validation', 'learn/course/l1', 0],
    ['subject:se', 'Software Engineering', 'Next · Unit 1 · Exam in 13 days', 'subjects/se', 0],
    ['subject:db', 'Databases', 'Next · Unit 1', 'subjects/db', 0],
    ['free', 'Free study', 'Nothing linked: the time is yours', '', 0],
  ], 'tasks that are done, marked not completed, for another day, or the planner\u2019s own revision block are not offered');
  assert.deepEqual(choices(blank(), emptyDsa(), today, noon).map(c => c.key), ['free']);
});

test('a short session warms up with what is due and gives the rest to the planned work', () => {
  const { data, records } = state();
  const built = buildSession(data, records, today, noon, ask());
  assert.deepEqual(shape(built.steps), [['reviews', 'Review 2 DSA problems', 5], ['cards', '5 flashcards', 2], ['task', 'due', 18]],
    'the warm-up is capped, and a tail under ten minutes stays with the task');
  assert.deepEqual([built.steps[0].route, built.steps[1].route, built.steps[2].task, built.chosen, built.minutes, built.due], ['dsa/revision/session', 'dsa/cards/review', 'due', 'task:due', 25, { reviews: 2, cards: 5 }]);
  assert.equal(built.steps.reduce((n, step) => n + step.minutes, 0), 25);
  assert.deepEqual(shape(buildSession(data, records, today, noon, ask({ reviews: false, cards: false })).steps), [['task', 'due', 25]]);
  assert.deepEqual(shape(buildSession(blank(), emptyDsa(), today, noon, ask()).steps), [['free', 'Free study', 25]], 'with nothing planned and nothing due');
});

test('a longer session works through the plan in order and ends with one practice problem', () => {
  const { data, records } = state();
  const fifty = buildSession(data, records, today, noon, ask({ minutes: 50 }));
  assert.deepEqual(shape(fifty.steps), [['reviews', 'Review 2 DSA problems', 6], ['cards', '5 flashcards', 3], ['task', 'due', 26], ['practice', 'Number of Islands', 15]],
    'the practice problem is the unsolved one from the weakest topic');
  assert.deepEqual([fifty.steps[3].route, fifty.steps[3].detail], ['dsa/problems/p2', 'Practice · Graphs']);
  const plain = buildSession(data, records, today, noon, ask({ minutes: 50, practice: false, reviews: false, cards: false }));
  assert.deepEqual(shape(plain.steps), [['task', 'due', 20], ['task', 'lecture', 30]], 'a task takes its planned length and the next one follows');
  assert.equal(plain.steps[1].route, 'learn/course/l1/700');

  const ninety = buildSession(data, records, today, noon, ask({ minutes: 90 }));
  assert.deepEqual(shape(ninety.steps), [['reviews', 'Review 2 DSA problems', 6], ['cards', '5 flashcards', 3], ['task', 'due', 20], ['task', 'lecture', 36],
    ['break', 'Break', 5], ['practice', 'Number of Islands', 20]]);
  assert.equal(ninety.steps.reduce((n, step) => n + step.minutes, 0), 90);
  const long = buildSession(data, records, today, noon, ask({ minutes: 90, practice: false, focus: 'course:course' }));
  assert.deepEqual(shape(long.steps).slice(2), [['course', 'Continue FastAPI', 38], ['break', 'Break', 5], ['course', 'Continue FastAPI', 38]], 'one long piece of work is cut in two around the break');
  assert.equal(long.steps[4].detail, 'Continued after the break');
  const several = buildSession(data, records, today, noon, ask({ minutes: 120, practice: false, reviews: false, cards: false }));
  assert.deepEqual(shape(several.steps), [['task', 'due', 20], ['task', 'lecture', 30], ['break', 'Break', 5], ['task', 'anytime', 30], ['task', 'later', 35]]);
});

test('the main work can be chosen, and odd lengths are kept within bounds', () => {
  const { data, records } = state();
  const subject = buildSession(data, records, today, noon, ask({ minutes: 50, focus: 'subject:se' }));
  assert.deepEqual(shape(subject.steps).slice(2), [['subject', 'Software Engineering', 26], ['practice', 'Number of Islands', 15]]);
  assert.equal(subject.steps[2].route, 'subjects/se');
  assert.equal(buildSession(data, records, today, noon, ask({ focus: 'task:gone' })).chosen, 'task:due', 'something that no longer exists falls back to the first pick');
  assert.deepEqual([buildSession(data, records, today, noon, ask({ minutes: 3 })).minutes, buildSession(data, records, today, noon, ask({ minutes: 999 })).minutes], [10, 240]);
  assert.deepEqual(shape(buildSession(data, records, today, noon, ask({ minutes: 10 })).steps), [['reviews', 'Review 2 DSA problems', 3], ['task', 'due', 7]]);
  // Before the first timed task of the day, the tasks for any time lead.
  assert.equal(buildSession(data, records, today, 8 * 60, ask()).chosen, 'task:anytime');
});

test('a finished session is one stored record and is counted in its week', () => {
  const session: Session = sessionSchema.parse({ id: 's1', date: today, started: 5, minutes: 50, seconds: 2400, note: 'Good hour.',
    steps: [{ kind: 'reviews', title: 'Review 2 DSA problems', minutes: 6, seconds: 300, done: true }, { kind: 'task', title: 'due', minutes: 44, seconds: 2100, done: false }] });
  const store = { ...emptyDsa(), sessions: { s1: session } };
  assert.deepEqual(toRows(store), [{ kind: 'session', id: 's1', data: session }]);
  assert.deepEqual(fromRows(toRows(store)), { dsa: store, skipped: 0 });
  assert.equal(check(emptyDsa(), store).error, undefined);
  assert.match(check(emptyDsa(), { ...emptyDsa(), sessions: { s1: { ...session, minutes: 0 } } }).error ?? '', /minutes/);
  assert.deepEqual(parseDsa(exportDsa(store)).sessions, { s1: session });
  const older = exportDsa(emptyDsa()) as Record<string, unknown>;
  delete older.sessions;
  assert.deepEqual(parseDsa(older).sessions, {});
  const later = { ...session, id: 's2', started: 9 }, earlier = { ...session, id: 's0', started: 2 };
  const three = { ...emptyDsa(), sessions: { s1: session, s2: later, s0: earlier } };
  assert.deepEqual(weekReview(blank(), three, '2026-01-05', '2026-01-11').sessions.map(each => each.id), ['s0', 's1', 's2'], 'in the order they were held');
  assert.deepEqual(weekReview(blank(), store, '2026-01-12', '2026-01-18').sessions, []);
});
