// Flashcards: short questions that come back on a schedule. This file holds the starter deck that ships with StudyOS,
// the cards that can be made from your own patterns, mistakes and problems, and the numbers behind the flashcards page.
// The rules for when a card comes back live with the other revision rules in dsa.ts.
import { shift } from './study';
import { blankCard, isCardDue, type Attempt, type Card, type Dsa, type Mistake, type Problem } from './dsa';

type Starter = { key: string; front: string; back: string; topics: string[] };
const two = (...paragraphs: string[]) => paragraphs.join('\n\n');
// Facts worth knowing without thinking: what things cost, and the rules that decide whether a method applies.
export const starter: Starter[] = [
  { key: 'hash-map-cost', topics: ['Hashing'], front: 'What does a lookup in a hash map cost, on average and at worst?',
    back: two('O(1) on average. O(n) at worst, when many keys land in the same bucket.',
      'In C++, unordered_map is the hash map; map is a balanced tree with O(log n) lookups and its keys kept in order.') },
  { key: 'heap-ops', topics: ['Heap'], front: 'Binary heap: what do push, pop, reading the top, and building from n items cost?',
    back: two('Push O(log n), pop O(log n), top O(1), build O(n).', 'Building with n pushes would be O(n log n); heapify does it in O(n).') },
  { key: 'balanced-tree-ops', topics: ['Binary Search Tree'],
    front: 'An ordered set or map (a balanced search tree): what do insert, find and erase cost, and what does it give you that a hash map cannot?',
    back: two('O(log n) each.', 'The keys stay in sorted order, so you can ask for the smallest, the largest, and the first key that is not less than x (lower_bound).') },
  { key: 'sort-costs', topics: ['Sorting'], front: 'Merge sort, quicksort and heap sort: time, extra memory, and which of them is stable?',
    back: 'Merge sort: O(n log n) always, O(n) extra memory, stable.\nQuicksort: O(n log n) on average, O(n²) at worst, O(log n) stack, not stable.\nHeap sort: O(n log n) always, O(1) extra memory, not stable.' },
  { key: 'binary-search-steps', topics: ['Binary Search'], front: 'About how many steps does binary search need for a billion elements?',
    back: two('About 30, because 2^30 is just over a billion.', 'In general ⌈log₂ n⌉: every step halves what is left.') },
  { key: 'ops-per-second', topics: ['Math'],
    front: 'The limit is about one second. Which complexities are safe for n = 10^6, n = 10^5, n = 5000 and n = 20?',
    back: two('Count on roughly 10^8 simple operations a second.', 'n = 10^6: O(n) or O(n log n)\nn = 10^5: O(n log n)\nn = 5000: O(n²)\nn = 20: O(2^n × n)') },
  { key: 'dijkstra-limits', topics: ['Shortest Path', 'Graphs'], front: 'Dijkstra with a binary heap: what does it cost, and when does it give wrong answers?',
    back: two('O((V + E) log V).',
      'It is wrong when an edge has a negative weight: a node is treated as finished the first time it leaves the heap, and a negative edge found later could still improve it. Use Bellman–Ford then.') },
  { key: 'bfs-dfs-cost', topics: ['Graphs', 'BFS', 'DFS'], front: 'What do BFS and DFS cost on a graph, and which of them finds shortest paths?',
    back: two('Both O(V + E) with adjacency lists.',
      'BFS finds the fewest edges from the start in a graph without weights. DFS does not give shortest paths; it is the tool for cycles, components, topological order and backtracking.') },
  { key: 'union-find-cost', topics: ['Union Find'], front: 'Union find with path compression and union by size: what does one operation cost?',
    back: 'Amortised O(α(n)), the inverse Ackermann function. It stays below 5 for any input you will ever see, so in practice it is constant.' },
  { key: 'trie-cost', topics: ['Trie'], front: 'Trie: what does inserting or finding a word cost, and what is the price?',
    back: two('O(L) for a word of length L, however many words are stored.', 'The price is memory: up to one node per stored letter, each with a slot for every letter of the alphabet.') },
  { key: 'monotonic-linear', topics: ['Stack'], front: 'Why is a monotonic stack (or deque) O(n) overall, when it has a loop inside a loop?',
    back: 'Each element is pushed once and popped at most once, so all the pops together number at most n. The inner loop is paid for by earlier pushes: an amortised argument.' },
  { key: 'fenwick-vs-segment', topics: ['Segment Tree'], front: 'Fenwick tree or segment tree: when is each the right one?',
    back: two('Both update and query in O(log n).',
      'Fenwick tree: sums and counts. Short, fast, little memory.\nSegment tree: anything that combines, such as min, max or gcd, and with lazy propagation, updates to whole ranges.') },
  { key: 'topological-exists', topics: ['Topological Sort', 'Graphs'], front: 'When does a topological order exist, and how does Kahn’s algorithm notice that it does not?',
    back: two('Exactly when the directed graph has no cycle.',
      'Kahn’s algorithm keeps removing a node that has no incoming edges. If it stops before every node is removed, the ones left are on a cycle or behind one.') },
  { key: 'bellman-ford-facts', topics: ['Shortest Path'], front: 'Bellman–Ford: what does it cost, what can it do that Dijkstra cannot, and how does it find a negative cycle?',
    back: two('O(V × E).',
      'It handles negative edge weights. After V − 1 rounds over all edges every shortest path is settled; if one more round still improves a distance, a negative cycle can be reached.') },
  { key: 'floyd-warshall-facts', topics: ['Shortest Path'], front: 'Floyd–Warshall: what does it compute, what does it cost, and which loop goes on the outside?',
    back: two('The shortest distance between every pair of nodes, in O(V³) time and O(V²) memory.', 'The loop over the middle node k must be the outermost one.') },
  { key: 'mst-costs', topics: ['Graphs', 'Greedy'], front: 'What are the two usual ways to build a minimum spanning tree, and what does each cost?',
    back: 'Kruskal: sort the edges and add each one that joins two different components (union find). O(E log E).\nPrim: grow one tree, always taking the cheapest edge that leaves it (heap). O(E log V).' },
  { key: 'quickselect-cost', topics: ['Sorting', 'Heap'], front: 'How do you find the k-th smallest element without sorting, and what does it cost?',
    back: two('Quickselect: partition around a pivot and carry on only in the side that holds position k. O(n) on average, O(n²) at worst; a random pivot makes the worst case unlikely.',
      'A heap of size k does it in O(n log k).') },
  { key: 'recursion-depth', topics: ['Recursion', 'DFS'], front: 'A recursive DFS on a tree of 10^5 nodes crashes on some inputs. Why?',
    back: two('The recursion goes as deep as the tree is tall. A tree that is one long chain needs 10^5 nested calls and overflows the call stack.',
      'Use a stack of your own, or BFS, when the depth can be large.') },
  { key: 'mid-overflow', topics: ['Binary Search'], front: 'Why write mid = lo + (hi - lo) / 2 instead of (lo + hi) / 2?',
    back: 'lo + hi can overflow a 32-bit int when both are large. lo + (hi − lo) / 2 cannot.' },
  { key: 'long-long', topics: ['Math'], front: 'When do you need long long instead of int?',
    back: two('An int holds about ±2.1 × 10^9.',
      'Use long long when a sum or a product can pass that: adding 10^5 values of up to 10^9, multiplying two values of 10^5 or more, counting pairs, or multiplying two remainders modulo 10^9 + 7.') },
  { key: 'two-pointers-needs', topics: ['Two Pointers'], front: 'What must be true of the data for two pointers moving towards each other to work?',
    back: 'It has to be sorted, or have some other order that tells you which pointer to move: moving one of them can only raise the value you are steering, and moving the other can only lower it.' },
  { key: 'window-negative', topics: ['Sliding Window', 'Prefix Sum'],
    front: 'A sliding window for “longest subarray with sum at most K” stops working when the array has negative numbers. Why, and what replaces it?',
    back: two('Shrinking the window is supposed to make the sum smaller. With negative numbers it may make it larger, so the window no longer knows when to stop.',
      'Use prefix sums with a hash map, or a monotonic deque over the prefix sums.') },
  { key: 'exactly-k', topics: ['Sliding Window'], front: 'You can count the subarrays with at most K of something. How do you count those with exactly K?',
    back: 'exactly(K) = atMost(K) − atMost(K − 1)' },
  { key: 'knapsack-direction', topics: ['Dynamic Programming'], front: '0/1 knapsack in a one-dimensional table: in which direction do you go through the capacities, and why?',
    back: two('From high to low. Then best[c − weight] still holds the value from before this item, so the item is used at most once.',
      'Going from low to high lets an item be used again and again, which is the unbounded knapsack.') },
  { key: 'lis-tails', topics: ['Dynamic Programming', 'Binary Search'], front: 'Longest increasing subsequence in O(n log n): what does the helper array hold?',
    back: two('tails[k] is the smallest value that can end an increasing subsequence of length k + 1.',
      'For each number, binary search for the first tail that is not smaller than it and replace that tail; if there is none, append. The length of tails is the answer. Its contents are not necessarily a real subsequence.') },
  { key: 'kadane-recurrence', topics: ['Dynamic Programming', 'Arrays'], front: 'Kadane’s algorithm: what is the recurrence?',
    back: two('best ending at i = max(a[i], best ending at i − 1 + a[i])', 'Either extend the best subarray that ends just before, or start again at i. The answer is the largest of these over all i.') },
  { key: 'directed-cycle', topics: ['Graphs', 'DFS'], front: 'How does DFS detect a cycle in a directed graph?',
    back: two('Three states: not visited, on the current path, finished. An edge to a node that is on the current path is a back edge, and that means a cycle.',
      'A plain visited flag is not enough: reaching a finished node again is not a cycle.') },
  { key: 'bst-inorder', topics: ['Binary Search Tree'], front: 'What does an inorder traversal of a binary search tree give you?',
    back: two('The values in sorted order.', 'That is why “validate a BST” and “k-th smallest in a BST” are both an inorder walk.') },
  { key: 'k-largest-heap', topics: ['Heap'], front: 'For the k largest elements of a stream, do you keep a min-heap or a max-heap?',
    back: 'A min-heap of size k. Its top is the smallest of the k best so far, which is exactly the one to throw out when something larger arrives. O(n log k).' },
  { key: 'prefix-range', topics: ['Prefix Sum'], front: 'With pre[i] = the sum of the first i elements, what is the sum of a[l..r]?',
    back: two('pre[r + 1] − pre[l]', 'pre has one more entry than the array and pre[0] = 0, which is what removes the special case at the start.') },
  { key: 'subsets-permutations', topics: ['Backtracking', 'Math'], front: 'How many subsets and how many orderings do n items have, and up to what n can you try them all?',
    back: two('2^n subsets and n! orderings.', 'All subsets: up to about n = 20 (a million). All orderings: up to about n = 10 (3.6 million).') },
  { key: 'stable-sort', topics: ['Sorting'], front: 'What does it mean for a sort to be stable, and is std::sort stable?',
    back: two('Equal elements keep the order they had before.', 'std::sort is not guaranteed to be stable; std::stable_sort is. It matters when you sort by one key and then by another.') },
  { key: 'mod-rules', topics: ['Math'], front: 'Under a modulus m: how do you subtract safely, and how do you divide?',
    back: two('Subtract: ((a − b) % m + m) % m, because % can give a negative result in C++.', 'Divide: multiply by the modular inverse. For a prime m that is b^(m − 2) mod m.') },
  { key: 'bit-identities', topics: ['Bit Manipulation'], front: 'What do x & (x - 1) and x & -x do?',
    back: two('x & (x − 1) clears the lowest set bit. It is 0 exactly when x is a power of two (or 0).', 'x & −x keeps only the lowest set bit.') },
  { key: 'bfs-visited', topics: ['BFS', 'Graphs'], front: 'In BFS, when do you mark a node as visited: when it goes into the queue, or when it comes out?',
    back: two('When it goes in.', 'Marking on the way out lets the same node be queued many times, which costs time and memory and can spoil step counts.') },
  { key: 'backtracking-skeleton', topics: ['Backtracking'], front: 'What are the three steps inside a backtracking loop, and how do you avoid duplicate answers?',
    back: two('Choose, explore, un-choose.', 'For duplicates in the input: sort first, then at each depth skip a value equal to the one just tried at that same depth.') },
  { key: 'interval-greedy', topics: ['Greedy', 'Intervals'], front: 'To keep as many non-overlapping intervals as possible, what do you sort by, and why?',
    back: two('By end time, always taking the one that finishes first.', 'Finishing earliest leaves the most room for everything after it. Sorting by start or by length has counterexamples.') },
  { key: 'merge-intervals-rule', topics: ['Intervals'], front: 'Merging intervals: what do you sort by, and when do two intervals overlap?',
    back: two('Sort by start. The next interval overlaps the current one when its start is not after the current end; then the end becomes the larger of the two ends.',
      'Decide whether intervals that only touch, such as [1, 4] and [4, 5], count as overlapping.') },
  { key: 'dp-checklist', topics: ['Dynamic Programming'], front: 'Which two properties make a problem a dynamic programming problem, and which four things do you write down?',
    back: two('Overlapping subproblems and optimal substructure: the same smaller questions come up again, and the best answer is built from the best answers to them.',
      'Write down the state, the transition, the base cases and the order of filling.') },
  { key: 'answer-search', topics: ['Binary Search'], front: 'What has to be true before you can binary search on the answer?',
    back: two('The yes-or-no question “is X enough?” must be monotonic: once the answer is yes, it stays yes for every larger X (or every smaller one).',
      'Then search the range of possible answers for the point where it flips, checking each candidate in linear time.') },
];

// ---------- Making cards ----------
// A card before it is saved. `source` says what it was made from, so the same card is never made twice.
export type CardDraft = Pick<Card, 'front' | 'back' | 'deck' | 'topics' | 'source'>;
export const starterDeck = 'DSA essentials';
export const starterCards = (): CardDraft[] => starter.map(card =>
  ({ front: card.front, back: card.back, deck: starterDeck, topics: [...card.topics], source: `starter:${card.key}` }));
type PatternLike = { key: string; name: string; summary: string; cues: string; topics: string[] };
const linesOf = (text: string) => text.split('\n').map(line => line.trim()).filter(Boolean);
// One card per pattern: the signs on the front, the pattern on the back. Recognising the pattern is the hard part of most problems.
export const patternCards = (entries: PatternLike[]): CardDraft[] => entries.filter(entry => entry.cues.trim() && entry.name.trim()).map(entry => ({
  front: `Which pattern do these signs point to?\n\n${linesOf(entry.cues).map(cue => `• ${cue}`).join('\n')}`,
  back: [entry.name.trim(), entry.summary.trim()].filter(Boolean).join('\n\n'), deck: 'Patterns', topics: entry.topics.slice(0, 3), source: `pattern:${entry.key}`,
}));
export const mistakeCard = (m: Mistake): CardDraft => ({
  front: `${m.title.trim()}\n\nWhat is the right idea, and how do you catch this next time?`,
  back: [m.fix, m.avoid].map(part => part.trim()).filter(Boolean).join('\n\n'), deck: 'Mistakes', topics: m.topics.slice(0, 3), source: `mistake:${m.id}`,
});
// The back is your latest insight, or failing that the approach of the first solution that has one.
export const problemCard = (p: Problem, attempts: Attempt[]): CardDraft => ({
  front: `${p.title.trim()}\n\nWhat is the key idea?`,
  back: (attempts.find(a => a.insight.trim())?.insight ?? p.solutions.find(solution => solution.approach.trim())?.approach ?? '').trim(),
  deck: 'Problems', topics: p.topics.slice(0, 3), source: `problem:${p.id}`,
});
export const cardFrom = (d: Dsa, source: string) => source ? Object.values(d.cards).find(card => card.source === source) : undefined;
export const hasCard = (d: Dsa, source: string) => !!cardFrom(d, source);
// Where a card came from, for the link back: "pattern:two-pointers" is the pattern with that key.
export function sourceOf(card: Pick<Card, 'source'>) {
  const at = card.source.indexOf(':');
  return at < 1 ? undefined : { kind: card.source.slice(0, at), ref: card.source.slice(at + 1) };
}
// Adds the drafts that are not there yet. New cards are spread out, a few a day, so a whole deck does not land on one day.
export function addCards(d: Dsa, drafts: CardDraft[], today: string, perDay = 10, now = Date.now()) {
  const have = new Set(Object.values(d.cards).map(card => card.source).filter(Boolean));
  let added = 0;
  for (const draft of drafts) {
    if (!draft.front.trim() || (draft.source && have.has(draft.source))) continue;
    const card: Card = { ...blankCard(shift(today, Math.floor(added / Math.max(1, perDay)))), ...draft, topics: [...draft.topics], created: now + added, updated: now };
    d.cards[card.id] = card;
    if (draft.source) have.add(draft.source);
    added++;
  }
  return added;
}

// ---------- The flashcards page ----------
export const deckOf = (card: Pick<Card, 'deck'>) => card.deck.trim() || 'General';
const isNew = (card: Card) => card.revision.on && !card.revision.history.length;
// Every deck with how much of it is waiting, the ones with cards due first.
export function deckList(d: Dsa, today: string) {
  const decks = new Map<string, { name: string; total: number; due: number; fresh: number }>();
  for (const card of Object.values(d.cards)) {
    const name = deckOf(card);
    const deck = decks.get(name.toLowerCase()) ?? { name, total: 0, due: 0, fresh: 0 };
    deck.total++;
    if (isCardDue(card, today)) deck.due++;
    if (isNew(card)) deck.fresh++;
    decks.set(name.toLowerCase(), deck);
  }
  return [...decks.values()].sort((a, b) => Number(b.due > 0) - Number(a.due > 0) || a.name.localeCompare(b.name));
}
// `fresh` cards have never been reviewed; `retention` is the share of the last 30 days' reviews rated Good or Easy.
export function cardStats(d: Dsa, today: string) {
  const cards = Object.values(d.cards);
  const from = shift(today, -29);
  const recent = cards.flatMap(card => card.revision.history.filter(h => h.date >= from && h.date <= today));
  return {
    total: cards.length, due: cards.filter(card => isCardDue(card, today)).length, fresh: cards.filter(isNew).length,
    paused: cards.filter(card => !card.revision.on).length,
    today: cards.reduce((n, card) => n + card.revision.history.filter(h => h.date === today).length, 0),
    retention: recent.length ? recent.filter(h => h.rating === 'Good' || h.rating === 'Easy').length / recent.length : null,
    // Cards coming up on each of the next 14 days; the first entry is everything due by today.
    load: Array.from({ length: 14 }, (_, i) => {
      const date = shift(today, i);
      return cards.filter(card => card.revision.on && (i ? card.revision.due === date : isCardDue(card, today))).length;
    }),
  };
}
