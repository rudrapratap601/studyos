import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { produce } from 'immer';
import { recordsSql } from '../lib/dsa-sql';
import {
  activeDsaDays, attemptsOf, blankAttempt, blankMistake, blankNote, blankProblem, check, diff, dueProblems, editSettings, emptyDsa, emptyFilter,
  exportDsa, folderPath, folderTree, fromLegacy, fromRows, importLegacy, logAttempt, mastery, matches, method, nextReview, parseDsa,
  readProblemUrl, removeAttempt, removeFolder, removeNote, removeProblem, review, settingsOf, setStatus, sortRows, startRevision, statsFor, syncPlanner,
  tally, toRows, type Attempt, type Dsa, type Problem,
} from '../lib/dsa';
import { activeDays, blank, breakdown, schema, shift, streak, type Task } from '../lib/study';
import { sample } from '../lib/sample';

const today = '2026-03-10';
const settings = settingsOf(emptyDsa());
const problem = (patch: Partial<Problem> = {}): Problem => ({ ...blankProblem(settings, 1000), id: 'p1', title: 'Two Sum', ...patch });
const attempt = (patch: Partial<Attempt> = {}): Attempt => ({ ...blankAttempt('p1', today, settings), ...patch });
const store = (...problems: Problem[]): Dsa => ({ ...emptyDsa(), problems: Object.fromEntries(problems.map(p => [p.id, p])) });
const legacy = (patch: Partial<ReturnType<typeof blank>['problems'][number]> = {}) => ({
  id: 'old-1', title: 'Binary Search', url: 'https://leetcode.com/problems/binary-search/', platform: 'LeetCode', topics: 'Search, Arrays',
  difficulty: 'Easy' as const, status: 'Revisit' as const, approach: 'Halve the interval.', solution: 'int mid = lo + (hi - lo) / 2;',
  time: 'O(log n)', space: 'O(1)', lesson: 'lesson-1-2', review: '2026-03-12', solved: '2026-02-01', ...patch,
});

test('old problems move over with their solution, review date and lecture link, and no invented history', () => {
  const p = fromLegacy(legacy(), 5000);
  assert.equal(p.id, 'old-1');
  assert.equal(p.status, 'Needs Revision');
  assert.deepEqual(p.topics, ['Search', 'Arrays']);
  assert.equal(p.lesson, 'lesson-1-2');
  assert.equal(p.solved, '2026-02-01');
  assert.equal(p.legacy, true);
  assert.equal(p.confidence, 0, 'confidence is unknown, not guessed');
  assert.deepEqual(p.revision, { on: true, stage: 0, due: '2026-03-12', history: [] });
  assert.equal(p.solutions.length, 1);
  assert.deepEqual([p.solutions[0].approach, p.solutions[0].code, p.solutions[0].time, p.solutions[0].space],
    ['Halve the interval.', 'int mid = lo + (hi - lo) / 2;', 'O(log n)', 'O(1)']);
  assert.equal(p.solutions[0].kind, 'Solution', 'an old solution is not labelled optimal or brute force');
  const statuses = (['Unattempted', 'Attempted', 'Solved', 'Revisit'] as const).map(status => fromLegacy(legacy({ status }), 0).status);
  assert.deepEqual(statuses, ['Unattempted', 'Attempting', 'Solved', 'Needs Revision']);
  const bare = fromLegacy(legacy({ approach: '', solution: '', time: '', space: '', review: '', solved: '' }), 0);
  assert.equal(bare.solutions.length, 0);
  assert.equal(bare.revision.on, false, 'no review date means no revision is scheduled');
  assert.equal(statsFor(p, []).attempts, 0);
  assert.equal(statsFor(p, []).method, 'Unknown', 'a solve from before tracking is unknown, not unsolved');
});

test('moving old problems over never overwrites or duplicates what is already there', () => {
  const d = emptyDsa();
  assert.deepEqual(importLegacy(d, [legacy(), legacy({ id: 'old-2', title: 'Two Sum' })], 9000), { added: 2, failed: 0 });
  assert.ok(d.problems['old-1'].created > d.problems['old-2'].created, 'the old list order is kept');
  d.problems['old-1'].title = 'Edited later';
  const damaged = { ...legacy({ id: 'old-4' }), title: '' };
  assert.deepEqual(importLegacy(d, [legacy(), legacy({ id: 'old-3', title: 'Three Sum' }), damaged], 9999), { added: 1, failed: 1 });
  assert.equal(d.problems['old-1'].title, 'Edited later');
  assert.equal(Object.keys(d.problems).length, 3);
  assert.equal(Object.keys(d.attempts).length, 0);
  for (const p of sample().problems) assert.doesNotThrow(() => fromLegacy(p, 0));
});

test('the solve method comes from the attempt and stays separate from the status', () => {
  assert.equal(method({ outcome: 'Solved', help: 'None' }), 'Independent');
  assert.equal(method({ outcome: 'Solved', help: 'Hint' }), 'With hints');
  assert.equal(method({ outcome: 'Solved', help: 'Discussion' }), 'With hints');
  for (const help of ['Editorial', 'Video', 'Solution'] as const) assert.equal(method({ outcome: 'Solved', help }), 'After solution');
  assert.equal(method({ outcome: 'Stuck', help: 'None' }), 'Unsolved');

  const d = store(problem());
  logAttempt(d, attempt({ id: 'a1', outcome: 'Stuck' }), today);
  assert.equal(d.problems.p1.status, 'Stuck');
  assert.equal(d.problems.p1.solved, '');
  logAttempt(d, attempt({ id: 'a2', outcome: 'Partially solved', at: Date.now() + 1 }), today);
  assert.equal(d.problems.p1.status, 'Attempting');
  assert.equal(d.problems.p1.revision.on, false, 'an unsolved problem is not put up for revision');
  logAttempt(d, attempt({ id: 'a3', outcome: 'Solved', help: 'Solution', confidence: 2, at: Date.now() + 2 }), today);
  assert.equal(d.problems.p1.status, 'Needs Revision', 'solving after seeing the solution still needs revision');
  assert.equal(d.problems.p1.solved, today);
  assert.equal(d.problems.p1.confidence, 2);
  assert.deepEqual([d.problems.p1.revision.on, d.problems.p1.revision.due], [true, shift(today, 1)], 'the first review is set for tomorrow');
  logAttempt(d, attempt({ id: 'a4', outcome: 'Solved', help: 'None', date: shift(today, 1), at: Date.now() + 3 }), shift(today, 1));
  assert.equal(d.problems.p1.status, 'Solved');
  assert.equal(d.problems.p1.solved, today, 'the first solve date does not move');
  assert.equal(statsFor(d.problems.p1, attemptsOf(d, 'p1')).method, 'Independent', 'the best method so far is shown');
  logAttempt(d, attempt({ id: 'a5', outcome: 'Not solved', date: shift(today, 2), at: Date.now() + 4 }), shift(today, 2));
  assert.equal(d.problems.p1.status, 'Needs Revision', 'failing a problem you had solved sends it back to revision');
  assert.equal(Object.keys(d.attempts).length, 5, 'every attempt is kept');
});

test('a status picked by hand keeps the solved date and revision in step, without inventing an attempt', () => {
  const d = store(problem(), problem({ id: 'p2', title: 'Other' }));
  setStatus(d, 'p1', 'Solved', today);
  assert.deepEqual([d.problems.p1.status, d.problems.p1.solved, d.problems.p1.revision.on, d.problems.p1.revision.due], ['Solved', today, true, shift(today, 1)]);
  assert.equal(Object.keys(d.attempts).length, 0);
  assert.equal(statsFor(d.problems.p1, []).method, 'Unknown', 'how it was solved is unknown');
  setStatus(d, 'p1', 'Attempting', today);
  assert.equal(d.problems.p1.solved, '', 'no longer counted as solved');
  assert.equal(d.problems.p1.revision.on, true, 'revision is only ever removed by you');
  editSettings(d).autoRevise = false;
  setStatus(d, 'p2', 'Needs Revision', today);
  assert.deepEqual([d.problems.p2.status, d.problems.p2.revision.on, d.problems.p2.solved], ['Needs Revision', false, '']);
  setStatus(d, 'p2', 'Mastered', '2026-03-12');
  assert.equal(d.problems.p2.solved, '2026-03-12');
});

test('a chosen status wins, and editing an older attempt leaves the current status alone', () => {
  const d = store(problem());
  logAttempt(d, attempt({ id: 'a1', outcome: 'Solved', date: '2026-03-01', at: 1 }), today);
  logAttempt(d, attempt({ id: 'a2', outcome: 'Solved', date: '2026-03-05', at: 2 }), today, 'Needs Revision');
  assert.equal(d.problems.p1.status, 'Needs Revision');
  logAttempt(d, attempt({ id: 'a1', outcome: 'Not solved', date: '2026-03-01', at: 1, confidence: 1 }), today);
  assert.equal(d.problems.p1.status, 'Needs Revision');
  assert.equal(d.problems.p1.confidence, 0, 'only the latest attempt sets the confidence');
  assert.equal(d.problems.p1.solved, '2026-03-05', 'the first solve date follows the attempts');
  assert.equal(Object.keys(d.attempts).length, 2, 'editing replaces the same attempt instead of adding one');
});

test('per-problem numbers come from the attempt history', () => {
  const p = problem();
  const list = [
    attempt({ id: 'a1', date: '2026-03-01', seconds: 1800, outcome: 'Not solved' }),
    attempt({ id: 'a2', date: '2026-03-03', seconds: 1200, outcome: 'Solved', help: 'Hint' }),
    attempt({ id: 'a3', date: '2026-03-08', seconds: 600, outcome: 'Solved' }),
    attempt({ id: 'a4', date: '2026-03-09', seconds: 0, outcome: 'Solved' }),
  ];
  assert.deepEqual(statsFor(p, list), { attempts: 4, seconds: 3600, solves: 3, fastest: 600, average: 1200, last: '2026-03-09', method: 'Independent' });
  assert.deepEqual(statsFor(p, []), { attempts: 0, seconds: 0, solves: 0, fastest: 0, average: 0, last: '', method: '' });
  assert.equal(statsFor(p, [list[0]]).method, 'Unsolved');
});

test('deleting an attempt keeps the rest and moves the first-solved date', () => {
  const d = store(problem());
  logAttempt(d, attempt({ id: 'a1', date: '2026-03-01', at: 1 }), today);
  logAttempt(d, attempt({ id: 'a2', date: '2026-03-04', at: 2 }), today);
  d.mistakes.m1 = { ...blankMistake(today, 'p1', 'a1'), id: 'm1', title: 'Off by one' };
  removeAttempt(d, 'a1', today);
  assert.deepEqual(Object.keys(d.attempts), ['a2']);
  assert.equal(d.problems.p1.solved, '2026-03-04');
  assert.equal(d.mistakes.m1.attempt, '', 'the mistake is kept, unlinked from the attempt');
  assert.equal(d.mistakes.m1.problem, 'p1');
  removeAttempt(d, 'a2', today);
  assert.equal(d.problems.p1.status, 'Solved', 'the status is yours to change');
  assert.equal(d.problems.p1.solved, '2026-03-04');
});

test('reviews follow the 1, 3, 7, 14, 30, 60 day ladder from the day they are done', () => {
  const intervals = settings.intervals;
  assert.deepEqual(intervals, [1, 3, 7, 14, 30, 60]);
  const at = (stage: number) => ({ on: true, stage, due: today, history: [] });
  assert.deepEqual(nextReview(at(0), 'Good', today, intervals), { stage: 1, days: 3, due: shift(today, 3) });
  assert.deepEqual(nextReview(at(0), 'Easy', today, intervals), { stage: 2, days: 7, due: shift(today, 7) });
  assert.deepEqual(nextReview(at(3), 'Forgot', today, intervals), { stage: 0, days: 1, due: shift(today, 1) });
  assert.deepEqual(nextReview(at(3), 'Hard', today, intervals), { stage: 3, days: 7, due: shift(today, 7) });
  assert.deepEqual(nextReview(at(0), 'Hard', today, intervals), { stage: 0, days: 1, due: shift(today, 1) });
  assert.deepEqual(nextReview(at(4), 'Easy', today, intervals), { stage: 5, days: 60, due: shift(today, 60) });
  assert.deepEqual(nextReview(at(5), 'Good', today, intervals), { stage: 5, days: 60, due: shift(today, 60) }, 'the last step repeats');
  assert.deepEqual(nextReview(at(9), 'Good', today, intervals), { stage: 5, days: 60, due: shift(today, 60) }, 'a stage beyond a shortened ladder is clamped');

  const d = store(problem({ status: 'Solved' }));
  startRevision(d.problems.p1, '2026-03-01', intervals);
  assert.equal(d.problems.p1.revision.due, '2026-03-02');
  assert.deepEqual(dueProblems(d, today).map(p => p.id), ['p1']);
  review(d, 'p1', 'Good', today);
  const r = d.problems.p1.revision;
  assert.deepEqual([r.stage, r.due], [1, shift(today, 3)], 'a late review is rescheduled from today, not from the missed date');
  assert.deepEqual(r.history, [{ date: today, rating: 'Good', stage: 0, due: '2026-03-02', next: shift(today, 3) }]);
  assert.equal(dueProblems(d, today).length, 0);
  review(d, 'p1', 'Forgot', shift(today, 3));
  assert.deepEqual([r.stage, r.due, d.problems.p1.status, d.problems.p1.confidence], [0, shift(today, 4), 'Needs Revision', 1]);
  assert.equal(r.history.length, 2);
});

test('mastery needs three unaided solves on separate days, two good reviews in a row and confidence of four', () => {
  const d = store(problem());
  logAttempt(d, attempt({ id: 'a1', date: '2026-03-01', at: 1, confidence: 3 }), '2026-03-01');
  logAttempt(d, attempt({ id: 'a2', date: '2026-03-01', at: 2, confidence: 3 }), '2026-03-01');
  logAttempt(d, attempt({ id: 'a3', date: '2026-03-02', at: 3, confidence: 3, help: 'Hint' }), '2026-03-02');
  logAttempt(d, attempt({ id: 'a4', date: '2026-03-03', at: 4, confidence: 3 }), '2026-03-03');
  assert.equal(mastery(d.problems.p1, attemptsOf(d, 'p1')).independent, 2, 'two solves on one day count once; a hinted solve does not count');
  logAttempt(d, attempt({ id: 'a5', date: '2026-03-05', at: 5, confidence: 5 }), '2026-03-05');
  assert.deepEqual(mastery(d.problems.p1, attemptsOf(d, 'p1')), { independent: 3, reviews: 0, confidence: 5, met: false });
  assert.equal(d.problems.p1.status, 'Solved');
  review(d, 'p1', 'Good', '2026-03-06');
  assert.equal(d.problems.p1.status, 'Solved');
  review(d, 'p1', 'Easy', '2026-03-09');
  assert.equal(d.problems.p1.status, 'Mastered');
  review(d, 'p1', 'Hard', '2026-03-20');
  assert.equal(d.problems.p1.status, 'Solved', 'a hard review takes mastery away');
  review(d, 'p1', 'Good', '2026-03-24');
  assert.equal(d.problems.p1.status, 'Mastered');
  review(d, 'p1', 'Forgot', '2026-04-20');
  assert.equal(d.problems.p1.status, 'Needs Revision');
  review(d, 'p1', 'Good', '2026-04-21');
  assert.equal(d.problems.p1.status, 'Solved', 'after a lapse the two good reviews start again');
  assert.equal(mastery(d.problems.p1, attemptsOf(d, 'p1')).reviews, 1);
  review(d, 'p1', 'Good', '2026-04-24');
  assert.equal(d.problems.p1.status, 'Mastered');
  logAttempt(d, attempt({ id: 'a6', date: '2026-05-01', at: 6, outcome: 'Not solved' }), '2026-05-01');
  assert.equal(d.problems.p1.status, 'Needs Revision', 'mastery can be lost');
});

const manual: Task = { id: 'manual', title: 'Read', type: 'Study', date: today, time: '09:00', minutes: 30, done: false, missed: false, lesson: '', start: 0, end: 0, generated: false };
const queued = (id: string, due: string, patch: Partial<Problem> = {}) =>
  problem({ id, title: id, status: 'Solved', revision: { on: true, stage: 0, due, history: [] }, ...patch });
test('revision shows in the planner as one block per day and never duplicates', () => {
  const problems = [queued('a', '2026-03-08'), queued('b', today), queued('c', '2026-03-12'), queued('d', '2026-03-12'), queued('e', '2026-08-01'),
    problem({ id: 'f' })];
  const first = syncPlanner([manual], problems, today, settings)!;
  assert.deepEqual(first.map(t => [t.id, t.date, t.title, t.minutes, t.done]), [
    ['manual', today, 'Read', 30, false],
    [`dsa-rev-${today}`, today, 'DSA revision · 2 problems', 20, false],
    ['dsa-rev-2026-03-12', '2026-03-12', 'DSA revision · 2 problems', 20, false],
  ], 'overdue reviews join today; far-off ones wait');
  assert.equal(syncPlanner(first, problems, today, settings), null, 'running it again changes nothing');

  const timed = first.map(t => t.id === `dsa-rev-${today}` ? { ...t, time: '18:00', done: true } : t);
  assert.equal(syncPlanner(timed, problems, today, settings), null, 'a time you set and a tick you made are kept');
  const more = syncPlanner(timed, [...problems, queued('g', today)], today, settings)!;
  const block = more.find(t => t.id === `dsa-rev-${today}`)!;
  assert.deepEqual([block.title, block.time, block.done, block.minutes], ['DSA revision · 3 problems', '18:00', false, 30], 'new reviews reopen the block');

  const reviewed = problems.map(p => p.revision.due <= today && p.revision.on ?
    { ...p, revision: { on: true, stage: 1, due: shift(today, 3), history: [{ date: today, rating: 'Good' as const, stage: 0, due: p.revision.due, next: shift(today, 3) }] } } : p);
  const after = syncPlanner(first, reviewed, today, settings)!;
  const done = after.find(t => t.id === `dsa-rev-${today}`)!;
  assert.deepEqual([done.title, done.done], ['DSA revision · 2 reviewed', true]);
  assert.ok(after.some(t => t.id === `dsa-rev-${shift(today, 3)}`), 'the next round is planned');
  assert.equal(new Set(after.map(t => t.id)).size, after.length);
  assert.equal(syncPlanner(after, reviewed, today, settings), null);

  const tomorrow = shift(today, 1);
  const rolled = syncPlanner(first, problems, tomorrow, settings)!;
  assert.ok(!rolled.some(t => t.id === `dsa-rev-${today}`), 'a missed block is replaced by today’s');
  assert.equal(rolled.find(t => t.id === `dsa-rev-${tomorrow}`)!.title, 'DSA revision · 2 problems');
  const kept = syncPlanner(after, reviewed, tomorrow, settings) ?? after;
  assert.ok(kept.some(t => t.id === `dsa-rev-${today}` && t.done), 'a completed block stays as history');

  const skipped = first.map(t => t.id === `dsa-rev-${today}` ? { ...t, missed: true } : t);
  assert.equal(syncPlanner(skipped, problems, today, settings), null, 'a block marked not completed keeps its mark');
  const reopened = syncPlanner(skipped, [...problems, queued('g', today)], today, settings)!.find(t => t.id === `dsa-rev-${today}`)!;
  assert.deepEqual([reopened.title, reopened.missed, reopened.done], ['DSA revision · 3 problems', false, false], 'new reviews reopen it');
  const caughtUp = syncPlanner(skipped, reviewed, today, settings)!.find(t => t.id === `dsa-rev-${today}`)!;
  assert.deepEqual([caughtUp.title, caughtUp.done, caughtUp.missed], ['DSA revision · 2 reviewed', true, false], 'doing the reviews after all ticks it');
  const dayAfter = syncPlanner(skipped, problems, tomorrow, settings)!;
  assert.ok(dayAfter.some(t => t.id === `dsa-rev-${today}` && t.missed), 'the next day it stays as history');
  assert.ok(dayAfter.some(t => t.id === `dsa-rev-${tomorrow}` && !t.missed && !t.done), 'and the reviews themselves move to a new block');

  const off = syncPlanner(first, problems, today, { ...settings, planner: false })!;
  assert.deepEqual(off.map(t => t.id), ['manual'], 'turning the planner link off removes the open blocks only');
  assert.equal(syncPlanner([manual], [problem()], today, settings), null);
  assert.equal(schema.shape.tasks.safeParse(first).success, true, 'the blocks are valid planner tasks');
});

test('only changed records are written, and unreadable rows are never overwritten', () => {
  const saved = store(problem(), problem({ id: 'p2', title: 'Three Sum' }));
  saved.attempts.a1 = attempt({ id: 'a1' });
  const next = produce(saved, d => {
    d.problems.p1.favorite = true;
    delete d.attempts.a1;
    d.notes.n1 = { ...blankNote(), id: 'n1', title: 'Heaps' };
  });
  const changes = diff(saved, next);
  assert.deepEqual(changes.upserts.map(r => `${r.kind}/${r.id}`).sort(), ['note/n1', 'problem/p1']);
  assert.deepEqual(changes.deletes, [{ kind: 'attempt', id: 'a1' }]);
  assert.deepEqual(diff(next, next), { upserts: [], deletes: [] });
  assert.equal(next.problems.p2, saved.problems.p2, 'untouched records keep their identity');

  const rows = [...toRows(next), { kind: 'flashcard', id: 'future', data: { id: 'future' } }, { kind: 'problem', id: 'broken', data: { id: 'broken' } },
    { kind: 'problem', id: 'mismatch', data: { ...problem(), id: 'other' } }];
  const loaded = fromRows(JSON.parse(JSON.stringify(rows)));
  assert.equal(loaded.skipped, 2, 'a broken row and a row whose id does not match are skipped; an unknown kind is ignored');
  assert.deepEqual(loaded.dsa, JSON.parse(JSON.stringify(next)));
  assert.deepEqual(diff(loaded.dsa, loaded.dsa).deletes, [], 'skipped rows are not scheduled for deletion');
});

test('changes are validated record by record before they are accepted', () => {
  const before = store(problem());
  const typing = produce(before, d => { d.problems.p1.title = 'Two Sum '; });
  assert.equal(check(before, typing).dsa, typing, 'a valid edit is kept exactly as typed, so a space at the end of a title in progress survives');
  assert.equal(fromRows(JSON.parse(JSON.stringify(toRows(typing)))).dsa.problems.p1.title, 'Two Sum', 'and is tidied when it is next loaded');
  const blankTitle = check(before, produce(before, d => { d.problems.p1.title = '   '; }));
  assert.match(blankTitle.error!, /title/);
  const badLink = check(before, produce(before, d => { d.problems.p1.url = 'javascript:alert(1)'; }));
  assert.match(badLink.error!, /url/);
  const huge = check(before, produce(before, d => {
    d.problems.p1.solutions = Array.from({ length: 5 }, (_, i) => ({ id: `s${i}`, title: '', kind: 'Solution' as const, language: '', code: 'x'.repeat(200000), approach: '', time: '', space: '' }));
  }));
  assert.match(huge.error!, /too large/);
  const untouchedBad = { ...before, attempts: { broken: { id: 'broken' } as unknown as Attempt } };
  assert.equal(check(untouchedBad, produce(untouchedBad, d => { d.problems.p1.favorite = true; })).error, undefined, 'records that did not change are not re-checked');
  const old = fromRows([{ kind: 'problem', id: 'p9', data: { id: 'p9', title: 'Old', difficulty: 'Easy', status: 'Solved', created: 1, updated: 1 } }]);
  assert.equal(old.skipped, 0, 'records saved before a field existed still load');
  assert.deepEqual([old.dsa.problems.p9.topics, old.dsa.problems.p9.revision.on, old.dsa.problems.p9.solutions], [[], false, []]);
});

test('a backup carries every DSA record and restores it exactly', () => {
  const d = store(problem({ topics: ['Arrays'], solutions: [{ id: 's1', title: 'Hash map', kind: 'Optimal', language: 'C++', code: 'int x;', approach: 'Look up', time: 'O(n)', space: 'O(n)' }] }));
  logAttempt(d, attempt({ id: 'a1' }), today);
  d.notes.n1 = { ...blankNote('f1', '# Heaps'), id: 'n1', title: 'Heaps', problems: ['p1'] };
  d.folders.f1 = { id: 'f1', name: 'Trees', parent: '', created: 1 };
  d.mistakes.m1 = { ...blankMistake(today, 'p1'), id: 'm1', title: 'Forgot the empty case' };
  editSettings(d).reviewMinutes = 15;
  const file = JSON.parse(JSON.stringify({ ...blank('Tester'), dsa: exportDsa(d) }));
  assert.deepEqual(parseDsa(file.dsa), JSON.parse(JSON.stringify(d)));
  assert.equal(schema.safeParse(file).success, true, 'the workspace part of the file still validates');
  assert.throws(() => parseDsa({ ...file.dsa, problems: [{ id: 'bad' }] }), 'a damaged backup is refused as a whole');
  assert.deepEqual(parseDsa({ format: 1 }), emptyDsa());
});

test('deleting a problem takes its attempts and keeps mistakes and notes, unlinked', () => {
  const d = store(problem(), problem({ id: 'p2', title: 'Other' }));
  logAttempt(d, attempt({ id: 'a1' }), today);
  logAttempt(d, attempt({ id: 'a2', problem: 'p2' }), today);
  d.mistakes.m1 = { ...blankMistake(today, 'p1', 'a1'), id: 'm1', title: 'Off by one' };
  d.notes.n1 = { ...blankNote(), id: 'n1', problems: ['p1', 'p2'], links: ['n2'] };
  d.notes.n2 = { ...blankNote('f2'), id: 'n2' };
  d.folders.f1 = { id: 'f1', name: 'Graphs', parent: '', created: 1 };
  d.folders.f2 = { id: 'f2', name: 'Shortest paths', parent: 'f1', created: 2 };
  d.folders.f3 = { id: 'f3', name: 'Dijkstra', parent: 'f2', created: 3 };
  removeProblem(d, 'p1');
  assert.deepEqual(Object.keys(d.problems), ['p2']);
  assert.deepEqual(Object.keys(d.attempts), ['a2']);
  assert.deepEqual([d.mistakes.m1.problem, d.mistakes.m1.attempt, d.mistakes.m1.title], ['', '', 'Off by one']);
  assert.deepEqual(d.notes.n1.problems, ['p2']);
  assert.equal(folderPath(d.folders, 'f3'), 'Graphs / Shortest paths / Dijkstra');
  assert.deepEqual([...folderTree(d.folders, 'f1')].sort(), ['f1', 'f2', 'f3']);
  removeFolder(d, 'f2');
  assert.equal(d.notes.n2.folder, 'f1', 'notes move up to the parent folder');
  assert.equal(d.folders.f3.parent, 'f1');
  removeNote(d, 'n2');
  assert.deepEqual(d.notes.n1.links, []);
});

test('problems can be filtered and sorted on what you track', () => {
  const rows = [
    problem({ id: 'a', title: 'Alpha', difficulty: 'Hard', status: 'Solved', topics: ['Graphs'], favorite: true, updated: 3, platform: 'LeetCode',
      solutions: [{ id: 's', title: '', kind: 'Optimal', language: 'C++', code: 'x', approach: '', time: '', space: '' }] }),
    problem({ id: 'b', title: 'Beta', difficulty: 'Easy', status: 'Unattempted', topics: ['Arrays', 'Hashing'], updated: 2, tags: ['amazon'] }),
    problem({ id: 'c', title: 'Gamma', difficulty: 'Medium', status: 'Needs Revision', patterns: ['Sliding window'], updated: 1, sheet: 'Blind 75',
      revision: { on: true, stage: 1, due: '2026-03-09', history: [] }, confidence: 2 }),
  ];
  const attempts = new Map([['a', [attempt({ problem: 'a', date: '2026-03-02', seconds: 900 })]], ['c', [attempt({ problem: 'c', date: '2026-03-07', seconds: 300, help: 'Video' }), attempt({ problem: 'c', date: '2026-03-01', seconds: 300, outcome: 'Stuck' })]]]);
  const listed = rows.map(p => ({ p, s: statsFor(p, attempts.get(p.id) ?? []) }));
  const find = (patch: Partial<ReturnType<typeof emptyFilter>>) => listed.filter(row => matches(row.p, { ...emptyFilter(), ...patch }, today, row.s)).map(row => row.p.id);
  assert.deepEqual(find({}), ['a', 'b', 'c']);
  assert.deepEqual(find({ q: 'hash' }), ['b']);
  assert.deepEqual(find({ q: 'blind' }), ['c']);
  assert.deepEqual(find({ status: ['Solved', 'Needs Revision'] }), ['a', 'c']);
  assert.deepEqual(find({ difficulty: ['Easy', 'Hard'], favorite: true }), ['a']);
  assert.deepEqual(find({ topics: ['graphs', 'ARRAYS'] }), ['a', 'b'], 'any of the chosen topics, ignoring case');
  assert.deepEqual(find({ patterns: ['Sliding window'] }), ['c']);
  assert.deepEqual(find({ due: true }), ['c']);
  assert.deepEqual(find({ code: 'yes' }), ['a']);
  assert.deepEqual(find({ code: 'no' }), ['b', 'c']);
  assert.deepEqual(find({ method: 'After solution' }), ['c']);
  assert.deepEqual(find({ platform: 'leetcode', tags: ['amazon'] }), ['b'], 'filters combine');
  assert.deepEqual(find({ platform: 'Codeforces' }), []);
  const ids = (by: Parameters<typeof sortRows>[1]['by'], desc: boolean) => sortRows(listed, { by, desc }).map(row => row.p.id).join('');
  assert.equal(ids('updated', true), 'abc');
  assert.equal(ids('title', false), 'abc');
  assert.equal(ids('difficulty', false), 'bca');
  assert.equal(ids('status', true), 'acb');
  assert.equal(ids('attempts', true), 'cab');
  assert.equal(ids('time', true), 'acb');
  assert.equal(ids('last', true), 'cab', 'problems never attempted go last');
  assert.equal(ids('last', false), 'acb', 'in either direction');
  assert.equal(ids('review', false), 'cab');
  assert.equal(ids('confidence', false), 'cab');
  assert.deepEqual(tally(rows, p => p.topics).map(t => t.name), ['Arrays', 'Graphs', 'Hashing']);
});

test('a pasted link names the platform and, where it can, the problem', () => {
  assert.deepEqual(readProblemUrl('https://leetcode.com/problems/longest-substring-without-repeating-characters/description/'),
    { platform: 'LeetCode', title: 'Longest Substring Without Repeating Characters' });
  assert.deepEqual(readProblemUrl('https://www.geeksforgeeks.org/problems/two-sum/1'), { platform: 'GeeksforGeeks', title: 'Two Sum' });
  assert.deepEqual(readProblemUrl('https://codeforces.com/problemset/problem/1234/A'), { platform: 'Codeforces', title: '' });
  assert.deepEqual(readProblemUrl('https://www.hackerrank.com/challenges/solve-me-first/problem'), { platform: 'HackerRank', title: 'Solve Me First' });
  assert.deepEqual(readProblemUrl('https://example.com/notes'), { platform: '', title: '' });
  assert.deepEqual(readProblemUrl('not a link'), { platform: '', title: '' });
});

test('DSA activity feeds the streak and practice time has its own share of the week', () => {
  const d = store(problem({ solved: '2026-03-07', revision: { on: true, stage: 1, due: '2026-03-12', history: [{ date: '2026-03-09', rating: 'Good', stage: 0, due: '2026-03-08', next: '2026-03-12' }] } }));
  d.attempts.a1 = attempt({ id: 'a1', date: '2026-03-08' });
  d.attempts.a2 = attempt({ id: 'a2', date: today });
  assert.deepEqual([...activeDsaDays(d)].sort(), ['2026-03-07', '2026-03-08', '2026-03-09', today]);
  const data = blank('Tester');
  assert.equal(streak(data, today), 0);
  assert.equal(streak(data, today, activeDsaDays(d)), 4);
  assert.equal(activeDays(data, ['2026-01-01']).has('2026-01-01'), true);

  data.log[today] = { watch: 600, focus: 1500, study: 3000, courses: {}, practice: 1800 };
  const parts = Object.fromEntries(breakdown(data, [today]).segments.map(s => [s.key, s.seconds]));
  assert.deepEqual(parts, { practice: 1800, videos: 600, focus: 600 });
  const earlier = JSON.parse(JSON.stringify(data));
  delete earlier.log[today].practice;
  assert.equal(schema.parse(earlier).log[today].practice, 0, 'workspaces saved before practice time existed still load');
});

test('supabase.sql carries the same database update the app shows', () => {
  // Line endings depend on how Git checked the files out; the text is what has to match.
  const plain = (text: string) => text.replace(/\r\n/g, '\n');
  const file = plain(readFileSync(new URL('../supabase.sql', import.meta.url), 'utf8'));
  assert.ok(file.includes(plain(recordsSql)), 'supabase.sql and lib/dsa-sql.ts must stay identical');
});
