import assert from 'node:assert/strict';
import test from 'node:test';
import {
  blankAttempt, blankCard, blankMistake, blankNote, blankProblem, check, editSettings, emptyDsa, logAttempt, review, reviewCard, settingsOf,
  type Attempt, type Dsa, type Problem,
} from '../lib/dsa';
import { awardKeys, awards, awardTotals, longestRun, measure, recordAwards } from '../lib/dsa-awards';
import { builtInSheets } from '../lib/dsa-sheets';
import { shift } from '../lib/study';

const today = '2026-03-11';
const ago = (days: number) => shift(today, -days);
function store() {
  const d = emptyDsa();
  let n = 0;
  const add = (title: string, patch: Partial<Problem> = {}) => {
    const p: Problem = { ...blankProblem(settingsOf(d), 1000 + ++n), id: `p${n}`, title, ...patch };
    d.problems[p.id] = p;
    return p.id;
  };
  const tried = (problem: string, days: number, patch: Partial<Attempt> = {}) =>
    logAttempt(d, { ...blankAttempt(problem, ago(days), settingsOf(d), 1800), id: `a${++n}`, at: 1000 + n, ...patch }, ago(days));
  return { d, add, tried };
}
const level = (d: Dsa, key: string) => awards(d).find(award => award.key === key)!;

test('every achievement has a rising ladder of levels', () => {
  const list = awards(emptyDsa());
  assert.equal(new Set(awardKeys).size, awardKeys.length);
  assert.equal(list.length, 16);
  for (const award of list) {
    assert.match(award.key, /^[a-z]{2,20}$/, 'a key the settings record accepts');
    assert.ok(award.name && award.about.endsWith('.') && award.levels.length >= 3, award.key);
    assert.deepEqual([...award.levels], [...award.levels].sort((a, b) => a - b), `${award.key} rises`);
    assert.equal(new Set(award.levels).size, award.levels.length);
    assert.deepEqual([award.value, award.reached, award.next], [0, 0, award.levels[0]], 'nothing is reached with no records');
  }
  assert.deepEqual(awardTotals(list), { reached: 0, levels: 77 });
});

test('the longest run of days is found wherever it sits', () => {
  assert.equal(longestRun(new Set()), 0);
  assert.equal(longestRun(new Set(['2026-03-01'])), 1);
  assert.equal(longestRun(new Set(['2026-02-27', '2026-02-28', '2026-03-01', '2026-03-03', '2026-03-04'])), 3, 'across the end of a month');
  assert.equal(longestRun(new Set(['2026-03-10', '2026-03-01', '2026-03-09', '2026-03-08', '2026-03-07'])), 4, 'in any order');
});

test('the numbers behind the achievements come from the records', () => {
  const { d, add, tried } = store();
  editSettings(d).goals.solved = 2;
  const alone = add('Alone', { difficulty: 'Hard' }), hinted = add('Hinted'), marked = add('Marked', { status: 'Solved', solved: ago(4) });
  add('Open');
  tried(alone, 5, { limit: 2400 });
  tried(hinted, 5, { help: 'Hint', limit: 1200 });
  tried(alone, 4, { outcome: 'Stuck' });
  tried(hinted, 3, { help: 'Solution', limit: 3600 });
  review(d, alone, 'Good', ago(3));
  review(d, alone, 'Good', ago(1));
  d.problems[marked].status = 'Mastered';
  d.cards.c1 = { ...blankCard(ago(2)), id: 'c1', front: 'Q?' };
  reviewCard(d, 'c1', 'Good', ago(2));
  reviewCard(d, 'c1', 'Hard', today);
  d.mistakes.m1 = { ...blankMistake(today), id: 'm1', title: 'Fixed', resolved: true };
  d.mistakes.m2 = { ...blankMistake(today), id: 'm2', title: 'Open' };
  d.notes.n1 = { ...blankNote(), id: 'n1' };
  d.notes.n2 = { ...blankNote(), id: 'n2', trashed: 5 };
  const values = measure(d);
  assert.deepEqual([values.solved, values.hard, values.unaided, values.mastered], [3, 1, 1, 1]);
  assert.equal(values.streak, 6, 'attempts, reviews and flashcards on six days in a row, five days ago to today');
  assert.equal(values.goals, 1, 'two problems were solved on one day; the day with one does not count');
  assert.deepEqual([values.reviews, values.cards, values.mistakes, values.notes], [2, 2, 1, 1]);
  assert.equal(values.timed, 1, 'inside the limit and solved; over the limit, or after seeing the solution, does not count');
  assert.equal(values.hours, 2, 'four attempts of half an hour');
  assert.deepEqual([values.topics, values.patterns, values.roadmap, values.lists], [0, 0, 0, 0]);
  editSettings(d).goals.solved = 0;
  assert.equal(measure(d).goals, 0, 'with the goal switched off there is nothing to meet');

  // A finished roadmap stage, and a finished list.
  const roadmap = builtInSheets[0];
  roadmap.sections[1].items.forEach(item => add(item.title, { url: item.url, status: 'Mastered', solved: today, topics: ['Two Pointers'], patterns: ['Two pointers'] }));
  d.sheets.mine = { id: 'mine', name: 'Mine', about: '', sections: [{ name: '', items: [{ title: 'Marked', url: '', difficulty: '' }] }], created: 1, updated: 1 };
  const after = measure(d);
  assert.deepEqual([after.roadmap, after.lists, after.topics, after.patterns], [1, 1, 1, 1]);
});

test('a level is announced once, kept when the number drops, and a catch-up is recorded quietly', () => {
  const { d, add } = store();
  assert.deepEqual(recordAwards(d, today), { fresh: [], quiet: true });
  assert.deepEqual(settingsOf(d).awards, {}, 'nothing reached, nothing written');
  const first = add('First', { status: 'Solved', solved: today });
  const told = recordAwards(d, today);
  assert.deepEqual(told, { fresh: [{ key: 'solved', name: 'Problem solver', level: 1, at: 1 }], quiet: false });
  assert.deepEqual(settingsOf(d).awards, { solved: [today] });
  assert.deepEqual(recordAwards(d, today), { fresh: [], quiet: true }, 'the same level is not announced twice');
  assert.deepEqual([level(d, 'solved').reached, level(d, 'solved').next, level(d, 'solved').dates], [1, 10, [today]]);

  delete d.problems[first];
  assert.deepEqual([level(d, 'solved').value, level(d, 'solved').reached], [0, 1], 'a level once reached is kept');

  // Many levels at once (the first look at an existing tracker, or a restored backup): recorded without dates, not announced.
  for (let i = 0; i < 30; i++) add(`Problem ${i}`, { status: 'Mastered', solved: ago(i), difficulty: i < 6 ? 'Hard' : 'Medium' });
  const caught = recordAwards(d, today);
  assert.equal(caught.quiet, true);
  assert.deepEqual(caught.fresh.map(award => [award.key, award.level]), [['solved', 3], ['hard', 2], ['mastered', 4], ['streak', 4]]);
  assert.deepEqual(settingsOf(d).awards, { solved: [today, '', ''], hard: ['', ''], mastered: ['', '', '', ''], streak: ['', '', '', ''] });
  assert.equal(check(emptyDsa(), d).error, undefined, 'the settings record stays valid');
  assert.deepEqual(awardTotals(awards(d)).reached, 13);
  assert.deepEqual(recordAwards(d, today), { fresh: [], quiet: true });
});
