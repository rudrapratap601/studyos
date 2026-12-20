// The C++ templates in the pattern library are compiled and run against known answers,
// so nothing that ships in the library is untested code. Needs g++ on the PATH; without it the check is skipped.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { blankPattern, blankProblem, check, emptyDsa, renameTag, settingsOf } from '../lib/dsa';
import {
  builtIns, findEntry, hiddenBuiltIns, library, points, removePattern, resetPattern, restorePattern, savePattern, type Draft,
} from '../lib/dsa-patterns';

const space = (key: string) => `p_${key.replaceAll('-', '_')}`;
// One block of checks per pattern key; each uses the functions of that pattern's namespace.
const checks: Record<string, string> = {
  'two-pointers': `
    expect(pairWithSum({1, 2, 4, 7, 11, 15}, 15) == make_pair(2, 4));
    expect(pairWithSum({1, 2, 3}, 100) == make_pair(-1, -1));
    expect(pairWithSum({}, 1) == make_pair(-1, -1));`,
  'fast-slow': `
    ListNode e{5, nullptr}, d{4, &e}, c{3, &d}, b{2, &c}, a{1, &b};
    expect(cycleStart(&a) == nullptr);
    e.next = &c;
    expect(cycleStart(&a) == &c);
    ListNode alone{1, nullptr};
    alone.next = &alone;
    expect(cycleStart(&alone) == &alone);
    expect(cycleStart(nullptr) == nullptr);`,
  'sliding-window': `
    expect(longestWithKDistinct("eceba", 2) == 3);
    expect(longestWithKDistinct("aa", 1) == 2);
    expect(longestWithKDistinct("abc", 0) == 0);
    expect(longestWithKDistinct("", 3) == 0);`,
  'prefix-sum': `
    expect(countSubarrays({1, 1, 1}, 2) == 2);
    expect(countSubarrays({1, -1, 0}, 0) == 3);
    expect(countSubarrays({3, 4, 7, 2, -3, 1, 4, 2}, 7) == 4);`,
  'hash-map-lookup': `
    expect(twoSum({2, 7, 11, 15}, 9) == vector<int>({0, 1}));
    expect(twoSum({3, 3}, 6) == vector<int>({0, 1}));
    expect(twoSum({1, 2, 3}, 7).empty());`,
  'binary-search': `
    vector<int> sorted = {1, 2, 2, 4, 7};
    expect(lowerBound(sorted, 2) == 1);
    expect(lowerBound(sorted, 3) == 3);
    expect(lowerBound(sorted, 8) == 5);
    expect(lowerBound(sorted, 0) == 0);
    expect(lowerBound({}, 5) == 0);`,
  'binary-search-answer': `
    expect(smallestCapacity({1, 2, 3, 4, 5, 6, 7, 8, 9, 10}, 5) == 15);
    expect(smallestCapacity({3, 2, 2, 4, 1, 4}, 3) == 6);
    expect(smallestCapacity({1, 2, 3, 1, 1}, 4) == 3);
    expect(smallestCapacity({5}, 1) == 5);`,
  'monotonic-stack': `
    expect(nextGreater({2, 1, 2, 4, 3}) == vector<int>({3, 2, 3, -1, -1}));
    expect(nextGreater({5, 4, 3}) == vector<int>({-1, -1, -1}));
    expect(nextGreater({}).empty());`,
  'top-k': `
    expect(kLargest({3, 2, 1, 5, 6, 4}, 2) == vector<int>({5, 6}));
    expect(kLargest({1, 1, 2}, 5) == vector<int>({1, 1, 2}));
    expect(kLargest({4, 2}, 0).empty());`,
  'merge-intervals': `
    typedef vector<pair<int, int>> Ranges;
    expect(mergeIntervals(Ranges{{1, 3}, {2, 6}, {8, 10}, {15, 18}}) == (Ranges{{1, 6}, {8, 10}, {15, 18}}));
    expect(mergeIntervals(Ranges{{1, 4}, {4, 5}}) == (Ranges{{1, 5}}));
    expect(mergeIntervals(Ranges{{2, 3}, {1, 4}}) == (Ranges{{1, 4}}));
    expect(mergeIntervals(Ranges{}).empty());`,
  'in-place-reversal': `
    ListNode c{3, nullptr}, b{2, &c}, a{1, &b};
    ListNode* head = reverseList(&a);
    expect(head == &c && c.next == &b && b.next == &a && a.next == nullptr);
    expect(reverseList(nullptr) == nullptr);`,
  'tree-dfs': `
    TreeNode four{4, nullptr, nullptr}, five{5, nullptr, nullptr}, three{3, nullptr, nullptr}, two{2, &four, &five}, one{1, &two, &three};
    expect(diameter(&one) == 3);
    expect(diameter(&four) == 0);
    expect(diameter(nullptr) == 0);`,
  'tree-bfs': `
    TreeNode fifteen{15, nullptr, nullptr}, seven{7, nullptr, nullptr}, nine{9, nullptr, nullptr}, twenty{20, &fifteen, &seven}, three{3, &nine, &twenty};
    expect(levelOrder(&three) == (vector<vector<int>>{{3}, {9, 20}, {15, 7}}));
    expect(levelOrder(nullptr).empty());`,
  'graph-traversal': `
    vector<string> grid = {"..#", ".#.", "..."};
    expect(shortestPath(grid, 0, 0, 2, 2) == 4);
    expect(shortestPath(grid, 0, 0, 0, 0) == 0);
    expect(shortestPath({".#.", "###", "..."}, 0, 0, 2, 2) == -1);`,
  'topological-sort': `
    vector<pair<int, int>> edges = {{0, 1}, {0, 2}, {1, 3}, {2, 3}};
    vector<int> order = topologicalOrder(4, edges);
    expect(order.size() == 4);
    vector<int> place(4);
    for (int i = 0; i < 4; i++) place[order[i]] = i;
    for (const auto& edge : edges) expect(place[edge.first] < place[edge.second]);
    expect(topologicalOrder(3, {{0, 1}, {1, 2}, {2, 0}}).empty());
    expect(topologicalOrder(2, {}).size() == 2);`,
  'union-find': `
    DisjointSet sets(5);
    expect(sets.unite(0, 1) && sets.unite(1, 2));
    expect(!sets.unite(0, 2));
    expect(sets.groups == 3);
    expect(sets.find(0) == sets.find(2) && sets.find(3) != sets.find(4));`,
  dijkstra: `
    vector<vector<pair<int, int>>> graph(5);
    graph[0] = {{1, 4}, {2, 1}};
    graph[2] = {{1, 2}};
    graph[1] = {{3, 1}};
    vector<long long> dist = dijkstra(graph, 0);
    expect(dist == vector<long long>({0, 3, 1, 4, LLONG_MAX}));`,
  backtracking: `
    expect(combinationSum({2, 3, 6, 7}, 7) == (vector<vector<int>>{{2, 2, 3}, {7}}));
    expect(combinationSum({2}, 1).empty());
    expect(combinationSum({2, 3, 5}, 8).size() == 3);`,
  kadane: `
    expect(maxSubarray({-2, 1, -3, 4, -1, 2, 1, -5, 4}) == 6);
    expect(maxSubarray({-3, -1, -2}) == -1);
    expect(maxSubarray({5}) == 5);`,
  'knapsack-01': `
    expect(knapsack({1, 3, 4, 5}, {1, 4, 5, 7}, 7) == 9);
    expect(knapsack({5}, {10}, 4) == 0);
    expect(knapsack({2, 2}, {3, 3}, 4) == 6);`,
  'unbounded-knapsack': `
    expect(fewestCoins({1, 2, 5}, 11) == 3);
    expect(fewestCoins({2}, 3) == -1);
    expect(fewestCoins({1, 3, 4}, 6) == 2);
    expect(fewestCoins({7}, 0) == 0);`,
  lis: `
    expect(longestIncreasing({10, 9, 2, 5, 3, 7, 101, 18}) == 4);
    expect(longestIncreasing({7, 7, 7}) == 1);
    expect(longestIncreasing({}) == 0);`,
  'dp-strings': `
    expect(longestCommonSubsequence("abcde", "ace") == 3);
    expect(longestCommonSubsequence("abc", "def") == 0);
    expect(longestCommonSubsequence("", "abc") == 0);`,
  'dp-grids': `
    expect(minPathSum({{1, 3, 1}, {1, 5, 1}, {4, 2, 1}}) == 7);
    expect(minPathSum({{5}}) == 5);
    expect(minPathSum({{1, 2, 3}}) == 6);`,
  greedy: `
    typedef vector<pair<int, int>> Ranges;
    expect(maxNonOverlapping(Ranges{{1, 2}, {2, 3}, {3, 4}, {1, 3}}) == 3);
    expect(maxNonOverlapping(Ranges{{1, 2}, {1, 2}, {1, 2}}) == 1);
    expect(maxNonOverlapping(Ranges{}) == 0);`,
};

test('every library pattern is complete and has a check', () => {
  assert.equal(new Set(builtIns.map(pattern => pattern.key)).size, builtIns.length, 'keys are unique');
  assert.equal(new Set(builtIns.map(pattern => pattern.name.toLowerCase())).size, builtIns.length, 'names are unique');
  for (const pattern of builtIns) {
    assert.match(pattern.key, /^[a-z0-9-]{2,40}$/, pattern.key);
    for (const field of ['summary', 'cues', 'steps', 'pitfalls', 'variations', 'code', 'time', 'space'] as const) assert.ok(pattern[field].trim(), `${pattern.key} has ${field}`);
    assert.ok(points(pattern.cues).length >= 2 && points(pattern.pitfalls).length >= 2, `${pattern.key} has cues and pitfalls`);
    assert.ok(pattern.topics.length > 0, `${pattern.key} has topics`);
    assert.ok(checks[pattern.key], `${pattern.key} has a compile-and-run check`);
    assert.ok(!pattern.code.includes('\t'), `${pattern.key} uses spaces`);
  }
  assert.deepEqual(Object.keys(checks).filter(key => !builtIns.some(pattern => pattern.key === key)), [], 'no check without a pattern');
});

test('the C++ templates compile as C++11 and give the right answers', t => {
  if (spawnSync('g++', ['--version']).status !== 0) return t.skip('g++ is not installed');
  const folder = 'test-results';
  mkdirSync(folder, { recursive: true });
  const source = join(folder, 'patterns.cpp');
  const binary = join(folder, process.platform === 'win32' ? 'patterns.exe' : 'patterns');
  const program = `#include <bits/stdc++.h>
using namespace std;
static int failures = 0;
#define expect(condition) do { if (!(condition)) { failures++; printf("FAILED %s line %d: %s\\n", current, __LINE__, #condition); } } while (0)
${builtIns.map(pattern => `namespace ${space(pattern.key)} {\n${pattern.code}\n}`).join('\n\n')}

int main() {
    const char* current = "";
${builtIns.map(pattern => `    {\n    current = "${pattern.key}";\n    using namespace ${space(pattern.key)};${checks[pattern.key]}\n    }`).join('\n')}
    (void)current;
    if (!failures) printf("all pattern templates passed\\n");
    return failures ? 1 : 0;
}
`;
  writeFileSync(source, program);
  try {
    const compiled = spawnSync('g++', ['-std=c++11', '-Wall', '-Wextra', '-O1', '-o', binary, source], { encoding: 'utf8' });
    assert.equal(compiled.status, 0, `the templates do not compile:\n${compiled.stderr}`);
    assert.equal(compiled.stderr.trim(), '', `the templates compile with warnings:\n${compiled.stderr}`);
    const run = spawnSync(binary, [], { encoding: 'utf8' });
    assert.equal(run.status, 0, run.stdout || run.stderr);
    assert.match(run.stdout, /all pattern templates passed/);
  } finally {
    rmSync(source, { force: true });
    rmSync(binary, { force: true });
  }
});

test('the library merges built-in patterns with your edits, removals and your own patterns', () => {
  const d = emptyDsa();
  assert.equal(library(d).length, builtIns.length);
  assert.ok(library(d).every(entry => entry.origin === 'built-in' && entry.language === 'C++' && entry.key));
  d.patterns.mine = { ...blankPattern('Python'), id: 'mine', name: 'Meet in the middle', summary: 'Split the input in two halves.' };
  d.patterns.edit = { ...blankPattern('Java'), id: 'edit', name: 'Sliding window (mine)', base: 'sliding-window', summary: 'My own words.' };
  d.patterns.gone = { ...blankPattern(), id: 'gone', name: 'Kadane', base: 'kadane', hidden: true };
  d.patterns.orphan = { ...blankPattern(), id: 'orphan', name: 'From an older library', base: 'no-longer-shipped' };
  const entries = library(d);
  assert.equal(entries.length, builtIns.length - 1 + 2);
  const edited = entries.find(entry => entry.key === 'sliding-window')!;
  assert.deepEqual([edited.origin, edited.name, edited.language, edited.summary], ['edited', 'Sliding window (mine)', 'Java', 'My own words.']);
  assert.equal(entries.indexOf(edited), builtIns.findIndex(pattern => pattern.key === 'sliding-window'), 'an edited pattern keeps its place');
  assert.equal(entries.some(entry => entry.key === 'kadane'), false, 'a removed built-in is left out');
  assert.deepEqual(hiddenBuiltIns(d).map(pattern => pattern.key), ['kadane']);
  assert.deepEqual(entries.slice(-2).map(entry => [entry.key, entry.origin]), [['orphan', 'own'], ['mine', 'own']], 'your own come last, by name; a copy of a retired built-in is kept as yours');
  assert.equal(findEntry(entries, '  two POINTERS ')?.key, 'two-pointers');
  assert.equal(findEntry(entries, 'Kadane'), undefined);
  assert.deepEqual(points(' one \n\n two\n'), ['one', 'two']);
});

test('renaming a pattern renames it on every problem that uses it', () => {
  const d = emptyDsa();
  const s = settingsOf(d);
  d.problems.a = { ...blankProblem(s), id: 'a', title: 'A', patterns: ['Sliding window', 'Two pointers'] };
  d.problems.b = { ...blankProblem(s), id: 'b', title: 'B', patterns: ['sliding WINDOW', 'Variable window'] };
  d.problems.c = { ...blankProblem(s), id: 'c', title: 'C', patterns: ['Kadane'], topics: ['Sliding window'] };
  assert.equal(renameTag(d, 'patterns', 'Sliding window', 'Variable window'), 2);
  assert.deepEqual(d.problems.a.patterns, ['Variable window', 'Two pointers']);
  assert.deepEqual(d.problems.b.patterns, ['Variable window'], 'no duplicate is left behind');
  assert.deepEqual([d.problems.c.patterns, d.problems.c.topics], [['Kadane'], ['Sliding window']], 'topics are a separate field');
  assert.equal(renameTag(d, 'patterns', 'Kadane', ' kadane '), 0, 'a change of case alone is not a rename');
  assert.equal(renameTag(d, 'topics', 'Sliding window', 'Windows'), 1);
});

test('editing a built-in pattern keeps your copy, a rename follows through, and reset or restore bring the original back', () => {
  const d = emptyDsa();
  d.problems.a = { ...blankProblem(settingsOf(d)), id: 'a', title: 'A', patterns: ['Sliding window'] };
  const original = library(d).find(entry => entry.key === 'sliding-window')!;
  const draft = (patch: Partial<Draft> = {}): Draft => ({
    name: original.name, summary: original.summary, cues: original.cues, steps: original.steps, pitfalls: original.pitfalls,
    variations: original.variations, language: original.language, code: original.code, time: original.time, space: original.space,
    topics: [...original.topics], ...patch,
  });

  assert.equal(savePattern(d, 'sliding-window', draft()), 'sliding-window');
  assert.deepEqual(Object.keys(d.patterns), [], 'saving without a change stores nothing');

  assert.equal(savePattern(d, 'sliding-window', draft({ name: ' Variable window ', summary: 'Mine.' })), 'sliding-window');
  const [record] = Object.values(d.patterns);
  assert.deepEqual([record.base, record.name, record.summary, record.hidden], ['sliding-window', 'Variable window', 'Mine.', false]);
  assert.deepEqual(d.problems.a.patterns, ['Variable window'], 'the problem follows the new name');
  assert.equal(library(d).find(entry => entry.key === 'sliding-window')?.origin, 'edited');

  savePattern(d, 'sliding-window', draft({ name: 'Variable window', summary: 'Mine, again.' }));
  assert.equal(Object.keys(d.patterns).length, 1, 'a second edit updates the same record');
  assert.equal(d.patterns[record.id].summary, 'Mine, again.');

  removePattern(d, 'sliding-window');
  assert.equal(library(d).some(entry => entry.key === 'sliding-window'), false);
  assert.deepEqual(hiddenBuiltIns(d).map(pattern => pattern.key), ['sliding-window']);
  restorePattern(d, 'sliding-window');
  assert.equal(library(d).find(entry => entry.key === 'sliding-window')?.summary, 'Mine, again.', 'restoring brings the edits back');

  resetPattern(d, 'sliding-window');
  assert.deepEqual(Object.keys(d.patterns), []);
  assert.deepEqual(d.problems.a.patterns, ['Sliding window'], 'and the problem gets the original name back');

  // Removing an untouched built-in leaves a marker; restoring takes the marker away again.
  removePattern(d, 'kadane');
  assert.deepEqual(Object.values(d.patterns).map(marker => [marker.base, marker.hidden]), [['kadane', true]]);
  assert.equal(check(emptyDsa(), d).error, undefined, 'the marker is a valid record');
  restorePattern(d, 'kadane');
  assert.deepEqual(Object.keys(d.patterns), []);
  assert.equal(library(d).find(entry => entry.key === 'kadane')?.origin, 'built-in');

  // A pattern of your own: created, renamed, deleted.
  const key = savePattern(d, undefined, draft({ name: 'Meet in the middle', summary: 'Halves.', topics: ['Bitmask'] }));
  assert.deepEqual([d.patterns[key].base, d.patterns[key].name, library(d).at(-1)?.origin], ['', 'Meet in the middle', 'own']);
  assert.equal(check(emptyDsa(), d).error, undefined);
  d.problems.a.patterns.push('Meet in the middle');
  assert.equal(savePattern(d, key, draft({ name: 'MITM', summary: 'Halves.' })), key);
  assert.deepEqual(d.problems.a.patterns, ['Sliding window', 'MITM']);
  removePattern(d, key);
  assert.equal(key in d.patterns, false);
  assert.deepEqual(d.problems.a.patterns, ['Sliding window', 'MITM'], 'the name stays on the problem as a plain tag');
});
