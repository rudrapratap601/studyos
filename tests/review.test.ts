import assert from 'node:assert/strict';
import test from 'node:test';
import { blankAttempt, blankProblem, cardSchema, check, emptyDsa, exportDsa, fromRows, parseDsa, settingsOf, toRows, type Dsa } from '../lib/dsa';
import { carryOver, insights, reviewDue, reviewSchema, weekReview, type Review } from '../lib/review';
import { sample } from '../lib/sample';
import { blank, newLesson, schema, type Data, type Task } from '../lib/study';
import { blankSubject } from '../lib/subjects';

// The week of Monday 5 January 2026, looked back on from the Sunday that ends it or from later.
const monday = '2026-01-05', sunday = '2026-01-11';
const task = (id: string, date: string, patch: Partial<Task> = {}): Task => ({
  id, title: id, type: 'Study', date, time: '', minutes: 30, done: false, missed: false, lesson: '', start: 0, end: 0, generated: false, ...patch,
});
const logged = (data: Data, day: string, study: number, focus = 0, courses: Record<string, number> = {}) => {
  data.log[day] = { watch: Object.values(courses).reduce((a, b) => a + b, 0), focus, study, courses, practice: 0 };
};
const review = (id: string, patch: Partial<Review> = {}): Review => ({ ...reviewSchema.parse({ id, saved: 1 }), ...patch });
function week(): { data: Data; records: Dsa } {
  const data = blank('Tester');
  data.weekly = 10;
  data.categories.push({ id: 'ai', name: 'AI Engineering', parent: '', color: '#3f5e8c' });
  data.courses.push({ id: 'course', name: 'FastAPI', creator: '', category: 'ai', color: '#3f5e8c', archived: false, current: '', touched: 0, playlist: '', lessons: [
    { ...newLesson({ video: 'abcdefghij0', title: 'Routing', seconds: 1200 }), id: 'l0', done: true, finished: '2026-01-06' },
    { ...newLesson({ video: 'abcdefghij1', title: 'Models', seconds: 1200 }), id: 'l1', done: true, finished: '2026-01-02' },
  ] });
  data.tasks.push(
    task('done-1', '2026-01-05', { done: true, time: '09:00' }), task('done-2', '2026-01-06', { done: true }),
    task('skipped', '2026-01-07', { missed: true, time: '19:00' }), task('late', '2026-01-08', { time: '20:00' }),
    task('late-evening', '2026-01-09', { time: '18:30' }), task('sunday', sunday, { time: '10:00' }),
    task('dsa-rev-2026-01-07', '2026-01-07', { missed: true, type: 'Revision' }),
    task('before', '2026-01-04', { done: true }), task('after', '2026-01-12'),
  );
  logged(data, '2026-01-05', 3600, 1200, { course: 2400 });
  logged(data, '2026-01-06', 7200, 0, { course: 7200 });
  logged(data, '2026-01-08', 1800, 1800);
  logged(data, '2026-01-04', 9000);
  const records = emptyDsa();
  const settings = settingsOf(records);
  records.problems.p1 = { ...blankProblem(settings, 1), id: 'p1', title: 'Two Sum', solved: '2026-01-06',
    revision: { on: true, stage: 1, due: '2026-01-09', history: [{ date: '2026-01-06', rating: 'Good', stage: 0, due: '2026-01-06', next: '2026-01-09' }] } };
  records.problems.p2 = { ...blankProblem(settings, 2), id: 'p2', title: 'Old', solved: '2025-12-20' };
  records.attempts.a1 = { ...blankAttempt('p1', '2026-01-06', settings, 900), id: 'a1' };
  records.attempts.a2 = { ...blankAttempt('p1', '2026-01-10', settings, 600), id: 'a2' };
  records.cards.c1 = cardSchema.parse({ id: 'c1', front: 'What is a hash map?', created: 1, updated: 1,
    revision: { on: true, stage: 1, due: '2026-01-10', history: [{ date: '2026-01-07', rating: 'Good', stage: 0, due: '2026-01-07', next: '2026-01-10' }] } });
  return { data, records };
}

test('a week is added up from the tasks, the study log and the records', () => {
  const { data, records } = week();
  const w = weekReview(data, records, monday, sunday);
  assert.deepEqual([w.start, w.end, w.days.length, w.over, w.future], [monday, sunday, 7, false, false]);
  assert.deepEqual([w.planned, w.done, w.missed, w.waiting, w.rate], [7, 2, 2, 3, 29], 'only the tasks of this week count');
  assert.deepEqual(w.left.map(t => t.id), ['skipped', 'late', 'late-evening'], 'what was left: not completed, or its day passed; today\u2019s task and the revision block are not in it');
  assert.deepEqual([w.seconds, w.goal, w.perDay, w.best, w.focus], [12600, 36000, [3600, 7200, 0, 1800, 0, 0, 0], 1, 3000]);
  assert.deepEqual(w.segments.map(s => [s.name, s.seconds]), [['AI Engineering', 9600], ['Focus sessions', 3000]]);
  assert.deepEqual([w.lessons, w.solved, w.attempts, w.reviews, w.cards], [1, 1, 2, 1, 1]);
  assert.equal(w.activeDays, 5, 'days with study, a finished task, an attempt or a review: Mon, Tue, Wed, Thu, Sat');
  assert.equal(weekReview(data, records, monday, '2026-01-12').over, true);
  assert.equal(weekReview(data, records, monday, '2026-01-12').left.length, 4, 'once the week is over, Sunday\u2019s task is left too');
  const empty = weekReview(blank(), emptyDsa(), monday, sunday);
  assert.deepEqual([empty.planned, empty.rate, empty.seconds, empty.best, empty.left], [0, 0, 0, -1, []]);
});

test('a review is waiting from its day on, for a week in which something happened, until it is saved', () => {
  const { data } = week();
  const due = (today: string, reviews: Record<string, Review> = {}) => reviewDue(data, reviews, today);
  assert.equal(due(sunday), monday, 'on the review day the week that is ending');
  assert.equal(due('2026-01-10'), '2025-12-29', 'before it, the week before: something was logged on its Sunday');
  assert.equal(due('2026-01-14'), monday, 'and the same week through the days that follow');
  assert.equal(due('2026-01-14', { [monday]: review(monday) }), '', 'not once it is saved');
  assert.equal(due('2026-01-18'), '2026-01-12', 'the next week has a task in it');
  assert.equal(due('2026-02-01'), '', 'a week in which nothing happened asks for no review');
  data.reviewDay = 5;
  assert.deepEqual(['2026-01-08', '2026-01-09', sunday].map(day => due(day)), ['2025-12-29', monday, monday], 'the review day can be another weekday');
  assert.equal(reviewDue(blank(), {}, sunday), '');
});

test('what stood out is said in up to three plain sentences', () => {
  const { data, records } = week();
  const said = (today: string, change: (d: Data, r: Dsa) => void = () => {}) => {
    const copy = { data: structuredClone(data), records: structuredClone(records) };
    change(copy.data, copy.records);
    return insights(copy.data, copy.records, weekReview(copy.data, copy.records, monday, today), weekReview(copy.data, copy.records, '2025-12-29', today), today);
  };
  assert.deepEqual(said('2026-01-12'), [
    { kind: 'care', text: 'You finished 2 of 7 planned tasks (29%), down from 100% the week before.' },
    { kind: 'care', text: 'You studied 3h 30m of your 10h goal. That is 1h more than the week before. Reaching it takes about 1h 26m a day.' },
    { kind: 'care', text: '3 of the 4 timed tasks you did not finish were planned for the evening. Try giving that work another time of day.' },
  ]);
  const during = said('2026-01-08');
  assert.equal(during[1].text, '3h 30m of your 10h goal so far. 6h 30m is left for the 4 days that remain, about 1h 38m a day.');
  assert.equal(during[2].text, 'You were active on 5 of 7 days. Tuesday was the strongest, with 2h of study.', 'with too little left undone to show a pattern');

  const reached = said('2026-01-12', d => {
    d.weekly = 3;
    d.tasks = d.tasks.filter(t => t.done);
  });
  assert.deepEqual(reached.slice(0, 2), [
    { kind: 'good', text: 'You finished 2 of 2 planned tasks (100%), the same as the week before.' },
    { kind: 'good', text: 'You studied 3h 30m and reached your 3h goal. That is 1h more than the week before.' },
  ]);
  const exam = said('2026-01-12', (d, r) => {
    d.tasks = [];
    r.subjects.se = { ...blankSubject('#3f5e8c', 1), id: 'se', name: 'Software Engineering', exam: '2026-01-20',
      units: [{ id: 'u', title: 'Unit 1', done: false, confidence: 0, topics: [{ title: 'a', done: true }, { title: 'b', done: false }, { title: 'c', done: false }] }] };
  });
  assert.deepEqual([exam[0].text, exam[2]], ['Nothing was planned this week. Even two or three planned blocks make a week easier to start.',
    { kind: 'care', text: 'The Software Engineering exam is in 8 days: 2 of 3 topics are still to cover.' }]);
  const piled = said('2026-01-12', (d, r) => {
    d.tasks = [];
    for (let i = 0; i < 4; i++) r.cards[`due${i}`] = { ...r.cards.c1, id: `due${i}` };
  });
  assert.equal(piled[2].text, '1 DSA review and 5 flashcards are waiting. A few minutes a day keeps them from piling up.');
  assert.equal(said('2026-01-12').length, 3);
});

test('carrying a task over leaves it on its day as not completed and plans a fresh copy for the coming week', () => {
  const { data } = week();
  data.tasks.push(task('linked', '2026-01-09', { lesson: 'l0', start: 60, end: 600, generated: true, time: '07:30', subject: 'se', unit: 'u' }));
  const before = data.tasks.length;
  assert.equal(carryOver(data, ['late', 'skipped', 'linked', 'done-1', 'dsa-rev-2026-01-07', 'nobody'], '2026-01-12'), 3);
  const byId = (id: string) => data.tasks.find(t => t.id === id)!;
  assert.deepEqual(['late', 'skipped', 'linked'].map(id => [byId(id).date, byId(id).missed, byId(id).carried, byId(id).done]),
    [['2026-01-08', true, true, false], ['2026-01-07', true, true, false], ['2026-01-09', true, true, false]]);
  assert.deepEqual([byId('done-1').carried, byId('dsa-rev-2026-01-07').carried], [undefined, undefined], 'a finished task and the revision block are left as they are');
  const copies = data.tasks.slice(before);
  assert.deepEqual(copies.map(t => [t.title, t.date, t.time, t.missed, t.done, 'carried' in t && t.carried !== undefined]), [
    ['late', '2026-01-15', '20:00', false, false, false], ['skipped', '2026-01-14', '19:00', false, false, false], ['linked', '2026-01-16', '07:30', false, false, false],
  ], 'the same weekday and time, a week on');
  assert.deepEqual([copies[2].lesson, copies[2].start, copies[2].end, copies[2].generated, copies[2].subject, copies[2].unit], ['l0', 60, 600, true, 'se', 'u']);
  assert.equal(new Set(data.tasks.map(t => t.id)).size, data.tasks.length);
  assert.equal(carryOver(data, ['late', 'skipped', 'linked'], '2026-01-12'), 0, 'a task is carried once');
  assert.equal(schema.safeParse(data).success, true);
  assert.equal(weekReview(data, emptyDsa(), monday, '2026-01-12').left.length, 5, 'the week keeps its record of what was not done');

  const late = blank();
  late.tasks.push(task('old', '2026-01-06'));
  carryOver(late, ['old'], '2026-01-21');
  assert.equal(late.tasks[1].date, '2026-01-27', 'reviewing late, the copy lands on the next such weekday, never in the past');
});

test('a saved review is one record a week, travels in the backup, and older data loads without it', () => {
  const saved = review(monday, { well: 'Mornings worked.', change: 'Plan less.', priorities: ['Finish unit 3', 'Mock test'], planned: 7, done: 2, missed: 2, seconds: 12600, goal: 36000 });
  const store = { ...emptyDsa(), reviews: { [monday]: saved } };
  assert.deepEqual(toRows(store), [{ kind: 'review', id: monday, data: saved }]);
  assert.deepEqual(fromRows(toRows(store)), { dsa: store, skipped: 0 });
  assert.equal(check(emptyDsa(), store).error, undefined);
  assert.match(check(emptyDsa(), { ...emptyDsa(), reviews: { [monday]: { ...saved, priorities: ['a', 'b', 'c', 'd'] } } }).error ?? '', /priorities/);
  assert.match(check(emptyDsa(), { ...emptyDsa(), reviews: { week: { ...saved, id: 'week' } } }).error ?? '', /id/);
  assert.deepEqual(parseDsa(exportDsa(store)).reviews, { [monday]: saved });
  const older = exportDsa(emptyDsa()) as Record<string, unknown>;
  delete older.reviews;
  assert.deepEqual(parseDsa(older).reviews, {});
  assert.deepEqual(reviewSchema.parse({ id: monday, saved: 5 }),
    { id: monday, well: '', change: '', priorities: [], planned: 0, done: 0, missed: 0, seconds: 0, goal: 0, saved: 5 });
  const old = structuredClone(sample()) as unknown as Record<string, unknown>;
  delete old.reviewDay;
  assert.equal(schema.parse(old).reviewDay, 0, 'a workspace saved before the review day existed reviews on Sunday');
});
