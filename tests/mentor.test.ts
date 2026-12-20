import assert from 'node:assert/strict';
import test from 'node:test';
import { blankAttempt, blankMistake, blankProblem, blankSolution, emptyDsa, logAttempt, settingsOf, type Problem } from '../lib/dsa';
import {
  answerParts, askRequest, coachRequest, hintsRequest, mentorModes, mentorPrompts, mentorRequest, mentorTokens, problemBrief, readMentor, reviewRequest,
  type Coaching, type Hints, type Review,
} from '../lib/dsa-mentor';
import { follow } from '../lib/dsa-sheets';
import { shift } from '../lib/study';

const today = '2026-03-11';
const settings = settingsOf(emptyDsa());
const problem = (patch: Partial<Problem> = {}): Problem => ({ ...blankProblem(settings), id: 'p1', title: ' Two Sum ', number: '1', url: 'https://leetcode.com/problems/two-sum/',
  difficulty: 'Easy', topics: ['Arrays', 'Hashing'], patterns: ['Hash map lookup'], notes: 'Return the indices of the two numbers that add up to target.', ...patch });

test('a request says what the problem is and carries only what was chosen to be sent', () => {
  const p = problem();
  assert.equal(problemBrief(p), 'Problem: Two Sum (LeetCode 1)\nDifficulty: Easy\nLink: https://leetcode.com/problems/two-sum/\nTopics: Arrays, Hashing\n' +
    'The learner\'s notes on it (may hold the statement):\nReturn the indices of the two numbers that add up to target.');
  assert.equal(problemBrief(problem({ platform: '', number: '', url: '', topics: [], notes: ' ' })), 'Problem: Two Sum\nDifficulty: Easy');
  assert.ok(!problemBrief(p).includes('Hash map lookup'), 'the pattern is not given away to the hint-giver');

  const attempts = [{ ...blankAttempt('p1', today, settings), tried: '', stuck: ' ' },
    { ...blankAttempt('p1', today, settings), tried: 'Sorted the array first.', stuck: 'Lost the original indices.' }];
  assert.match(hintsRequest(p, attempts), /What the learner tried:\nSorted the array first\.\n\nWhere they got stuck:\nLost the original indices\.$/);
  assert.equal(hintsRequest(p, []), problemBrief(p));

  const solution = { ...blankSolution('C++'), approach: 'Look up the complement.', code: `int x = 0;\n${'// filler\n'.repeat(900)}` };
  const review = reviewRequest(p, solution);
  assert.match(review, /Language: C\+\+\n\nThe approach in the learner's words:\nLook up the complement\.\n\nThe learner's code:\nint x = 0;/);
  assert.ok(review.length < 8200 && review.endsWith('…'), 'long code is cut short');
  assert.match(askRequest('  Why is a heap O(log n)?  ', 'C++'), /^Question: Why is a heap O\(log n\)\?\n\nThe learner writes C\+\+\.$/);
  assert.match(askRequest('Why does my loop not end?', '', p), /^Question: Why does my loop not end\?\n\nThe question is about this problem\.\nProblem: Two Sum/);
  for (const text of [review, hintsRequest(p, attempts), askRequest('x'.repeat(5000), 'C++', problem({ notes: 'n'.repeat(9000) }))]) {
    assert.equal(mentorRequest.safeParse({ action: 'mentor', mode: 'ask', text }).success, true, 'every request fits the limit the server sets');
  }
  assert.equal(mentorRequest.safeParse({ action: 'mentor', mode: 'ask', text: 'x'.repeat(12001) }).success, false);
  assert.equal(mentorRequest.safeParse({ action: 'mentor', mode: 'essay', text: 'Write my homework' }).success, false);
  for (const mode of mentorModes) assert.ok(mentorPrompts[mode].length > 200 && mentorTokens[mode] <= 1200, mode);
});

test('the coach is sent numbers, not your code, notes or problem names', () => {
  const d = emptyDsa();
  assert.match(coachRequest(d, today), /Problems tracked: 0\. Where they stand now: none yet\.[\s\S]*No topics on the problems yet\.[\s\S]*Not following a roadmap or sheet\.$/);
  d.problems.p1 = problem({ status: 'Solved', solved: shift(today, -3) });
  d.problems.p2 = problem({ id: 'p2', title: 'SECRET PROBLEM', notes: 'SECRET NOTES', difficulty: 'Hard', topics: ['Graphs'], url: '',
    solutions: [{ ...blankSolution('C++'), code: 'SECRET CODE' }] });
  logAttempt(d, { ...blankAttempt('p2', shift(today, -1), settings, 3600), id: 'a1', outcome: 'Stuck', tried: 'SECRET TRIED' }, shift(today, -1));
  d.mistakes.m1 = { ...blankMistake(today, 'p2'), id: 'm1', title: 'SECRET MISTAKE', kind: 'Off-by-one', count: 3 };
  follow(d, 'roadmap');
  const text = coachRequest(d, today);
  assert.match(text, /Problems tracked: 2\. Where they stand now: 1 Stuck, 1 Solved\./);
  assert.match(text, /By difficulty \(solved of tracked\): Easy 1\/1, Medium 0\/0, Hard 0\/1\./);
  assert.match(text, /In the last 30 days: 1 problems solved for the first time; 1 attempts logged over 1 days of practice; 1 hours\. Share of attempts that ended solved: 0%\. Share of those solved without help: no attempts yet\./);
  assert.match(text, /Waiting today: 0 problem reviews due, 0 flashcards due, 1 problems started but not finished\./);
  assert.match(text, /- Graphs: 15, 0\/1, 0%/);
  assert.match(text, /Open mistakes by type: Off-by-one 3\./);
  assert.match(text, /Following the list "DSA roadmap": 1 of 117 solved, next is "Contains Duplicate" in stage 1 of 16 \(Arrays and hashing\)\.$/);
  assert.doesNotMatch(text, /SECRET/);
  assert.ok(text.length < 12000);
});

test('an answer is read leniently, and an unusable one is refused', () => {
  const hints = readMentor('hints', 'Sure! Here you go:\n{"hints": [" What must you remember about earlier numbers? ", "A hash map.", "Scan once.", "A fourth one."]}\nGood luck!') as Hints;
  assert.deepEqual(hints, { hints: ['What must you remember about earlier numbers?', 'A hash map.', 'Scan once.'] });
  assert.deepEqual(readMentor('hints', { hints: ['Only one', ' '] }), { hints: ['Only one'] }, 'a reply that is already an object is read as it is');
  assert.throws(() => readMentor('hints', '{"hints": []}'));
  assert.throws(() => readMentor('hints', 'I cannot help with that.'));

  const review = readMentor('review', '{"verdict":"Incorrect","summary":" It reads past the end. ","time":"O(n)","issues":["i <= n reads a[n]"],"extra":true}') as Review;
  assert.deepEqual(review, { verdict: 'bug', summary: 'It reads past the end.', time: 'O(n)', space: '', issues: ['i <= n reads a[n]'], improvements: [], tests: [] });
  const said = (verdict: string) => (readMentor('review', { verdict, summary: 'Fine.' }) as Review).verdict;
  assert.deepEqual(['correct', 'Correct.', 'has_bug', 'Incomplete', 'probably fine', 'not correct'].map(said), ['correct', 'correct', 'bug', 'incomplete', 'unsure', 'unsure']);
  assert.throws(() => readMentor('review', '{"verdict":"correct","summary":"  "}'));

  const coaching = readMentor('coach', { summary: 'You solve little.', focus: [{ title: 'Graphs', why: '15 of 100', steps: ['Three BFS problems', ''] }, { title: ' ' },
    ...Array.from({ length: 6 }, (_, i) => ({ title: `Extra ${i}`, steps: [] }))] }) as Coaching;
  assert.deepEqual(coaching.focus.map(item => item.title), ['Graphs', 'Extra 0', 'Extra 1', 'Extra 2']);
  assert.deepEqual([coaching.focus[0].steps, coaching.focus[1].why, coaching.habit], [['Three BFS problems'], '', '']);
  assert.throws(() => readMentor('coach', { summary: 'x', focus: [] }));

  assert.deepEqual(readMentor('ask', '  A heap is a tree kept in an array.  '), { answer: 'A heap is a tree kept in an array.' });
  assert.throws(() => readMentor('ask', '   '));
  assert.throws(() => readMentor('ask', undefined));
});

test('an answer with a code block is cut into prose and code', () => {
  assert.deepEqual(answerParts('Use a set.\n\n```cpp\nunordered_set<int> seen;\nseen.insert(x);\n```\nThat is all.'), [
    { code: false, text: 'Use a set.' }, { code: true, text: 'unordered_set<int> seen;\nseen.insert(x);' }, { code: false, text: 'That is all.' },
  ]);
  assert.deepEqual(answerParts('No code here.'), [{ code: false, text: 'No code here.' }]);
  assert.deepEqual(answerParts('```\nx = 1\n```'), [{ code: true, text: 'x = 1' }]);
  assert.deepEqual(answerParts('Inline `code` stays in the prose.'), [{ code: false, text: 'Inline `code` stays in the prose.' }]);
});
