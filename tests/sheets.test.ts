import assert from 'node:assert/strict';
import test from 'node:test';
import { produce } from 'immer';
import { blankProblem, blankSheet, check, emptyDsa, exportDsa, parseDsa, settingsOf, topicIdeas, type Dsa, type Problem } from '../lib/dsa';
import { builtIns } from '../lib/dsa-patterns';
import {
  allSheets, builtInSheets, finder, follow, isFollowing, linkKey, looseLists, nextOnSheets, parseSheet, sheetFromLabel, sheetProgress, sheetText,
  solveItem, trackItems, type Sheet,
} from '../lib/dsa-sheets';
import { builtInTemplates } from '../lib/dsa-templates';

const today = '2026-03-11';
const roadmap = builtInSheets.find(sheet => sheet.key === 'roadmap')!;
const blind = builtInSheets.find(sheet => sheet.key === 'blind-75')!;
const problem = (d: Dsa, id: string, patch: Partial<Problem>) => {
  d.problems[id] = { ...blankProblem(settingsOf(d), 1000 + Object.keys(d.problems).length), id, title: id, ...patch };
  return d.problems[id];
};
const picks = (sheet: Sheet, section = 0) => sheet.sections[section].items.map(item => ({ section: sheet.sections[section], item }));

test('the built-in lists are complete and point at real patterns, templates and topics', () => {
  assert.deepEqual(builtInSheets.map(sheet => [sheet.key, sheet.kind, sheet.origin]), [['roadmap', 'roadmap', 'built-in'], ['blind-75', 'sheet', 'built-in']]);
  const patterns = new Set(builtIns.map(pattern => pattern.name));
  const templates = new Set(builtInTemplates.map(template => template.key));
  for (const sheet of builtInSheets) {
    assert.ok(sheet.about.trim() && sheet.sections.length > 5, sheet.key);
    const items = sheet.sections.flatMap(section => section.items);
    assert.equal(new Set(items.map(item => item.url)).size, items.length, `${sheet.key} lists no problem twice`);
    assert.equal(new Set(items.map(item => item.title.toLowerCase())).size, items.length);
    for (const item of items) {
      assert.match(item.url, /^https:\/\/leetcode\.com\/problems\/[a-z0-9-]+\/$/, item.title);
      assert.ok(['Easy', 'Medium', 'Hard'].includes(item.difficulty) && /^\d+$/.test(item.number ?? ''), item.title);
      for (const name of item.patterns ?? []) assert.ok(patterns.has(name), `${item.title} is filed under the pattern ${name}`);
      for (const topic of item.topics ?? []) assert.ok(topicIdeas.includes(topic), `${item.title}: ${topic}`);
    }
    for (const section of sheet.sections) {
      assert.ok(section.name.trim() && section.items.length > 0, section.name);
      assert.ok(section.topics?.length && section.topics.every(topic => topicIdeas.includes(topic)), `${section.name} has topics`);
      for (const name of section.patterns ?? []) assert.ok(patterns.has(name), `${section.name} points to the pattern ${name}`);
      for (const key of section.templates ?? []) assert.ok(templates.has(key), `${section.name} points to the template ${key}`);
    }
  }
  assert.equal(blind.sections.flatMap(section => section.items).length, 75);
  assert.equal(blind.sections.flatMap(section => section.items).filter(item => item.paid).length, 6);
  assert.equal(roadmap.sections.length, 16);
  assert.equal(roadmap.sections.flatMap(section => section.items).some(item => item.paid), false, 'the roadmap needs no paid account');
  for (const stage of roadmap.sections) {
    assert.ok(stage.goal?.trim() && stage.learn?.length === 3, `${stage.name} says what to learn`);
    const levels = stage.items.map(item => ['Easy', 'Medium', 'Hard'].indexOf(item.difficulty));
    assert.deepEqual(levels, [...levels].sort((a, b) => a - b), `${stage.name} rises in difficulty`);
  }
  // Every pattern in the library is reached somewhere on the roadmap.
  const reached = new Set(roadmap.sections.flatMap(stage => [...(stage.patterns ?? []), ...stage.items.flatMap(item => item.patterns ?? [])]));
  assert.deepEqual(builtIns.map(pattern => pattern.name).filter(name => !reached.has(name)), []);
});

test('a list item finds its problem in the tracker by link, then by name, and progress follows the tracker', () => {
  const d = emptyDsa();
  assert.equal(linkKey('https://www.LeetCode.com/problems/Two-Sum/description/?envType=study-plan'), 'leetcode.com/problems/two-sum');
  assert.equal(linkKey('https://leetcode.com/problems/two-sum'), linkKey('https://leetcode.com/problems/two-sum/solutions/123/x/'));
  assert.equal(linkKey('not a link'), '');
  problem(d, 'a', { title: 'My two sum', url: 'https://www.leetcode.com/problems/two-sum/description/', status: 'Solved' });
  problem(d, 'b', { title: '  valid ANAGRAM ', url: 'https://www.geeksforgeeks.org/problems/anagram/1', status: 'Mastered' });
  problem(d, 'c', { title: 'Contains Duplicate', status: 'Needs Revision' });
  problem(d, 'e', { title: 'Something else', status: 'Solved' });
  const find = finder(Object.values(d.problems));
  const first = roadmap.sections[0];
  assert.deepEqual(first.items.slice(0, 4).map(item => find(item)?.id), ['c', 'b', 'a', undefined]);
  const progress = sheetProgress(roadmap, find);
  assert.deepEqual([progress.total, progress.tracked, progress.solved], [117, 3, 2], 'needs revision is tracked but not done');
  assert.deepEqual([progress.stage, progress.next?.item.title, progress.next?.problem?.id], [0, 'Contains Duplicate', 'c']);
  assert.deepEqual([progress.sections[0].solved, progress.sections[0].rows.length, progress.sections[1].solved], [2, 8, 0]);

  // A list with everything solved has no next step.
  const done = emptyDsa();
  blind.sections.flatMap(section => section.items).forEach((item, i) => problem(done, `p${i}`, { title: item.title, status: i % 2 ? 'Solved' : 'Mastered' }));
  const finishedList = sheetProgress(blind, finder(Object.values(done.problems)));
  assert.deepEqual([finishedList.solved, finishedList.stage, finishedList.next], [75, -1, undefined]);
});

test('adding a list’s problems to the tracker files them properly, never twice, and follows the list', () => {
  const start = emptyDsa();
  problem(start, 'mine', { title: 'two sum', status: 'Attempting', topics: ['Array'] });
  let result = { ids: [] as string[], added: 0 };
  const d = produce(start, draft => { result = trackItems(draft, roadmap, picks(roadmap), 5000); });
  assert.equal(result.added, 7);
  assert.equal(result.ids[2], 'mine', 'the problem already in the tracker is used, not copied');
  assert.equal(Object.keys(d.problems).length, 8);
  const added = d.problems[result.ids[4]];
  assert.deepEqual([added.title, added.url, added.platform, added.number, added.difficulty, added.status, added.sheet],
    ['Top K Frequent Elements', 'https://leetcode.com/problems/top-k-frequent-elements/', 'LeetCode', '347', 'Medium', 'Unattempted', 'DSA roadmap']);
  assert.deepEqual([added.topics, added.patterns, added.revision.on], [['Arrays', 'Hashing'], ['Top K elements'], false]);
  assert.deepEqual([d.problems.mine.sheet, d.problems.mine.status], ['', 'Attempting'], 'an existing problem is left as it was');
  assert.ok(d.problems[result.ids[0]].created > d.problems[result.ids[7]].created, 'sorted by date added, the list keeps its order');
  assert.equal(isFollowing(d, 'roadmap'), true);
  assert.equal(check(start, d).error, undefined, 'every new problem is a valid record');
  const again = produce(d, draft => { result = trackItems(draft, roadmap, picks(roadmap)); });
  assert.deepEqual([result.added, Object.keys(again.problems).length], [0, 8]);

  // An item with its own topics keeps them.
  const interval = roadmap.sections[12].items.find(item => item.title === 'Merge Intervals')!;
  const more = produce(again, draft => { trackItems(draft, roadmap, [{ section: roadmap.sections[12], item: interval }]); });
  const named = (in_: Dsa, title: string) => Object.values(in_.problems).find(p => p.title === title)!;
  assert.deepEqual([named(more, 'Merge Intervals').topics, named(more, 'Merge Intervals').patterns], [['Intervals'], ['Merge intervals']]);

  // A list of your own: a section name you already use as a topic becomes the topic, spelled your way.
  const mine = emptyDsa();
  problem(mine, 'x', { title: 'X', topics: ['Array'] });
  const own: Sheet = { key: 'own', name: 'My list', kind: 'sheet', origin: 'own', about: '', sections: [
    { name: 'ARRAYS', items: [{ title: 'Rotate Array', url: '', difficulty: '' }, { title: 'rotate array', url: '', difficulty: 'Hard' }] },
    { name: 'Day 3', items: [{ title: 'Some Problem', url: 'https://codeforces.com/problemset/problem/4/A', difficulty: 'Easy' }] },
  ] };
  const listed = produce(mine, draft => { result = trackItems(draft, own, [...picks(own, 0), ...picks(own, 1)]); });
  assert.equal(result.added, 2, 'the same problem listed twice is added once');
  assert.deepEqual([named(listed, 'Rotate Array').topics, named(listed, 'Rotate Array').difficulty, named(listed, 'Rotate Array').platform, named(listed, 'Rotate Array').sheet],
    [['Array'], 'Medium', '', 'My list']);
  assert.deepEqual([named(listed, 'Some Problem').topics, named(listed, 'Some Problem').platform, named(listed, 'Some Problem').difficulty], [[], 'Codeforces', 'Easy']);
  assert.deepEqual(settingsOf(listed).following, ['own']);
  assert.equal(check(mine, listed).error, undefined);
});

test('ticking an item marks its problem solved and starts its revision', () => {
  const start = emptyDsa();
  problem(start, 'mine', { title: 'Valid Anagram', status: 'Stuck' });
  const first = roadmap.sections[0];
  let fresh = '';
  const d = produce(start, draft => {
    solveItem(draft, roadmap, { section: first, item: first.items[1] }, today);
    fresh = solveItem(draft, roadmap, { section: first, item: first.items[0] }, today);
  });
  assert.deepEqual([d.problems.mine.status, d.problems.mine.solved, d.problems.mine.revision.on], ['Solved', today, true]);
  assert.deepEqual([d.problems[fresh].title, d.problems[fresh].status, d.problems[fresh].solved, d.problems[fresh].revision.due], ['Contains Duplicate', 'Solved', today, '2026-03-12']);
  assert.equal(Object.keys(d.attempts).length, 0, 'no attempt is invented');
  const progress = sheetProgress(roadmap, finder(Object.values(d.problems)));
  assert.deepEqual([progress.solved, progress.next?.item.title], [2, 'Two Sum']);
  assert.equal(check(start, d).error, undefined);
});

test('a pasted list is read whatever shape it has, and reads back the same', () => {
  const sections = parseSheet(`
Two Sum
1. Valid Anagram - Easy
- [Group Anagrams](https://leetcode.com/problems/group-anagrams/) (Medium)
* [x] https://leetcode.com/problems/top-k-frequent-elements/

## Day 2: Windows
3\tLongest Substring Without Repeating Characters\thttps://leetcode.com/problems/longest-substring-without-repeating-characters/\tMedium
132 Pattern | https://leetcode.com/problems/132-pattern/ | medium
The Hard Way, hard
https://codeforces.com/problemset/problem/4/A
Graphs:
• Clone Graph · https://leetcode.com/problems/clone-graph/.
#Empty section
`);
  assert.deepEqual(sections.map(section => [section.name, section.items.length]), [['', 4], ['Day 2: Windows', 4], ['Graphs', 1]]);
  assert.deepEqual(sections[0].items, [
    { title: 'Two Sum', url: '', difficulty: '' },
    { title: 'Valid Anagram', url: '', difficulty: 'Easy' },
    { title: 'Group Anagrams', url: 'https://leetcode.com/problems/group-anagrams/', difficulty: 'Medium' },
    { title: 'Top K Frequent Elements', url: 'https://leetcode.com/problems/top-k-frequent-elements/', difficulty: '' },
  ]);
  assert.deepEqual(sections[1].items, [
    { title: 'Longest Substring Without Repeating Characters', url: 'https://leetcode.com/problems/longest-substring-without-repeating-characters/', difficulty: 'Medium' },
    { title: '132 Pattern', url: 'https://leetcode.com/problems/132-pattern/', difficulty: 'Medium' },
    { title: 'The Hard Way', url: '', difficulty: 'Hard' },
    { title: 'codeforces.com/problemset/problem/4/A', url: 'https://codeforces.com/problemset/problem/4/A', difficulty: '' },
  ]);
  assert.deepEqual(sections[2].items, [{ title: 'Clone Graph', url: 'https://leetcode.com/problems/clone-graph/', difficulty: '' }]);
  assert.deepEqual(parseSheet(sheetText(sections)), sections, 'the text form reads back to the same list');
  assert.deepEqual(parseSheet('  \n# Only a heading\n'), []);
  const record = { ...blankSheet(), name: 'Pasted', sections };
  const d = { ...emptyDsa(), sheets: { [record.id]: record } };
  assert.equal(check(emptyDsa(), d).error, undefined, 'what was read is a valid record');
  assert.deepEqual(parseDsa(JSON.parse(JSON.stringify(exportDsa(d)))).sheets[record.id], record, 'and it travels in a backup');
  assert.match(check(emptyDsa(), { ...d, sheets: { x: { ...record, id: 'x', name: ' ' } } }).error ?? '', /name/);
});

test('your own lists sit beside the built-in ones, and sheet names typed on problems can become a list', () => {
  const d = emptyDsa();
  problem(d, 'a', { title: 'Two Sum', sheet: 'Blind 75', status: 'Solved' });
  problem(d, 'b', { title: 'LRU Cache', sheet: ' Striver A2Z ', status: 'Solved', url: 'https://leetcode.com/problems/lru-cache/', difficulty: 'Hard' });
  problem(d, 'c', { title: 'Aggressive Cows', sheet: 'striver a2z' });
  problem(d, 'e', { title: 'Loose', sheet: '' });
  d.sheets.old = { ...blankSheet(), id: 'old', name: 'Older list', created: 10 };
  d.sheets.new = { ...blankSheet(), id: 'new', name: 'Newer list', created: 20 };
  assert.deepEqual(allSheets(d).map(sheet => [sheet.key, sheet.origin]), [['roadmap', 'built-in'], ['blind-75', 'built-in'], ['new', 'own'], ['old', 'own']]);
  assert.deepEqual(looseLists(d, allSheets(d)), [{ name: 'Striver A2Z', total: 2, solved: 1 }], 'a name that a list answers to is not loose');
  const made = sheetFromLabel(d, 'STRIVER A2Z', 99);
  assert.deepEqual([made.name, made.created, made.sections.length], ['STRIVER A2Z', 99, 1]);
  assert.deepEqual(made.sections[0].items, [
    { title: 'LRU Cache', url: 'https://leetcode.com/problems/lru-cache/', difficulty: 'Hard' }, { title: 'Aggressive Cows', url: '', difficulty: 'Medium' },
  ]);
  d.sheets[made.id] = made;
  assert.equal(check(emptyDsa(), d).error, undefined);
  assert.deepEqual(looseLists(d, allSheets(d)), []);
  const progress = sheetProgress(allSheets(d).find(sheet => sheet.key === made.id)!, finder(Object.values(d.problems)));
  assert.deepEqual([progress.total, progress.tracked, progress.solved, progress.next?.problem?.id], [2, 2, 1, 'c']);
});

test('the overview follows the list you touched last', () => {
  const d = emptyDsa();
  assert.equal(nextOnSheets(d), undefined, 'nothing is suggested until you follow a list');
  problem(d, 'a', { title: 'Contains Duplicate', status: 'Solved', updated: 500 });
  problem(d, 'b', { title: 'Best Time to Buy and Sell Stock', status: 'Attempting', updated: 900 });
  follow(d, 'roadmap');
  assert.deepEqual([nextOnSheets(d)?.sheet.key, nextOnSheets(d)?.progress.next?.item.title], ['roadmap', 'Valid Anagram']);
  follow(d, 'blind-75');
  assert.deepEqual(settingsOf(d).following, ['blind-75', 'roadmap']);
  // Both lists contain the stock problem, touched last; the tie goes to the list followed most recently.
  assert.deepEqual([nextOnSheets(d)?.sheet.key, nextOnSheets(d)?.progress.next?.item.title], ['blind-75', 'Two Sum']);
  problem(d, 'c', { title: 'Subarray Sum Equals K', status: 'Stuck', updated: 2000 });
  assert.equal(nextOnSheets(d)?.sheet.key, 'roadmap', 'only the roadmap has the problem touched last');
  problem(d, 'e', { title: 'Valid Anagram', status: 'Attempting', updated: 100 });
  assert.equal(nextOnSheets(d)?.progress.next?.problem?.id, 'e', 'the next step can be a problem you already started');
  follow(d, 'roadmap', false);
  assert.deepEqual([isFollowing(d, 'roadmap'), nextOnSheets(d)?.sheet.key], [false, 'blind-75']);
  follow(d, 'gone');
  assert.equal(nextOnSheets(d)?.sheet.key, 'blind-75', 'a followed list that no longer exists is ignored');
  assert.equal(check(emptyDsa(), d).error, undefined);
});
