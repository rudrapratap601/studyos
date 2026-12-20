import assert from 'node:assert/strict';
import test from 'node:test';
import {
  blankAttempt, blankMistake, blankProblem, editSettings, emptyDsa, logAttempt, review, settingsOf, type Attempt, type Problem,
} from '../lib/dsa';
import {
  analyse, dsaStreak, goalProgress, listed, masteryBy, practiceQueue, problemScore, recentActivity, recommend, type PracticeOptions,
} from '../lib/dsa-insights';
import { shift } from '../lib/study';

// A Wednesday, so the week began two days earlier.
const today = '2026-03-11';
const settings = settingsOf(emptyDsa());
const ago = (days: number) => shift(today, -days);
function store() {
  const d = emptyDsa();
  let n = 0;
  const add = (title: string, patch: Partial<Problem> = {}) => {
    const p: Problem = { ...blankProblem(settings, 1000 + ++n), id: `p${n}`, title, ...patch };
    d.problems[p.id] = p;
    return p.id;
  };
  // Ten minutes long unless said otherwise, logged on the day it happened.
  const tried = (problem: string, days: number, outcome: Attempt['outcome'] = 'Solved', patch: Partial<Attempt> = {}) => {
    const attempt: Attempt = { ...blankAttempt(problem, ago(days), settings, 600), id: `a${++n}`, at: 1000 + n, outcome, ...patch };
    logAttempt(d, attempt, ago(days));
  };
  return { d, add, tried };
}
const options = (patch: Partial<PracticeOptions>): PracticeOptions => ({ mode: 'random', count: 10, difficulty: '', tag: '', ...patch });

test('a problem counts for more the further it is and the less help it took', () => {
  const { d, add, tried } = store();
  editSettings(d).autoRevise = false;
  const alone = add('Alone'), hinted = add('Hinted'), shown = add('Shown'), stuck = add('Stuck');
  add('Untouched');
  add('Marked solved', { status: 'Solved', solved: ago(30) });
  add('Mastered', { status: 'Mastered', solved: ago(30) });
  tried(alone, 3);
  tried(hinted, 3, 'Solved', { help: 'Hint' });
  tried(shown, 3, 'Solved', { help: 'Editorial' });
  tried(stuck, 3, 'Stuck');
  const scores = Object.fromEntries(listed(d).map(row => [row.p.title, problemScore(row)]));
  assert.deepEqual(scores, { Alone: 75, Hinted: 60, Shown: 35, Stuck: 15, Untouched: 0, 'Marked solved': 50, Mastered: 100 });
});

test('topic mastery weighs harder problems more and needs three problems before it says confident', () => {
  const { d, add, tried } = store();
  editSettings(d).autoRevise = false;
  add('Easy one', { difficulty: 'Easy', topics: ['Arrays'], status: 'Mastered', solved: ago(20) });
  const medium = add('Medium one', { difficulty: 'Medium', topics: ['arrays', 'Graphs'] });
  add('Hard one', { difficulty: 'Hard', topics: ['Arrays'] });
  tried(medium, 2);
  for (const title of ['One', 'Two', 'Three']) add(title, { difficulty: 'Medium', topics: ['Trees'], status: 'Mastered', solved: ago(9) });
  add('Later', { topics: ['Tries'] });
  const groups = masteryBy(listed(d), p => p.topics, today);
  assert.deepEqual(groups.map(group => group.name), ['Arrays', 'Trees', 'Graphs', 'Tries'], 'largest first, and Arrays and arrays are one topic');
  const [arrays, trees, graphs, tries] = groups;
  // (1 × 100 + 1.5 × 75 + 2 × 0) / 4.5
  assert.deepEqual([arrays.score, arrays.level, arrays.total, arrays.solved, arrays.mastered, arrays.open, arrays.attempts, arrays.rate, arrays.thin],
    [47, 'Practising', 3, 2, 1, 1, 1, 1, false]);
  assert.deepEqual([trees.score, trees.level, trees.rate], [100, 'Strong', null]);
  assert.deepEqual([graphs.score, graphs.level, graphs.thin], [75, 'Practising', true], 'one solved problem is not yet a confident topic');
  assert.deepEqual([tries.score, tries.level], [0, 'Not started']);
});

test('goals count each problem once, whether it was solved in an attempt or marked solved by hand', () => {
  const { d, add, tried } = store();
  const a = add('A'), b = add('B'), e = add('E');
  add('C', { status: 'Solved', solved: today });
  tried(a, 0, 'Solved', { seconds: 900 });
  tried(a, 0, 'Solved', { seconds: 300 });
  tried(b, 1, 'Not solved');
  tried(b, 0, 'Stuck');
  tried(e, 2);
  tried(add('F'), 5);
  const goals = goalProgress(d, today);
  assert.deepEqual(goals.solved, { have: 2, goal: 2 });
  assert.deepEqual(goals.minutes, { have: 30, goal: 45 });
  assert.deepEqual(goals.weekly, { have: 3, goal: 10 }, 'Friday of last week is not this week');
  assert.deepEqual(goals.reviews, { done: 0, due: 2 });
  assert.equal(goals.streak, 3);
  review(d, e, 'Good', today);
  assert.deepEqual(goalProgress(d, today).reviews, { done: 1, due: 1 });
  Object.assign(editSettings(d).goals, { solved: 0, weekly: 4 });
  assert.deepEqual([goalProgress(d, today).solved.goal, goalProgress(d, today).weekly.goal], [0, 4]);
  // A streak survives until the end of the next day, then it is gone.
  assert.equal(dsaStreak(d, shift(today, 1)), 3);
  assert.equal(dsaStreak(d, shift(today, 2)), 0);
});

test('analytics add up attempts, first solves, reviews and mistakes for the chosen period', () => {
  const { d, add, tried } = store();
  const easy = add('Easy', { difficulty: 'Easy' }), medium = add('Medium', { difficulty: 'Medium' }), hard = add('Hard', { difficulty: 'Hard' });
  tried(medium, 40, 'Not solved');
  tried(medium, 10, 'Solved', { help: 'Hint', seconds: 1200 });
  tried(easy, 3, 'Solved', { limit: 900 });
  tried(hard, 0, 'Stuck', { limit: 2400 });
  review(d, medium, 'Forgot', ago(5));
  review(d, easy, 'Good', ago(2));
  d.mistakes.m1 = { ...blankMistake(ago(3), easy), id: 'm1', title: 'Recent slip', kind: 'Off-by-one' };
  d.mistakes.m2 = { ...blankMistake(ago(50), easy), id: 'm2', title: 'Old slip', kind: 'Off-by-one' };

  const month = analyse(d, today, 'month');
  assert.deepEqual([month.unit, month.from, month.buckets.length, month.buckets.at(-1)?.key], ['day', ago(29), 30, today]);
  assert.deepEqual(month.totals, { solved: 2, attempts: 3, seconds: 2400, rate: 2 / 3, unaided: 0.5, solveTime: 900, reviews: 2, retention: 0.5,
    days: 5, timed: 2, inTime: 1 });
  assert.deepEqual(month.buckets.find(bucket => bucket.key === ago(3)), { key: ago(3), Easy: 1, Medium: 0, Hard: 0, attempts: 1, seconds: 600 });
  assert.deepEqual(month.difficulty, [
    { name: 'Easy', total: 1, solved: 1, attempts: 1, rate: 1, solveTime: 600 },
    { name: 'Medium', total: 1, solved: 0, attempts: 1, rate: 1, solveTime: 1200 },
    { name: 'Hard', total: 1, solved: 0, attempts: 1, rate: 0, solveTime: 0 },
  ]);
  assert.deepEqual(month.statuses.filter(status => status.count).map(status => [status.name, status.count]), [['Stuck', 1], ['Needs Revision', 1], ['Solved', 1]]);
  assert.deepEqual(month.methods.map(entry => entry.count), [1, 1, 0, 0]);
  assert.deepEqual(month.ratings.map(entry => entry.count), [1, 0, 1, 0]);
  assert.deepEqual(month.mistakes, [{ name: 'Off-by-one', count: 1 }]);

  const quarter = analyse(d, today, 'quarter');
  assert.deepEqual([quarter.unit, quarter.buckets.length, quarter.buckets[0].key, quarter.buckets.at(-1)?.key], ['week', 12, '2025-12-22', '2026-03-09']);
  assert.equal(quarter.totals.attempts, 4, 'the attempt from 40 days ago is inside twelve weeks');
  const year = analyse(d, today, 'year');
  assert.deepEqual([year.unit, year.buckets.length, year.buckets[0].key, year.buckets.at(-1)?.key], ['month', 12, '2025-04', '2026-03']);
  const all = analyse(d, today, 'all');
  assert.deepEqual(all.buckets.map(bucket => bucket.key), ['2026-01', '2026-02', '2026-03'], 'all time starts with the first month that has activity');
  assert.deepEqual(all.mistakes, [{ name: 'Off-by-one', count: 2 }]);
  assert.equal(analyse(emptyDsa(), today, 'all').buckets.length, 1, 'an empty tracker still has the current month');
});

test('practice sessions pick problems by mode, leave mastered ones out and put unsolved ones first', () => {
  const { d, add, tried } = store();
  editSettings(d).autoRevise = false;
  const a = add('A', { difficulty: 'Easy', topics: ['Arrays'], patterns: ['Two pointers'], status: 'Mastered', solved: ago(30) });
  const b = add('B', { difficulty: 'Medium', topics: ['Arrays'], patterns: ['Sliding window'] });
  const c = add('C', { difficulty: 'Medium', topics: ['Graphs'] });
  const e = add('D', { difficulty: 'Hard', topics: ['Graphs'], patterns: ['two pointers'] });
  const f = add('E', { difficulty: 'Easy', topics: ['Strings'] });
  const g = add('F', { difficulty: 'Easy', topics: ['Strings'] });
  tried(b, 5, 'Stuck');
  tried(c, 9, 'Not solved');
  tried(e, 4, 'Solved', { help: 'Hint' });
  tried(g, 3);
  const pick = (patch: Partial<PracticeOptions>, random = () => 0) => practiceQueue(d, options(patch), random);
  assert.deepEqual(pick({ mode: 'backlog' }), [c, b], 'unfinished problems, the one left longest first');
  assert.deepEqual(pick({ mode: 'unaided' }), [e], 'solved, but never without help');
  assert.deepEqual(pick({ mode: 'tag', tag: 'TWO POINTERS' }), [e], 'a pattern name in any case; the mastered problem stays out');
  assert.deepEqual(pick({ mode: 'tag', tag: 'strings' }), [f, g], 'a topic works too, unsolved first');
  assert.deepEqual(pick({ mode: 'tag', tag: 'Tries' }), []);
  assert.deepEqual(pick({ difficulty: 'Easy' }), [f, g]);
  assert.deepEqual(pick({ difficulty: 'Easy', count: 1 }), [f]);
  assert.deepEqual(pick({ count: 0 }).length, 1, 'never fewer than one');
  // Weakest topic first: Arrays 15, Strings 38, Graphs 41.
  assert.deepEqual(pick({ mode: 'weak' }), [b, f, g, c, e]);
  assert.deepEqual(pick({}), [c, f, b, g, e], 'a random mix follows the dice it is given');
  assert.ok(!pick({}).includes(a) && new Set(practiceQueue(d, options({}))).size === 5, 'every problem once');
});

test('suggestions come from the records, most urgent first, and each says why', () => {
  assert.deepEqual(recommend(emptyDsa(), today).map(advice => advice.key), ['add']);
  const { d, add, tried } = store();
  const reviewed = add('Review me', { topics: ['Arrays'] });
  const stuck = add('Stuck one', { topics: ['Graphs'] });
  const helped = add('Helped one', { topics: ['Strings'] });
  const shaky = add('Shaky one', { topics: ['Heap'] });
  add('Loose one', { status: 'Solved', solved: ago(10) });
  add('New hard', { difficulty: 'Hard' });
  const fresh = add('New easy', { difficulty: 'Easy' });
  tried(reviewed, 3);
  tried(stuck, 4, 'Not solved');
  tried(stuck, 3, 'Not solved');
  tried(stuck, 2, 'Stuck');
  tried(helped, 5, 'Solved', { help: 'Editorial' });
  tried(shaky, 6, 'Solved', { confidence: 2 });
  d.problems[shaky].revision.due = shift(today, 3);
  d.mistakes.m1 = { ...blankMistake(ago(2), stuck), id: 'm1', title: 'Forgot the visited set', count: 3 };

  const advice = recommend(d, today);
  assert.deepEqual(advice.map(entry => entry.key),
    ['review', `stuck-${stuck}`, 'weak-Graphs', `unaided-${helped}`, 'mistake-m1', `shaky-${shaky}`, 'schedule', `start-${fresh}`]);
  const by = Object.fromEntries(advice.map(entry => [entry.key.split('-')[0], entry]));
  assert.equal(by.review.title, 'Review 2 problems');
  assert.match(by.review.reason, /waiting 4 days/);
  assert.match(by.stuck.reason, /got stuck on it 2 days ago/);
  assert.deepEqual(by.weak.action, { kind: 'practice', options: { mode: 'tag', tag: 'Graphs', count: 3, difficulty: '' } });
  assert.match(by.weak.reason, /0% of your attempts in Graphs/);
  assert.match(by.unaided.reason, /after seeing the solution/);
  assert.match(by.mistake.reason, /happened 3 times/);
  assert.deepEqual(by.schedule.action, { kind: 'schedule', ids: ['p5'] });
  assert.match(by.start.reason, /1 more waiting/);

  // Plenty of Easy problems solved and no Medium tried: time to step up.
  const next = store();
  for (let i = 0; i < 5; i++) next.add(`Easy ${i}`, { difficulty: 'Easy', status: 'Solved', solved: ago(1) });
  next.add('A medium one', { difficulty: 'Medium' });
  const step = recommend(next.d, today).find(entry => entry.key === 'step-up');
  assert.deepEqual(step?.action, { kind: 'practice', options: { mode: 'random', tag: '', count: 2, difficulty: 'Medium' } });
  assert.match(step?.reason ?? '', /solved 5 Easy problems and tried no Medium/);
});

test('recent activity lists attempts and reviews together, newest first', () => {
  const { d, add, tried } = store();
  const a = add('First'), b = add('Second');
  tried(a, 4);
  tried(b, 1, 'Stuck');
  review(d, a, 'Good', ago(2));
  assert.deepEqual(recentActivity(d).map(event => [event.title, event.kind, event.result, event.date]),
    [['Second', 'attempt', 'Stuck', ago(1)], ['First', 'review', 'Good', ago(2)], ['First', 'attempt', 'Solved', ago(4)]]);
  assert.equal(recentActivity(d, 2).length, 2);
});

test('a timed attempt with nothing on the clock is not judged, and unscheduled solved problems are suggested only while automatic revision is on', () => {
  const { d, add, tried } = store();
  tried(add('Timed'), 0, 'Solved', { limit: 900, seconds: 0 });
  const totals = analyse(d, today, 'month').totals;
  assert.deepEqual([totals.attempts, totals.timed, totals.inTime], [1, 0, 0]);
  // From before tracking: solved, with no date and no review scheduled.
  const old = add('Old one', { status: 'Solved' });
  assert.deepEqual(recommend(d, today).find(entry => entry.key === 'schedule')?.action, { kind: 'schedule', ids: [old] });
  editSettings(d).autoRevise = false;
  assert.equal(recommend(d, today).some(entry => entry.key === 'schedule'), false);
});
