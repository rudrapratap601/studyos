// The C++ code templates are compiled and run against known answers, so nothing that ships in the library is untested code.
// Needs g++ on the PATH; without it the check is skipped.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { blankTemplate, check, emptyDsa, exportDsa, parseDsa, templateGroups } from '../lib/dsa';
import { builtIns } from '../lib/dsa-patterns';
import {
  builtInTemplates, hiddenTemplates, removeTemplate, resetTemplate, restoreTemplate, saveTemplate, templateLibrary, templatesFor, type TemplateDraft,
} from '../lib/dsa-templates';

const space = (key: string) => `t_${key.replaceAll('-', '_')}`;
// One block of checks per template key; each uses what that template's namespace defines.
const checks: Record<string, string> = {
  'contest-starter': `
    istringstream input("3\\n1 2 3\\n");
    streambuf* oldInput = cin.rdbuf(input.rdbuf());
    ostringstream output;
    streambuf* oldOutput = cout.rdbuf(output.rdbuf());
    solve();
    cin.rdbuf(oldInput);
    cout.rdbuf(oldOutput);
    expect(output.str() == "6\\n");`,
  'prefix-2d': `
    vector<vector<int>> cells = {{1, 2, 3}, {4, 5, 6}, {7, 8, 9}};
    PrefixGrid grid(cells);
    expect(grid.sum(0, 0, 2, 2) == 45 && grid.sum(1, 1, 2, 2) == 28 && grid.sum(0, 1, 0, 2) == 5 && grid.sum(2, 0, 2, 0) == 7);
    vector<vector<int>> nothing;
    PrefixGrid empty(nothing);
    expect(empty.pre.size() == 1);`,
  'difference-array': `
    DifferenceArray changes(5);
    changes.add(0, 4, 1);
    changes.add(1, 2, 10);
    changes.add(4, 4, -3);
    expect(changes.build() == vector<long long>({1, 11, 11, 1, -2}));`,
  'coordinate-compression': `
    expect(compress({100, -5, 100, 7000000000LL}) == vector<int>({1, 0, 1, 2}));
    expect(compress({}).empty());`,
  'merge-sort-inversions': `
    expect(countInversions({2, 4, 1, 3, 5}) == 3);
    expect(countInversions({5, 4, 3, 2, 1}) == 10);
    expect(countInversions({1, 1, 1}) == 0 && countInversions({}) == 0);`,
  quickselect: `
    vector<int> values = {7, 2, 9, 4, 4, 1, 8};
    vector<int> sorted = values;
    sort(sorted.begin(), sorted.end());
    for (int k = 0; k < (int)values.size(); k++) expect(kthSmallest(values, k) == sorted[k]);
    expect(kthSmallest({5}, 0) == 5);`,
  fenwick: `
    Fenwick tree(6);
    for (int i = 0; i < 6; i++) tree.add(i, i + 1);
    expect(tree.prefix(5) == 21 && tree.prefix(0) == 1 && tree.prefix(-1) == 0 && tree.range(2, 4) == 12);
    tree.add(3, -4);
    expect(tree.range(2, 4) == 8 && tree.range(3, 3) == 0);`,
  'segment-tree': `
    vector<long long> values = {5, 3, 8, 6, 2, 7, 4};
    SegmentTree tree(values);
    expect(tree.query(0, 6) == 35 && tree.query(2, 4) == 16 && tree.query(3, 3) == 6);
    tree.update(4, 10);
    expect(tree.query(2, 4) == 24 && tree.query(0, 6) == 43 && tree.query(5, 6) == 11);
    for (int l = 0; l < 7; l++)
        for (int r = l; r < 7; r++) {
            long long want = 0;
            for (int i = l; i <= r; i++) want += i == 4 ? 10 : values[i];
            expect(tree.query(l, r) == want);
        }
    vector<long long> single = {9};
    SegmentTree one(single);
    expect(one.query(0, 0) == 9);`,
  'lazy-segment-tree': `
    LazySegmentTree tree(8);
    tree.add(0, 7, 1);
    tree.add(2, 5, 3);
    expect(tree.query(0, 7) == 20 && tree.query(2, 2) == 4 && tree.query(5, 7) == 6);
    tree.add(5, 5, -4);
    expect(tree.query(4, 6) == 5 && tree.query(0, 1) == 2);
    LazySegmentTree other(13);
    vector<long long> plain(13, 0);
    unsigned seed = 7;
    for (int step = 0; step < 600; step++) {
        seed = seed * 1103515245u + 12345u;
        int l = (seed >> 8) % 13, r = (seed >> 16) % 13;
        if (l > r) swap(l, r);
        long long value = (long long)((seed >> 4) % 21) - 10;
        if (step % 2) {
            other.add(l, r, value);
            for (int i = l; i <= r; i++) plain[i] += value;
        } else {
            long long want = 0;
            for (int i = l; i <= r; i++) want += plain[i];
            expect(other.query(l, r) == want);
        }
    }`,
  'sparse-table': `
    vector<int> values = {5, 2, 9, 1, 7, 3, 8};
    SparseTable table(values);
    for (int l = 0; l < 7; l++)
        for (int r = l; r < 7; r++) expect(table.query(l, r) == *min_element(values.begin() + l, values.begin() + r + 1));`,
  trie: `
    Trie trie;
    trie.insert("apple");
    trie.insert("app");
    trie.insert("bat");
    expect(trie.contains("app") && trie.contains("apple") && !trie.contains("appl") && !trie.contains("ba") && !trie.contains(""));
    expect(trie.startsWith("appl") && trie.startsWith("b") && !trie.startsWith("c") && trie.startsWith(""));`,
  'lru-cache': `
    LRUCache cache(2);
    cache.put(1, 1);
    cache.put(2, 2);
    expect(cache.get(1) == 1);
    cache.put(3, 3);
    expect(cache.get(2) == -1);
    cache.put(4, 4);
    expect(cache.get(1) == -1 && cache.get(3) == 3 && cache.get(4) == 4);
    cache.put(3, 30);
    cache.put(5, 5);
    expect(cache.get(4) == -1 && cache.get(3) == 30 && cache.get(5) == 5);
    LRUCache none(0);
    none.put(1, 1);
    expect(none.get(1) == -1);`,
  'monotonic-deque': `
    expect(windowMaximums({1, 3, -1, -3, 5, 3, 6, 7}, 3) == vector<int>({3, 3, 5, 5, 6, 7}));
    expect(windowMaximums({4, 2}, 1) == vector<int>({4, 2}));
    expect(windowMaximums({9, 8, 7}, 3) == vector<int>({9}));
    expect(windowMaximums({1, 2}, 5).empty());`,
  'custom-heap': `
    vector<Task> tasks = {{5, "five"}, {1, "one"}, {3, "three"}};
    expect(byCost(tasks) == vector<string>({"one", "three", "five"}));
    expect(byCost(vector<Task>()).empty());`,
  'bellman-ford': `
    vector<Edge> edges = {{0, 1, 4}, {0, 2, 5}, {1, 2, -3}, {2, 3, 2}};
    expect(bellmanFord(5, edges, 0) == vector<long long>({0, 4, 1, 3, LLONG_MAX}));
    edges.push_back({3, 1, -1});
    expect(bellmanFord(5, edges, 0).empty());
    expect(bellmanFord(1, vector<Edge>(), 0) == vector<long long>({0}));`,
  'floyd-warshall': `
    vector<vector<long long>> dist = {{0, 3, INF, 7}, {8, 0, 2, INF}, {5, INF, 0, 1}, {2, INF, INF, 0}};
    floydWarshall(dist);
    expect(dist[0] == vector<long long>({0, 3, 5, 6}) && dist[1] == vector<long long>({5, 0, 2, 3}));
    expect(dist[2] == vector<long long>({3, 6, 0, 1}) && dist[3] == vector<long long>({2, 5, 7, 0}));
    vector<vector<long long>> apart = {{0, INF}, {INF, 0}};
    floydWarshall(apart);
    expect(apart[0][1] == INF && apart[1][0] == INF);
    vector<vector<long long>> negative = {{0, INF, INF}, {INF, 0, -5}, {INF, INF, 0}};
    floydWarshall(negative);
    expect(negative[0][2] == INF && negative[1][2] == -5);`,
  kruskal: `
    vector<WeightedEdge> edges = {{0, 1, 4}, {0, 2, 1}, {1, 2, 2}, {1, 3, 5}, {2, 3, 8}};
    expect(spanningTreeWeight(4, edges) == 8);
    expect(spanningTreeWeight(5, edges) == -1);
    expect(spanningTreeWeight(1, vector<WeightedEdge>()) == 0);`,
  lca: `
    vector<vector<int>> tree(8);
    int links[7][2] = {{0, 1}, {0, 2}, {0, 3}, {1, 4}, {1, 5}, {3, 6}, {5, 7}};
    for (auto& link : links) {
        tree[link[0]].push_back(link[1]);
        tree[link[1]].push_back(link[0]);
    }
    LCA lca(tree, 0);
    expect(lca.query(4, 7) == 1 && lca.query(7, 6) == 0 && lca.query(5, 7) == 5 && lca.query(2, 2) == 2 && lca.query(4, 5) == 1 && lca.query(6, 3) == 3);
    expect(lca.depth[7] == 3 && lca.depth[0] == 0);
    vector<vector<int>> chain(6);
    for (int i = 0; i + 1 < 6; i++) {
        chain[i].push_back(i + 1);
        chain[i + 1].push_back(i);
    }
    LCA line(chain, 0);
    expect(line.query(5, 2) == 2 && line.query(5, 5) == 5 && line.query(0, 5) == 0);
    vector<vector<int>> alone(1);
    LCA only(alone, 0);
    expect(only.query(0, 0) == 0);`,
  bipartite: `
    vector<int> colour;
    vector<vector<int>> square = {{1, 3}, {0, 2}, {1, 3}, {0, 2}};
    expect(twoColour(square, colour));
    expect(colour[0] != colour[1] && colour[1] != colour[2] && colour[0] == colour[2]);
    vector<vector<int>> triangle = {{1, 2}, {0, 2}, {0, 1}};
    expect(!twoColour(triangle, colour));
    vector<vector<int>> pieces = {{1}, {0}, {}, {4}, {3}};
    expect(twoColour(pieces, colour) && colour[2] == 0 && colour[3] != colour[4]);`,
  kmp: `
    expect(prefixFunction("aabaaab") == vector<int>({0, 1, 0, 1, 2, 2, 3}));
    expect(findAll("abababa", "aba") == vector<int>({0, 2, 4}));
    expect(findAll("aaaa", "aa") == vector<int>({0, 1, 2}));
    expect(findAll("abc", "d").empty() && findAll("abc", "").empty() && findAll("", "a").empty());`,
  'z-function': `
    expect(zFunction("aaabaab") == vector<int>({0, 2, 1, 0, 2, 1, 0}));
    expect(zFunction("abacaba") == vector<int>({0, 0, 1, 0, 3, 0, 1}));
    expect(zFunction("").empty());`,
  'rolling-hash': `
    StringHash hash("abracadabra");
    expect(hash.get(0, 3) == hash.get(7, 10));
    expect(hash.get(0, 0) == hash.get(3, 3) && hash.get(0, 0) != hash.get(1, 1));
    expect(hash.get(0, 4) != hash.get(6, 10));
    expect(hash.get(0, 10) == StringHash("abracadabra").get(0, 10));`,
  'mod-pow': `
    expect(modPow(2, 10, 1000000007LL) == 1024);
    expect(modPow(3, 0, 7) == 1 && modPow(5, 3, 1) == 0 && modPow(-2, 3, 7) == 6);
    expect(modPow(2, 1000000006LL, 1000000007LL) == 1);
    expect(modInverse(3, 7) == 5 && modInverse(2, 1000000007LL) == 500000004LL);`,
  sieve: `
    vector<int> spf = smallestPrimeFactors(100);
    vector<int> primes;
    for (int x = 2; x <= 30; x++) {
        if (spf[x] == x) primes.push_back(x);
    }
    expect(primes == vector<int>({2, 3, 5, 7, 11, 13, 17, 19, 23, 29}));
    expect(spf[91] == 7 && spf[97] == 97 && spf[100] == 2);
    expect(factorize(84, spf) == vector<int>({2, 2, 3, 7}) && factorize(1, spf).empty() && factorize(97, spf) == vector<int>({97}));`,
  'ext-gcd': `
    expect(gcdOf(48, 18) == 6 && gcdOf(7, 0) == 7 && lcmOf(4, 6) == 12);
    long long x, y;
    expect(extendedGcd(240, 46, x, y) == 2 && 240 * x + 46 * y == 2);
    expect(inverseMod(3, 11) == 4 && inverseMod(10, 17) == 12 && inverseMod(4, 8) == -1 && inverseMod(-3, 11) == 7);`,
  'ncr-mod': `
    Combinations c(1000);
    expect(c.choose(5, 2) == 10 && c.choose(10, 0) == 1 && c.choose(10, 10) == 1 && c.choose(4, 5) == 0 && c.choose(4, -1) == 0);
    expect(c.choose(52, 5) == 2598960);
    expect(c.choose(1000, 500) == 159835829);`,
  'matrix-power': `
    expect(fibonacci(0) == 0 && fibonacci(1) == 1 && fibonacci(10) == 55 && fibonacci(50) == 586268941);
    expect(fibonacci(1000000000000000000LL) == 209783453);
    Matrix diagonal = {{2, 0}, {0, 3}};
    expect(matrixPower(diagonal, 5) == (Matrix{{32, 0}, {0, 243}}));
    expect(matrixPower(diagonal, 0) == (Matrix{{1, 0}, {0, 1}}));`,
  'bit-tricks': `
    expect(submasksOf(5) == vector<int>({5, 4, 1, 0}));
    expect(submasksOf(0) == vector<int>({0}) && submasksOf(7).size() == 8);
    expect(hasBit(5, 0) && !hasBit(5, 1) && hasBit(5, 2));
    expect(lowestBit(12) == 4 && withoutLowestBit(12) == 8 && countBits(255) == 8 && withoutLowestBit(8) == 0);`,
};
// The starter is a whole program; inside the test it shares one file with the others, so its own includes are left out.
const body = (code: string) => code.split('\n').filter(line => !/^#include|^using namespace std;/.test(line)).join('\n');

test('every code template is complete and has a check', () => {
  assert.equal(new Set(builtInTemplates.map(template => template.key)).size, builtInTemplates.length, 'keys are unique');
  assert.equal(new Set(builtInTemplates.map(template => template.name.toLowerCase())).size, builtInTemplates.length, 'names are unique');
  const patternNames = new Set(builtIns.map(pattern => pattern.name));
  for (const template of builtInTemplates) {
    assert.match(template.key, /^[a-z0-9-]{2,40}$/, template.key);
    for (const field of ['summary', 'notes', 'code'] as const) assert.ok(template[field].trim(), `${template.key} has ${field}`);
    assert.ok(template.notes.split('\n').length >= 3, `${template.key} has notes`);
    assert.ok((templateGroups as readonly string[]).includes(template.group), `${template.key} is in a known group`);
    assert.ok(template.key === 'contest-starter' || (template.time && template.space), `${template.key} says what it costs`);
    for (const name of template.patterns) assert.ok(patternNames.has(name), `${template.key} points to the pattern ${name}`);
    assert.ok(checks[template.key], `${template.key} has a compile-and-run check`);
    assert.ok(!template.code.includes('\t'), `${template.key} uses spaces`);
    assert.ok(template.code.split('\n').every(line => line.length <= 140 && line === line.trimEnd()), `${template.key} has tidy lines`);
  }
  assert.deepEqual(Object.keys(checks).filter(key => !builtInTemplates.some(template => template.key === key)), [], 'no check without a template');
  // The library does not repeat what the pattern library already teaches.
  assert.deepEqual(builtInTemplates.filter(template => builtIns.some(pattern => pattern.key === template.key)), []);
});

test('the C++ code templates compile as C++11 and give the right answers', t => {
  if (spawnSync('g++', ['--version']).status !== 0) return t.skip('g++ is not installed');
  const folder = 'test-results';
  mkdirSync(folder, { recursive: true });
  const source = join(folder, 'templates.cpp');
  const binary = join(folder, process.platform === 'win32' ? 'templates.exe' : 'templates');
  const program = `#include <bits/stdc++.h>
using namespace std;
static int failures = 0;
#define expect(condition) do { if (!(condition)) { failures++; printf("FAILED %s line %d: %s\\n", current, __LINE__, #condition); } } while (0)
${builtInTemplates.map(template => `namespace ${space(template.key)} {\n${body(template.code)}\n}`).join('\n\n')}

int main() {
    const char* current = "";
${builtInTemplates.map(template => `    {\n    current = "${template.key}";\n    using namespace ${space(template.key)};${checks[template.key]}\n    }`).join('\n')}
    (void)current;
    if (!failures) printf("all code templates passed\\n");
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
    assert.match(run.stdout, /all code templates passed/);
    // The starter also has to build on its own, exactly as a member would paste it.
    const starter = join(folder, 'starter.cpp');
    writeFileSync(starter, builtInTemplates.find(template => template.key === 'contest-starter')!.code);
    try {
      const alone = spawnSync('g++', ['-std=c++11', '-Wall', '-Wextra', '-o', binary, starter], { encoding: 'utf8' });
      assert.equal(alone.status, 0, alone.stderr);
      assert.equal(spawnSync(binary, [], { encoding: 'utf8', input: '4\n10 20 30 40\n' }).stdout.trim(), '100');
    } finally {
      rmSync(starter, { force: true });
    }
  } finally {
    rmSync(source, { force: true });
    rmSync(binary, { force: true });
  }
});

test('the template library merges built-in templates with your edits, removals and your own', () => {
  const d = emptyDsa();
  assert.equal(templateLibrary(d).length, builtInTemplates.length);
  assert.ok(templateLibrary(d).every(entry => entry.origin === 'built-in' && entry.language === 'C++' && entry.key));
  d.templates.mine = { ...blankTemplate('Python'), id: 'mine', name: 'Read a grid', group: 'Setup', code: 'grid = [input() for _ in range(n)]' };
  d.templates.edit = { ...blankTemplate('Java'), id: 'edit', name: 'Fenwick (mine)', base: 'fenwick', summary: 'My own words.', patterns: ['Sliding window'] };
  d.templates.gone = { ...blankTemplate(), id: 'gone', name: 'Trie', base: 'trie', hidden: true };
  const entries = templateLibrary(d);
  assert.equal(entries.length, builtInTemplates.length - 1 + 1);
  const edited = entries.find(entry => entry.key === 'fenwick')!;
  assert.deepEqual([edited.origin, edited.name, edited.language, edited.summary], ['edited', 'Fenwick (mine)', 'Java', 'My own words.']);
  assert.equal(entries.indexOf(edited), builtInTemplates.findIndex(template => template.key === 'fenwick'), 'an edited template keeps its place');
  assert.equal(entries.some(entry => entry.key === 'trie'), false, 'a removed built-in is left out');
  assert.deepEqual(hiddenTemplates(d).map(template => template.key), ['trie']);
  assert.deepEqual([entries.at(-1)?.key, entries.at(-1)?.origin], ['mine', 'own']);
  assert.deepEqual(templatesFor(entries, ' prefix SUM ').map(entry => entry.key), ['prefix-2d', 'difference-array'], 'templates are found by the pattern they belong to');
  assert.deepEqual(templatesFor(entries, 'Sliding window').map(entry => entry.key), ['fenwick', 'monotonic-deque'], 'and your copy says which patterns it goes with');
  assert.equal(check(emptyDsa(), d).error, undefined, 'all three are valid records');
  assert.deepEqual(Object.keys(parseDsa(JSON.parse(JSON.stringify(exportDsa(d)))).templates).sort(), ['edit', 'gone', 'mine'], 'and they travel in a backup');
});

test('editing a built-in template keeps your copy, and reset or restore bring the original back', () => {
  const d = emptyDsa();
  const original = templateLibrary(d).find(entry => entry.key === 'fenwick')!;
  const draft = (patch: Partial<TemplateDraft> = {}): TemplateDraft => ({
    name: original.name, group: original.group, summary: original.summary, notes: original.notes, language: original.language, code: original.code,
    time: original.time, space: original.space, patterns: [...original.patterns], ...patch,
  });

  assert.equal(saveTemplate(d, 'fenwick', draft()), 'fenwick');
  assert.deepEqual(Object.keys(d.templates), [], 'saving without a change stores nothing');

  assert.equal(saveTemplate(d, 'fenwick', draft({ name: ' BIT ', code: 'struct BIT {};' })), 'fenwick');
  const [record] = Object.values(d.templates);
  assert.deepEqual([record.base, record.name, record.code, record.hidden], ['fenwick', 'BIT', 'struct BIT {};', false]);
  saveTemplate(d, 'fenwick', draft({ name: 'BIT', code: 'struct BIT { int n; };' }));
  assert.equal(Object.keys(d.templates).length, 1, 'a second edit updates the same record');

  removeTemplate(d, 'fenwick');
  assert.equal(templateLibrary(d).some(entry => entry.key === 'fenwick'), false);
  restoreTemplate(d, 'fenwick');
  assert.equal(templateLibrary(d).find(entry => entry.key === 'fenwick')?.code, 'struct BIT { int n; };', 'restoring brings the edits back');
  resetTemplate(d, 'fenwick');
  assert.deepEqual(Object.keys(d.templates), []);
  assert.equal(templateLibrary(d).find(entry => entry.key === 'fenwick')?.origin, 'built-in');

  // Removing an untouched built-in leaves a marker; restoring takes the marker away again.
  removeTemplate(d, 'kmp');
  assert.deepEqual(Object.values(d.templates).map(marker => [marker.base, marker.hidden]), [['kmp', true]]);
  assert.equal(check(emptyDsa(), d).error, undefined, 'the marker is a valid record');
  restoreTemplate(d, 'kmp');
  assert.deepEqual(Object.keys(d.templates), []);

  // A template of your own: created, changed, deleted.
  const key = saveTemplate(d, undefined, draft({ name: 'Read a grid', group: 'Setup', language: 'Python', code: 'grid = []', patterns: ['Graph traversal'] }));
  assert.deepEqual([d.templates[key].base, d.templates[key].name, templateLibrary(d).at(-1)?.origin], ['', 'Read a grid', 'own']);
  assert.equal(saveTemplate(d, key, draft({ name: 'Read a grid', group: 'Setup', language: 'Python', code: 'grid = [[]]', patterns: [] })), key);
  assert.equal(d.templates[key].code, 'grid = [[]]');
  removeTemplate(d, key);
  assert.equal(key in d.templates, false);
});
