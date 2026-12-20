import assert from 'node:assert/strict';
import test from 'node:test';
import { produce } from 'immer';
import {
  activeDsaDays, blankAttempt, blankCard, blankMistake, blankProblem, blankSolution, check, dueCards, editSettings, emptyDsa, exportDsa, isCardDue,
  nextCardReview, parseDsa, reviewCard, settingsOf, topicIdeas, type Card, type Dsa,
} from '../lib/dsa';
import {
  addCards, cardStats, deckList, deckOf, hasCard, mistakeCard, patternCards, problemCard, sourceOf, starter, starterCards, starterDeck,
} from '../lib/dsa-cards';
import { dsaStreak, goalProgress, recommend } from '../lib/dsa-insights';
import { library } from '../lib/dsa-patterns';
import { shift } from '../lib/study';

const today = '2026-03-11';
const intervals = settingsOf(emptyDsa()).intervals;
const card = (d: Dsa, id: string, patch: Partial<Card> = {}) => {
  d.cards[id] = { ...blankCard(today), id, front: `Question ${id}?`, back: 'Answer', created: 1000 + Object.keys(d.cards).length, ...patch };
  return d.cards[id];
};

test('the starter deck is complete, and adding it twice adds it once', () => {
  assert.equal(starter.length, 40);
  assert.equal(new Set(starter.map(entry => entry.key)).size, starter.length, 'keys are unique');
  assert.equal(new Set(starter.map(entry => entry.front)).size, starter.length, 'no question is asked twice');
  for (const entry of starter) {
    assert.match(entry.key, /^[a-z0-9-]{3,40}$/);
    assert.match(entry.front, /\?$/, `${entry.key} asks a question`);
    assert.ok(entry.back.trim().length > 20 && entry.back.length < 600, `${entry.key} has a short answer`);
    assert.ok(entry.topics.length > 0 && entry.topics.every(topic => topicIdeas.includes(topic)), `${entry.key} has topics the tracker knows`);
  }
  const start = emptyDsa();
  let added = 0;
  const d = produce(start, draft => { added = addCards(draft, starterCards(), today, 10, 5000); });
  assert.equal(added, 40);
  assert.equal(check(start, d).error, undefined, 'every card is a valid record');
  const cards = Object.values(d.cards).sort((a, b) => a.created - b.created);
  assert.deepEqual([cards[0].deck, cards[0].source, cards[0].revision.on, cards[0].revision.stage], [starterDeck, 'starter:hash-map-cost', true, 0]);
  // Ten new cards a day rather than forty at once.
  assert.deepEqual([0, 9, 10, 39].map(i => cards[i].revision.due), [today, today, shift(today, 1), shift(today, 3)]);
  assert.equal(dueCards(d, today).length, 10);
  assert.equal(dueCards(d, shift(today, 3)).length, 40);
  const again = produce(d, draft => { added = addCards(draft, starterCards(), today); });
  assert.deepEqual([added, Object.keys(again.cards).length], [0, 40]);
  assert.deepEqual(Object.keys(parseDsa(JSON.parse(JSON.stringify(exportDsa(d)))).cards).length, 40, 'cards travel in a backup');
});

test('cards are made from your patterns, mistakes and problems, and remember where they came from', () => {
  const d = emptyDsa();
  const entries = library(d);
  const drafts = patternCards(entries);
  assert.equal(drafts.length, entries.length);
  const window = drafts.find(draft => draft.source === 'pattern:sliding-window')!;
  assert.match(window.front, /^Which pattern do these signs point to\?\n\n• The answer is a contiguous subarray or substring\n• /);
  assert.match(window.back, /^Sliding window\n\nA window over a contiguous range/);
  assert.deepEqual([window.deck, window.topics], ['Patterns', ['Arrays', 'Strings', 'Sliding Window']]);
  assert.deepEqual(patternCards([{ key: 'empty', name: 'No cues yet', summary: '', cues: ' \n', topics: [] }]), [], 'a pattern with nothing on it makes no card');

  const mistake = { ...blankMistake(today, 'p1'), id: 'm1', title: ' Used hi = mid with lo <= hi ', fix: 'lo <= hi goes with hi = mid - 1.', avoid: ' Trace two elements by hand. ', topics: ['Binary Search'] };
  assert.deepEqual(mistakeCard(mistake), {
    front: 'Used hi = mid with lo <= hi\n\nWhat is the right idea, and how do you catch this next time?',
    back: 'lo <= hi goes with hi = mid - 1.\n\nTrace two elements by hand.', deck: 'Mistakes', topics: ['Binary Search'], source: 'mistake:m1',
  });
  const p = { ...blankProblem(settingsOf(d)), id: 'p1', title: 'Two Sum', topics: ['Arrays', 'Hashing', 'A', 'B'],
    solutions: [{ ...blankSolution(), approach: '' }, { ...blankSolution(), approach: 'Look up the complement in a hash map.' }] };
  const attempts = [{ ...blankAttempt('p1', today, settingsOf(d)), insight: ' ' }, { ...blankAttempt('p1', today, settingsOf(d)), insight: 'Insert after the lookup.' }];
  assert.deepEqual(problemCard(p, attempts), { front: 'Two Sum\n\nWhat is the key idea?', back: 'Insert after the lookup.', deck: 'Problems',
    topics: ['Arrays', 'Hashing', 'A'], source: 'problem:p1' });
  assert.equal(problemCard(p, []).back, 'Look up the complement in a hash map.', 'without an insight, the approach');
  assert.equal(problemCard({ ...p, solutions: [] }, []).back, '', 'with neither, the back is left for you to write');

  assert.equal(addCards(d, [mistakeCard(mistake), problemCard(p, attempts), { front: ' ', back: 'x', deck: '', topics: [], source: '' }], today), 2, 'a card with no question is not added');
  assert.deepEqual([hasCard(d, 'mistake:m1'), hasCard(d, 'mistake:m2'), hasCard(d, '')], [true, false, false]);
  assert.deepEqual(sourceOf({ source: 'pattern:two-pointers' }), { kind: 'pattern', ref: 'two-pointers' });
  assert.deepEqual([sourceOf({ source: '' }), sourceOf({ source: 'loose' })], [undefined, undefined]);
  // Cards you write yourself have no source and are never treated as duplicates.
  const own = { front: 'What is a deque?', back: 'A queue with two ends.', deck: '', topics: [], source: '' };
  assert.equal(addCards(d, [own, own], today), 2);
  assert.equal(check(emptyDsa(), d).error, undefined);
});

test('a new card comes back after the first gap, and from then on it follows the same ladder as a problem', () => {
  const fresh = blankCard(today).revision;
  assert.deepEqual(intervals, [1, 3, 7, 14, 30, 60]);
  assert.deepEqual((['Forgot', 'Hard', 'Good', 'Easy'] as const).map(rating => nextCardReview(fresh, rating, today, intervals).days), [1, 1, 1, 3]);
  assert.deepEqual(nextCardReview(fresh, 'Easy', today, intervals), { stage: 1, days: 3, due: '2026-03-14' });

  const d = emptyDsa();
  card(d, 'a');
  assert.deepEqual(reviewCard(d, 'a', 'Good', today), { stage: 0, days: 1, due: '2026-03-12' });
  assert.deepEqual(d.cards.a.revision.history, [{ date: today, rating: 'Good', stage: 0, due: today, next: '2026-03-12' }]);
  assert.equal(isCardDue(d.cards.a, today), false);
  assert.deepEqual(reviewCard(d, 'a', 'Good', '2026-03-12'), { stage: 1, days: 3, due: '2026-03-15' });
  assert.deepEqual(reviewCard(d, 'a', 'Easy', '2026-03-16'), { stage: 3, days: 14, due: '2026-03-30' }, 'the gap counts from the day of the review');
  assert.deepEqual(reviewCard(d, 'a', 'Hard', '2026-03-30'), { stage: 3, days: 7, due: '2026-04-06' });
  assert.deepEqual(reviewCard(d, 'a', 'Forgot', '2026-04-06'), { stage: 0, days: 1, due: '2026-04-07' });
  assert.equal(d.cards.a.revision.history.length, 5);
  assert.equal(reviewCard(d, 'missing', 'Good', today), undefined);
  assert.equal(check(emptyDsa(), d).error, undefined);

  // A custom ladder applies to cards too.
  editSettings(d).intervals = [2, 5];
  card(d, 'b');
  assert.equal(reviewCard(d, 'b', 'Easy', today)?.due, shift(today, 5));
  assert.equal(reviewCard(d, 'b', 'Easy', shift(today, 5))?.days, 5, 'the last step repeats');
});

test('due cards come oldest first, paused cards wait, and reviewing counts as a day of practice', () => {
  const d = emptyDsa();
  card(d, 'late', { revision: { on: true, stage: 2, due: shift(today, -3), history: [{ date: shift(today, -10), rating: 'Good', stage: 1, due: shift(today, -10), next: shift(today, -3) }] } });
  card(d, 'new1');
  card(d, 'new2', { deck: ' Graphs ' });
  card(d, 'later', { revision: { on: true, stage: 0, due: shift(today, 2), history: [] } });
  card(d, 'paused', { deck: 'graphs', revision: { on: false, stage: 0, due: shift(today, -1), history: [] } });
  assert.deepEqual(dueCards(d, today).map(c => c.id), ['late', 'new1', 'new2']);
  assert.deepEqual([deckOf(d.cards.new1), deckOf(d.cards.new2)], ['General', 'Graphs']);
  assert.deepEqual(deckList(d, today), [
    { name: 'General', total: 3, due: 2, fresh: 2 }, { name: 'Graphs', total: 2, due: 1, fresh: 1 },
  ]);
  const before = cardStats(d, today);
  assert.deepEqual([before.total, before.due, before.fresh, before.paused, before.today, before.retention], [5, 3, 3, 1, 0, 1]);
  assert.deepEqual(before.load.slice(0, 4), [3, 0, 1, 0]);
  assert.equal(goalProgress(d, today).cards.due, 3);
  assert.equal(dsaStreak(d, today), 0);

  reviewCard(d, 'late', 'Forgot', today);
  reviewCard(d, 'new1', 'Good', today);
  const after = cardStats(d, today);
  assert.deepEqual([after.due, after.fresh, after.today, after.retention], [1, 2, 2, 2 / 3]);
  assert.deepEqual(after.load.slice(0, 3), [1, 2, 1], 'both come back tomorrow');
  assert.deepEqual(goalProgress(d, today).cards, { done: 2, due: 1 });
  assert.ok(activeDsaDays(d).has(today));
  assert.equal(dsaStreak(d, today), 1, 'a day of flashcards keeps the streak');
});

test('due flashcards are suggested right after due problem reviews', () => {
  const d = emptyDsa();
  d.problems.p1 = { ...blankProblem(settingsOf(d)), id: 'p1', title: 'Two Sum', status: 'Solved', solved: shift(today, -5),
    revision: { on: true, stage: 0, due: shift(today, -1), history: [] } };
  d.problems.p2 = { ...blankProblem(settingsOf(d)), id: 'p2', title: 'Stuck one', status: 'Stuck' };
  d.attempts.a1 = { ...blankAttempt('p2', shift(today, -2), settingsOf(d)), id: 'a1', outcome: 'Stuck' };
  assert.equal(recommend(d, today).some(advice => advice.key === 'cards'), false);
  card(d, 'a');
  card(d, 'b');
  const advice = recommend(d, today);
  assert.deepEqual(advice.slice(0, 3).map(entry => entry.key), ['review', 'cards', 'stuck-p2']);
  assert.deepEqual([advice[1].title, advice[1].action], ['Go through 2 flashcards', { kind: 'cards' }]);
  reviewCard(d, 'a', 'Good', today);
  assert.match(recommend(d, today)[1].title, /^Go through 1 flashcard$/);
  reviewCard(d, 'b', 'Good', today);
  assert.equal(recommend(d, today).some(entry => entry.key === 'cards'), false);
});
