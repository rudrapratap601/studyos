// Roadmaps and sheets: ordered lists of problems to work through. A roadmap also says what to learn at each stage.
// Progress is never stored with a list. Every item is looked up in the tracker, by its link or failing that by its name,
// so a problem has one status wherever it appears. The LeetCode names, numbers and difficulties below were read from LeetCode itself.
import { difficulties } from './study';
import {
  blankProblem, blankSheet, editSettings, readProblemUrl, setStatus, settingsOf, tally, topicIdeas,
  type Difficulty, type Dsa, type Problem, type SheetRecord,
} from './dsa';

// `number`, `paid` (needs a paid account), and the patterns and topics a problem is filed under when it joins the tracker.
export type SheetItem = { title: string; url: string; difficulty: Difficulty | ''; number?: string; paid?: boolean; patterns?: string[]; topics?: string[] };
// A roadmap stage also says what to learn, and names the patterns and (by key) the templates that go with it.
export type SheetSection = { name: string; items: SheetItem[]; goal?: string; learn?: string[]; patterns?: string[]; templates?: string[]; topics?: string[] };
export type Sheet = {
  key: string; name: string; kind: 'roadmap' | 'sheet'; origin: 'built-in' | 'own'; about: string; sections: SheetSection[]; record?: SheetRecord;
};

const E = 'Easy', M = 'Medium', H = 'Hard';
// A LeetCode problem: its name, the last part of its address, its difficulty and its number.
const lc = (title: string, slug: string, difficulty: Difficulty, number: number, patterns: string[] = [], extra: Partial<SheetItem> = {}): SheetItem =>
  ({ title, url: `https://leetcode.com/problems/${slug}/`, difficulty, number: String(number), patterns, ...extra });

export const builtInSheets: Sheet[] = [
  {
    key: 'roadmap', name: 'DSA roadmap', kind: 'roadmap', origin: 'built-in',
    about: 'Sixteen stages in the order they build on each other, from arrays to dynamic programming. Each stage says what to learn, points to the patterns and templates that go with it, and gives problems in rising difficulty.',
    sections: [
      {
        name: 'Arrays and hashing', topics: ['Arrays', 'Hashing'], patterns: ['Hash map lookup', 'Prefix sum'], templates: ['prefix-2d', 'difference-array'],
        goal: 'Count, look up and group in one pass instead of comparing every pair.',
        learn: [
          'A hash map or set answers “have I seen this?” in O(1) on average, for O(n) extra memory',
          'Sorting first costs O(n log n) and often makes the rest simple',
          'A prefix sum turns any range sum into one subtraction',
        ],
        items: [
          lc('Contains Duplicate', 'contains-duplicate', E, 217, ['Hash map lookup']),
          lc('Valid Anagram', 'valid-anagram', E, 242, ['Hash map lookup']),
          lc('Two Sum', 'two-sum', E, 1, ['Hash map lookup']),
          lc('Group Anagrams', 'group-anagrams', M, 49, ['Hash map lookup']),
          lc('Top K Frequent Elements', 'top-k-frequent-elements', M, 347, ['Top K elements']),
          lc('Product of Array Except Self', 'product-of-array-except-self', M, 238, ['Prefix sum']),
          lc('Subarray Sum Equals K', 'subarray-sum-equals-k', M, 560, ['Prefix sum']),
          lc('Longest Consecutive Sequence', 'longest-consecutive-sequence', M, 128, ['Hash map lookup']),
        ],
      },
      {
        name: 'Two pointers', topics: ['Two Pointers'], patterns: ['Two pointers'], templates: [],
        goal: 'Walk two indices through the data so that each element is looked at once.',
        learn: [
          'Decide what each pointer means before you write the loop',
          'On sorted data, moving the left pointer makes a sum larger and moving the right one makes it smaller',
          'A reader and a writer moving the same way rearrange an array in place',
        ],
        items: [
          lc('Valid Palindrome', 'valid-palindrome', E, 125, ['Two pointers']),
          lc('Remove Duplicates from Sorted Array', 'remove-duplicates-from-sorted-array', E, 26, ['Two pointers']),
          lc('Two Sum II - Input Array Is Sorted', 'two-sum-ii-input-array-is-sorted', M, 167, ['Two pointers']),
          lc('3Sum', '3sum', M, 15, ['Two pointers']),
          lc('Container With Most Water', 'container-with-most-water', M, 11, ['Two pointers']),
          lc('Trapping Rain Water', 'trapping-rain-water', H, 42, ['Two pointers']),
        ],
      },
      {
        name: 'Sliding window', topics: ['Sliding Window'], patterns: ['Sliding window'], templates: ['monotonic-deque'],
        goal: 'Keep a running summary of a contiguous range instead of working it out again each time.',
        learn: [
          'Grow the window on the right; shrink it from the left while it breaks the rule',
          'Record the answer only while the window is valid',
          'With negative numbers a sum no longer shrinks predictably: use prefix sums and a hash map',
        ],
        items: [
          lc('Best Time to Buy and Sell Stock', 'best-time-to-buy-and-sell-stock', E, 121),
          lc('Maximum Average Subarray I', 'maximum-average-subarray-i', E, 643, ['Sliding window']),
          lc('Longest Substring Without Repeating Characters', 'longest-substring-without-repeating-characters', M, 3, ['Sliding window']),
          lc('Longest Repeating Character Replacement', 'longest-repeating-character-replacement', M, 424, ['Sliding window']),
          lc('Permutation in String', 'permutation-in-string', M, 567, ['Sliding window']),
          lc('Minimum Size Subarray Sum', 'minimum-size-subarray-sum', M, 209, ['Sliding window']),
          lc('Sliding Window Maximum', 'sliding-window-maximum', H, 239, ['Sliding window']),
          lc('Minimum Window Substring', 'minimum-window-substring', H, 76, ['Sliding window']),
        ],
      },
      {
        name: 'Stack', topics: ['Stack'], patterns: ['Monotonic stack'], templates: [],
        goal: 'Use last-in, first-out order to match pairs and to find the next greater or smaller element.',
        learn: [
          'A stack remembers what is still waiting for its partner',
          'A monotonic stack keeps only the elements that can still be an answer, so each one is pushed and popped once',
          'Store indices rather than values when distances matter',
        ],
        items: [
          lc('Valid Parentheses', 'valid-parentheses', E, 20),
          lc('Min Stack', 'min-stack', M, 155),
          lc('Evaluate Reverse Polish Notation', 'evaluate-reverse-polish-notation', M, 150),
          lc('Daily Temperatures', 'daily-temperatures', M, 739, ['Monotonic stack']),
          lc('Next Greater Element II', 'next-greater-element-ii', M, 503, ['Monotonic stack']),
          lc('Largest Rectangle in Histogram', 'largest-rectangle-in-histogram', H, 84, ['Monotonic stack']),
        ],
      },
      {
        name: 'Binary search', topics: ['Binary Search'], patterns: ['Binary search', 'Binary search on answer'], templates: [],
        goal: 'Halve the search space, whether it is an array or the range of possible answers.',
        learn: [
          'Pick one loop form and keep its updates: lo <= hi with mid ± 1, or lo < hi with hi = mid',
          'Write the middle as lo + (hi - lo) / 2',
          'If “is X enough?” flips from no to yes exactly once, you can binary search for X',
        ],
        items: [
          lc('Binary Search', 'binary-search', E, 704, ['Binary search']),
          lc('Search Insert Position', 'search-insert-position', E, 35, ['Binary search']),
          lc('Search a 2D Matrix', 'search-a-2d-matrix', M, 74, ['Binary search']),
          lc('Find First and Last Position of Element in Sorted Array', 'find-first-and-last-position-of-element-in-sorted-array', M, 34, ['Binary search']),
          lc('Search in Rotated Sorted Array', 'search-in-rotated-sorted-array', M, 33, ['Binary search']),
          lc('Find Minimum in Rotated Sorted Array', 'find-minimum-in-rotated-sorted-array', M, 153, ['Binary search']),
          lc('Koko Eating Bananas', 'koko-eating-bananas', M, 875, ['Binary search on answer']),
          lc('Capacity To Ship Packages Within D Days', 'capacity-to-ship-packages-within-d-days', M, 1011, ['Binary search on answer']),
        ],
      },
      {
        name: 'Linked list', topics: ['Linked List'], patterns: ['Fast and slow pointers', 'In-place reversal'], templates: ['lru-cache'],
        goal: 'Rewire pointers without losing the rest of the list.',
        learn: [
          'A dummy head removes the special case for the first node',
          'Save the next pointer before you overwrite it',
          'Fast and slow pointers find the middle and detect a cycle with no extra memory',
        ],
        items: [
          lc('Reverse Linked List', 'reverse-linked-list', E, 206, ['In-place reversal']),
          lc('Merge Two Sorted Lists', 'merge-two-sorted-lists', E, 21),
          lc('Linked List Cycle', 'linked-list-cycle', E, 141, ['Fast and slow pointers']),
          lc('Middle of the Linked List', 'middle-of-the-linked-list', E, 876, ['Fast and slow pointers']),
          lc('Remove Nth Node From End of List', 'remove-nth-node-from-end-of-list', M, 19, ['Two pointers']),
          lc('Reorder List', 'reorder-list', M, 143, ['Fast and slow pointers', 'In-place reversal']),
          lc('LRU Cache', 'lru-cache', M, 146),
          lc('Merge k Sorted Lists', 'merge-k-sorted-lists', H, 23, ['Top K elements']),
        ],
      },
      {
        name: 'Trees', topics: ['Binary Tree'], patterns: ['Tree DFS', 'Tree BFS'], templates: ['lca'],
        goal: 'Think recursively: answer for a node from the answers of its children.',
        learn: [
          'Depth-first search hands a value up from each subtree; breadth-first search goes level by level',
          'An inorder walk of a binary search tree visits the values in sorted order',
          'Say what the recursive function returns before you write it',
        ],
        items: [
          lc('Invert Binary Tree', 'invert-binary-tree', E, 226, ['Tree DFS']),
          lc('Maximum Depth of Binary Tree', 'maximum-depth-of-binary-tree', E, 104, ['Tree DFS']),
          lc('Diameter of Binary Tree', 'diameter-of-binary-tree', E, 543, ['Tree DFS']),
          lc('Same Tree', 'same-tree', E, 100, ['Tree DFS']),
          lc('Binary Tree Level Order Traversal', 'binary-tree-level-order-traversal', M, 102, ['Tree BFS']),
          lc('Validate Binary Search Tree', 'validate-binary-search-tree', M, 98, ['Tree DFS']),
          lc('Lowest Common Ancestor of a Binary Search Tree', 'lowest-common-ancestor-of-a-binary-search-tree', M, 235),
          lc('Kth Smallest Element in a BST', 'kth-smallest-element-in-a-bst', M, 230, ['Tree DFS']),
          lc('Construct Binary Tree from Preorder and Inorder Traversal', 'construct-binary-tree-from-preorder-and-inorder-traversal', M, 105, ['Tree DFS']),
          lc('Binary Tree Maximum Path Sum', 'binary-tree-maximum-path-sum', H, 124, ['Tree DFS']),
        ],
      },
      {
        name: 'Heaps', topics: ['Heap'], patterns: ['Top K elements'], templates: ['custom-heap', 'quickselect'],
        goal: 'Keep the best few elements at hand without sorting everything.',
        learn: [
          'Push and pop cost O(log n); reading the top is O(1)',
          'For the k largest, keep a min-heap of size k and drop the smallest',
          'Two heaps, one for each half of the numbers, keep a running median',
        ],
        items: [
          lc('Kth Largest Element in a Stream', 'kth-largest-element-in-a-stream', E, 703, ['Top K elements']),
          lc('Last Stone Weight', 'last-stone-weight', E, 1046),
          lc('Kth Largest Element in an Array', 'kth-largest-element-in-an-array', M, 215, ['Top K elements']),
          lc('K Closest Points to Origin', 'k-closest-points-to-origin', M, 973, ['Top K elements']),
          lc('Task Scheduler', 'task-scheduler', M, 621, ['Greedy choice']),
          lc('Find Median from Data Stream', 'find-median-from-data-stream', H, 295),
        ],
      },
      {
        name: 'Backtracking', topics: ['Backtracking'], patterns: ['Backtracking'], templates: ['bit-tricks'],
        goal: 'Build an answer one choice at a time, and undo a choice that cannot work.',
        learn: [
          'Choose, explore, un-choose: the undo is what makes it backtracking',
          'Prune as early as you can; that is where the speed comes from',
          'To avoid duplicate answers, sort first and skip equal choices at the same depth',
        ],
        items: [
          lc('Subsets', 'subsets', M, 78, ['Backtracking']),
          lc('Permutations', 'permutations', M, 46, ['Backtracking']),
          lc('Combination Sum', 'combination-sum', M, 39, ['Backtracking']),
          lc('Subsets II', 'subsets-ii', M, 90, ['Backtracking']),
          lc('Word Search', 'word-search', M, 79, ['Backtracking']),
          lc('Palindrome Partitioning', 'palindrome-partitioning', M, 131, ['Backtracking']),
          lc('N-Queens', 'n-queens', H, 51, ['Backtracking']),
        ],
      },
      {
        name: 'Tries', topics: ['Trie'], patterns: [], templates: ['trie'],
        goal: 'Store words by their prefixes, so a lookup depends on the length of the word and not on how many words there are.',
        learn: [
          'Each node is one letter; a flag marks where a word ends',
          'A search with wildcards becomes a depth-first search over the children',
          'A trie together with backtracking searches a grid for many words at once',
        ],
        items: [
          lc('Implement Trie (Prefix Tree)', 'implement-trie-prefix-tree', M, 208),
          lc('Design Add and Search Words Data Structure', 'design-add-and-search-words-data-structure', M, 211),
          lc('Word Search II', 'word-search-ii', H, 212, ['Backtracking']),
        ],
      },
      {
        name: 'Graphs', topics: ['Graphs'], patterns: ['Graph traversal', 'Topological sort', 'Union find'], templates: ['bipartite'],
        goal: 'See the nodes and edges in a problem, then visit them without going anywhere twice.',
        learn: [
          'Breadth-first search finds the fewest steps in a graph without weights',
          'Mark a node as visited when you add it to the queue, not when you take it out',
          'An order for tasks with prerequisites is a topological sort; “are these two connected?” is union find',
        ],
        items: [
          lc('Number of Islands', 'number-of-islands', M, 200, ['Graph traversal']),
          lc('Max Area of Island', 'max-area-of-island', M, 695, ['Graph traversal']),
          lc('Clone Graph', 'clone-graph', M, 133, ['Graph traversal']),
          lc('Rotting Oranges', 'rotting-oranges', M, 994, ['Graph traversal']),
          lc('Pacific Atlantic Water Flow', 'pacific-atlantic-water-flow', M, 417, ['Graph traversal']),
          lc('Course Schedule', 'course-schedule', M, 207, ['Topological sort']),
          lc('Course Schedule II', 'course-schedule-ii', M, 210, ['Topological sort']),
          lc('Number of Provinces', 'number-of-provinces', M, 547, ['Union find']),
          lc('Redundant Connection', 'redundant-connection', M, 684, ['Union find']),
        ],
      },
      {
        name: 'Shortest paths and spanning trees', topics: ['Graphs', 'Shortest Path'], patterns: ['Shortest path (Dijkstra)', 'Union find'], templates: ['bellman-ford', 'floyd-warshall', 'kruskal'],
        goal: 'Put weights on the edges: the cheapest route, and the cheapest way to connect everything.',
        learn: [
          'Dijkstra needs every weight to be zero or more; with negative edges use Bellman–Ford',
          'Skip a heap entry that is worse than the distance already recorded for its node',
          'A minimum spanning tree takes the cheapest edges that do not close a cycle',
        ],
        items: [
          lc('Network Delay Time', 'network-delay-time', M, 743, ['Shortest path (Dijkstra)']),
          lc('Path With Minimum Effort', 'path-with-minimum-effort', M, 1631, ['Shortest path (Dijkstra)']),
          lc('Cheapest Flights Within K Stops', 'cheapest-flights-within-k-stops', M, 787),
          lc('Min Cost to Connect All Points', 'min-cost-to-connect-all-points', M, 1584),
          lc('Swim in Rising Water', 'swim-in-rising-water', H, 778, ['Shortest path (Dijkstra)']),
          lc('Word Ladder', 'word-ladder', H, 127, ['Graph traversal']),
        ],
      },
      {
        name: 'Greedy and intervals', topics: ['Greedy'], patterns: ['Greedy choice', 'Merge intervals', 'Kadane'], templates: [],
        goal: 'Take the choice that looks best right now, once you can argue that it never hurts later.',
        learn: [
          'A greedy rule needs a reason: show that swapping any other choice for yours cannot make things worse',
          'For intervals, sort first: by start to merge them, by end to keep as many as possible',
          'If you can find a counterexample, the problem wants dynamic programming',
        ],
        items: [
          lc('Maximum Subarray', 'maximum-subarray', M, 53, ['Kadane'], { topics: ['Arrays'] }),
          lc('Jump Game', 'jump-game', M, 55, ['Greedy choice']),
          lc('Jump Game II', 'jump-game-ii', M, 45, ['Greedy choice']),
          lc('Gas Station', 'gas-station', M, 134, ['Greedy choice']),
          lc('Merge Intervals', 'merge-intervals', M, 56, ['Merge intervals'], { topics: ['Intervals'] }),
          lc('Insert Interval', 'insert-interval', M, 57, ['Merge intervals'], { topics: ['Intervals'] }),
          lc('Non-overlapping Intervals', 'non-overlapping-intervals', M, 435, ['Greedy choice'], { topics: ['Intervals', 'Greedy'] }),
          lc('Partition Labels', 'partition-labels', M, 763, ['Greedy choice']),
        ],
      },
      {
        name: 'Dynamic programming in one dimension', topics: ['Dynamic Programming'], patterns: ['0/1 knapsack', 'Unbounded knapsack', 'Longest increasing subsequence'], templates: [],
        goal: 'Break a problem into smaller copies of itself and never solve the same one twice.',
        learn: [
          'Write the state down in words first: “best[i] is the …”',
          'Then the transition, the base cases and the order in which the table is filled',
          'To use each item once, go through the capacities downwards; to use it any number of times, go upwards',
        ],
        items: [
          lc('Climbing Stairs', 'climbing-stairs', E, 70),
          lc('House Robber', 'house-robber', M, 198),
          lc('House Robber II', 'house-robber-ii', M, 213),
          lc('Coin Change', 'coin-change', M, 322, ['Unbounded knapsack']),
          lc('Longest Increasing Subsequence', 'longest-increasing-subsequence', M, 300, ['Longest increasing subsequence']),
          lc('Word Break', 'word-break', M, 139),
          lc('Partition Equal Subset Sum', 'partition-equal-subset-sum', M, 416, ['0/1 knapsack']),
          lc('Decode Ways', 'decode-ways', M, 91),
          lc('Maximum Product Subarray', 'maximum-product-subarray', M, 152, ['Kadane']),
        ],
      },
      {
        name: 'Dynamic programming on grids and strings', topics: ['Dynamic Programming'], patterns: ['DP on strings', 'DP on grids'], templates: [],
        goal: 'The same method with two indices: a cell in a grid, or a position in each of two strings.',
        learn: [
          'table[i][j] usually speaks about the first i characters of one string and the first j of the other',
          'Give the table an extra row and column for the empty prefix',
          'When each row depends only on the row before it, two rows are enough',
        ],
        items: [
          lc('Unique Paths', 'unique-paths', M, 62, ['DP on grids']),
          lc('Minimum Path Sum', 'minimum-path-sum', M, 64, ['DP on grids']),
          lc('Longest Common Subsequence', 'longest-common-subsequence', M, 1143, ['DP on strings']),
          lc('Longest Palindromic Substring', 'longest-palindromic-substring', M, 5, ['DP on strings']),
          lc('Coin Change II', 'coin-change-ii', M, 518, ['Unbounded knapsack']),
          lc('Target Sum', 'target-sum', M, 494, ['0/1 knapsack']),
          lc('Edit Distance', 'edit-distance', M, 72, ['DP on strings']),
          lc('Longest Increasing Path in a Matrix', 'longest-increasing-path-in-a-matrix', H, 329, ['DP on grids']),
        ],
      },
      {
        name: 'Bits and maths', topics: ['Bit Manipulation'], patterns: [], templates: ['bit-tricks', 'mod-pow', 'sieve'],
        goal: 'A handful of identities that turn out to be the trick in otherwise unrelated problems.',
        learn: [
          'x ^ x is 0 and x ^ 0 is x, so XOR cancels pairs',
          'x & (x - 1) clears the lowest set bit',
          'Fast power halves the exponent at every step; a sieve finds every prime up to n',
        ],
        items: [
          lc('Single Number', 'single-number', E, 136),
          lc('Number of 1 Bits', 'number-of-1-bits', E, 191),
          lc('Counting Bits', 'counting-bits', E, 338),
          lc('Missing Number', 'missing-number', E, 268),
          lc('Pow(x, n)', 'powx-n', M, 50, [], { topics: ['Math'] }),
          lc('Count Primes', 'count-primes', M, 204, [], { topics: ['Math'] }),
          lc('Sum of Two Integers', 'sum-of-two-integers', M, 371),
        ],
      },
    ],
  },
  {
    key: 'blind-75', name: 'Blind 75', kind: 'sheet', origin: 'built-in',
    about: 'The 75 LeetCode questions Yangshun Tay shared on Blind, grouped by topic. Still the best-known short list for interview preparation. Six of them need LeetCode Premium.',
    sections: [
      {
        name: 'Array', topics: ['Arrays'],
        items: [
          lc('Two Sum', 'two-sum', E, 1),
          lc('Best Time to Buy and Sell Stock', 'best-time-to-buy-and-sell-stock', E, 121),
          lc('Contains Duplicate', 'contains-duplicate', E, 217),
          lc('Product of Array Except Self', 'product-of-array-except-self', M, 238),
          lc('Maximum Subarray', 'maximum-subarray', M, 53),
          lc('Maximum Product Subarray', 'maximum-product-subarray', M, 152),
          lc('Find Minimum in Rotated Sorted Array', 'find-minimum-in-rotated-sorted-array', M, 153),
          lc('Search in Rotated Sorted Array', 'search-in-rotated-sorted-array', M, 33),
          lc('3Sum', '3sum', M, 15),
          lc('Container With Most Water', 'container-with-most-water', M, 11),
        ],
      },
      {
        name: 'Binary', topics: ['Bit Manipulation'],
        items: [
          lc('Sum of Two Integers', 'sum-of-two-integers', M, 371),
          lc('Number of 1 Bits', 'number-of-1-bits', E, 191),
          lc('Counting Bits', 'counting-bits', E, 338),
          lc('Missing Number', 'missing-number', E, 268),
          lc('Reverse Bits', 'reverse-bits', E, 190),
        ],
      },
      {
        name: 'Dynamic programming', topics: ['Dynamic Programming'],
        items: [
          lc('Climbing Stairs', 'climbing-stairs', E, 70),
          lc('Coin Change', 'coin-change', M, 322),
          lc('Longest Increasing Subsequence', 'longest-increasing-subsequence', M, 300),
          lc('Longest Common Subsequence', 'longest-common-subsequence', M, 1143),
          lc('Word Break', 'word-break', M, 139),
          lc('Combination Sum IV', 'combination-sum-iv', M, 377),
          lc('House Robber', 'house-robber', M, 198),
          lc('House Robber II', 'house-robber-ii', M, 213),
          lc('Decode Ways', 'decode-ways', M, 91),
          lc('Unique Paths', 'unique-paths', M, 62),
          lc('Jump Game', 'jump-game', M, 55),
        ],
      },
      {
        name: 'Graph', topics: ['Graphs'],
        items: [
          lc('Clone Graph', 'clone-graph', M, 133),
          lc('Course Schedule', 'course-schedule', M, 207),
          lc('Pacific Atlantic Water Flow', 'pacific-atlantic-water-flow', M, 417),
          lc('Number of Islands', 'number-of-islands', M, 200),
          lc('Longest Consecutive Sequence', 'longest-consecutive-sequence', M, 128),
          lc('Alien Dictionary', 'alien-dictionary', H, 269, [], { paid: true }),
          lc('Graph Valid Tree', 'graph-valid-tree', M, 261, [], { paid: true }),
          lc('Number of Connected Components in an Undirected Graph', 'number-of-connected-components-in-an-undirected-graph', M, 323, [], { paid: true }),
        ],
      },
      {
        name: 'Interval', topics: ['Intervals'],
        items: [
          lc('Insert Interval', 'insert-interval', M, 57),
          lc('Merge Intervals', 'merge-intervals', M, 56),
          lc('Non-overlapping Intervals', 'non-overlapping-intervals', M, 435),
          lc('Meeting Rooms', 'meeting-rooms', E, 252, [], { paid: true }),
          lc('Meeting Rooms II', 'meeting-rooms-ii', M, 253, [], { paid: true }),
        ],
      },
      {
        name: 'Linked list', topics: ['Linked List'],
        items: [
          lc('Reverse Linked List', 'reverse-linked-list', E, 206),
          lc('Linked List Cycle', 'linked-list-cycle', E, 141),
          lc('Merge Two Sorted Lists', 'merge-two-sorted-lists', E, 21),
          lc('Merge k Sorted Lists', 'merge-k-sorted-lists', H, 23),
          lc('Remove Nth Node From End of List', 'remove-nth-node-from-end-of-list', M, 19),
          lc('Reorder List', 'reorder-list', M, 143),
        ],
      },
      {
        name: 'Matrix', topics: ['Matrix'],
        items: [
          lc('Set Matrix Zeroes', 'set-matrix-zeroes', M, 73),
          lc('Spiral Matrix', 'spiral-matrix', M, 54),
          lc('Rotate Image', 'rotate-image', M, 48),
          lc('Word Search', 'word-search', M, 79),
        ],
      },
      {
        name: 'String', topics: ['Strings'],
        items: [
          lc('Longest Substring Without Repeating Characters', 'longest-substring-without-repeating-characters', M, 3),
          lc('Longest Repeating Character Replacement', 'longest-repeating-character-replacement', M, 424),
          lc('Minimum Window Substring', 'minimum-window-substring', H, 76),
          lc('Valid Anagram', 'valid-anagram', E, 242),
          lc('Group Anagrams', 'group-anagrams', M, 49),
          lc('Valid Parentheses', 'valid-parentheses', E, 20),
          lc('Valid Palindrome', 'valid-palindrome', E, 125),
          lc('Longest Palindromic Substring', 'longest-palindromic-substring', M, 5),
          lc('Palindromic Substrings', 'palindromic-substrings', M, 647),
          lc('Encode and Decode Strings', 'encode-and-decode-strings', M, 271, [], { paid: true }),
        ],
      },
      {
        name: 'Tree', topics: ['Binary Tree'],
        items: [
          lc('Maximum Depth of Binary Tree', 'maximum-depth-of-binary-tree', E, 104),
          lc('Same Tree', 'same-tree', E, 100),
          lc('Invert Binary Tree', 'invert-binary-tree', E, 226),
          lc('Binary Tree Maximum Path Sum', 'binary-tree-maximum-path-sum', H, 124),
          lc('Binary Tree Level Order Traversal', 'binary-tree-level-order-traversal', M, 102),
          lc('Serialize and Deserialize Binary Tree', 'serialize-and-deserialize-binary-tree', H, 297),
          lc('Subtree of Another Tree', 'subtree-of-another-tree', E, 572),
          lc('Construct Binary Tree from Preorder and Inorder Traversal', 'construct-binary-tree-from-preorder-and-inorder-traversal', M, 105),
          lc('Validate Binary Search Tree', 'validate-binary-search-tree', M, 98),
          lc('Kth Smallest Element in a BST', 'kth-smallest-element-in-a-bst', M, 230),
          lc('Lowest Common Ancestor of a Binary Search Tree', 'lowest-common-ancestor-of-a-binary-search-tree', M, 235),
          lc('Implement Trie (Prefix Tree)', 'implement-trie-prefix-tree', M, 208),
          lc('Design Add and Search Words Data Structure', 'design-add-and-search-words-data-structure', M, 211),
          lc('Word Search II', 'word-search-ii', H, 212),
        ],
      },
      {
        name: 'Heap', topics: ['Heap'],
        items: [
          lc('Top K Frequent Elements', 'top-k-frequent-elements', M, 347),
          lc('Find Median from Data Stream', 'find-median-from-data-stream', H, 295),
        ],
      },
    ],
  },
];

// Every list: the built-in ones, then your own, newest first.
export const allSheets = (d: Dsa): Sheet[] => [...builtInSheets, ...Object.values(d.sheets).sort((a, b) => b.created - a.created || a.name.localeCompare(b.name))
  .map((record): Sheet => ({ key: record.id, name: record.name, kind: 'sheet', origin: 'own', about: record.about, sections: record.sections, record }))];

// ---------- Matching a list to the tracker ----------
// A link without the parts that vary: with or without www, a trailing slash, or the tab that happened to be open.
export function linkKey(link: string) {
  try {
    const { hostname, pathname } = new URL(link.trim());
    return `${hostname.replace(/^www\./, '')}${pathname.replace(/\/(description|editorial|solutions|submissions|discuss)(\/.*)?$/, '').replace(/\/+$/, '')}`.toLowerCase();
  } catch {
    return '';
  }
}
const nameKey = (name: string) => name.trim().toLowerCase().replace(/\s+/g, ' ');
const finished = (p?: Problem) => !!p && (p.status === 'Solved' || p.status === 'Mastered');
// Finds the tracked problem behind a list item: by its link first, then by its name.
export function finder(problems: Problem[]) {
  const byLink = new Map<string, Problem>(), byName = new Map<string, Problem>();
  for (const p of problems) {
    const link = linkKey(p.url);
    if (link && !byLink.has(link)) byLink.set(link, p);
    if (!byName.has(nameKey(p.title))) byName.set(nameKey(p.title), p);
  }
  return (item: Pick<SheetItem, 'title' | 'url'>) => {
    const link = linkKey(item.url);
    return (link ? byLink.get(link) : undefined) ?? byName.get(nameKey(item.title));
  };
}
export type Finder = ReturnType<typeof finder>;
export type SheetRow = { item: SheetItem; problem?: Problem; done: boolean };
// How far a list has got. `stage` is the first section with something left (-1 when everything is solved) and `next` the first unsolved item in it.
export function sheetProgress(sheet: Sheet, find: Finder) {
  const sections = sheet.sections.map(section => {
    const rows: SheetRow[] = section.items.map(item => {
      const problem = find(item);
      return { item, problem, done: finished(problem) };
    });
    return { section, rows, solved: rows.filter(row => row.done).length };
  });
  const rows = sections.flatMap(group => group.rows);
  const stage = sections.findIndex(group => group.solved < group.rows.length);
  return {
    sections, total: rows.length, tracked: rows.filter(row => row.problem).length, solved: rows.filter(row => row.done).length,
    stage, next: stage < 0 ? undefined : sections[stage].rows.find(row => !row.done),
  };
}
export type SheetProgress = ReturnType<typeof sheetProgress>;

// ---------- Following a list, and bringing its problems into the tracker ----------
export const isFollowing = (d: Dsa, key: string) => settingsOf(d).following.includes(key);
export function follow(d: Dsa, key: string, on = true) {
  const s = editSettings(d);
  const rest = s.following.filter(other => other !== key);
  s.following = on ? [key, ...rest].slice(0, 30) : rest;
}
const single = (name: string) => nameKey(name).replace(/s$/, '');
export type SheetPick = { section: SheetSection; item: SheetItem };
// Adds the items that are not in the tracker yet, as unattempted problems carrying the list's name, and follows the list.
// Returns the problem behind every item, in order, and how many were new.
export function trackItems(d: Dsa, sheet: Sheet, picks: SheetPick[], now = Date.now()) {
  const s = settingsOf(d);
  const find = finder(Object.values(d.problems));
  // A section's name becomes the topic when it is one you (or StudyOS) already use, in the spelling you use most.
  const topics = new Map([...topicIdeas, ...tally(Object.values(d.problems), p => p.topics).map(entry => entry.name).reverse()].map(name => [single(name), name]));
  const fresh = new Map<string, string>();
  let added = 0;
  const ids = picks.map(({ section, item }, i) => {
    const link = linkKey(item.url), name = nameKey(item.title);
    const existing = find(item)?.id ?? (link ? fresh.get(`link ${link}`) : undefined) ?? fresh.get(`name ${name}`);
    if (existing) return existing;
    const topic = topics.get(single(section.name));
    const p: Problem = {
      ...blankProblem(s, now - i), title: item.title.trim().slice(0, 300), url: item.url, platform: readProblemUrl(item.url).platform, number: item.number ?? '',
      difficulty: item.difficulty || 'Medium', topics: [...(item.topics ?? section.topics ?? (topic ? [topic] : []))], patterns: [...(item.patterns ?? [])],
      sheet: sheet.name.trim().slice(0, 120),
    };
    d.problems[p.id] = p;
    if (link) fresh.set(`link ${link}`, p.id);
    fresh.set(`name ${name}`, p.id);
    added++;
    return p.id;
  });
  if (picks.length && !isFollowing(d, sheet.key)) follow(d, sheet.key);
  return { ids, added };
}
// Marks an item as solved, adding it to the tracker first when it is not there.
export function solveItem(d: Dsa, sheet: Sheet, pick: SheetPick, today: string) {
  const [id] = trackItems(d, sheet, [pick]).ids;
  setStatus(d, id, 'Solved', today);
  return id;
}
// The list you are working through and what comes next on it: of the lists you follow, the one whose problems you touched last.
export function nextOnSheets(d: Dsa) {
  const following = settingsOf(d).following;
  if (!following.length) return undefined;
  const find = finder(Object.values(d.problems));
  return allSheets(d).filter(sheet => following.includes(sheet.key)).map(sheet => {
    const progress = sheetProgress(sheet, find);
    return { sheet, progress, touched: Math.max(0, ...progress.sections.flatMap(group => group.rows.map(row => row.problem?.updated ?? 0))) };
  }).filter(entry => entry.progress.next).sort((a, b) => b.touched - a.touched || following.indexOf(a.sheet.key) - following.indexOf(b.sheet.key))[0];
}

// ---------- Lists of your own ----------
const levelOf = (word: string) => difficulties.find(level => level.toLowerCase() === word.toLowerCase()) ?? '';
const edges = /^[\s|·,;:\-–—]+|[\s|·,;:\-–—]+$/g;
// Reads a pasted list into sections. One problem per line: a name, a link, or both, with the difficulty if the line says it.
// Bullets, numbering, checkboxes and Markdown links are understood; a line starting with # (or ending with a colon) begins a section.
export function parseSheet(text: string): SheetRecord['sections'] {
  const sections: SheetRecord['sections'] = [];
  for (const raw of text.split(/\r?\n/)) {
    let line = raw.trim();
    if (!line) continue;
    const heading = line.match(/^#{1,6}\s*(.+)$/)?.[1] ?? (!/https?:\/\//i.test(line) && /[:：]$/.test(line) ? line.slice(0, -1) : undefined);
    if (heading !== undefined) {
      sections.push({ name: heading.replace(/\s+/g, ' ').replace(edges, '').replace(/^\*+|\*+$/g, '').slice(0, 200), items: [] });
      continue;
    }
    line = line.replace(/^\d+\t+/, '').replace(/^(?:[-*+•]\s+|\d+[.)]\s+)/, '').replace(/^\[[ xX]?\]\s*/, '');
    let title = '', link = '';
    const marked = line.match(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/i);
    const bare = marked ? null : line.match(/https?:\/\/[^\s|,;<>"']+/i);
    if (marked) {
      title = marked[1];
      link = marked[2];
      line = line.replace(marked[0], ' ');
    } else if (bare) {
      link = bare[0].replace(/[).\]]+$/, '');
      line = line.replace(bare[0], ' ');
    }
    // The difficulty counts only as a word of its own at the end of the line, so a name that contains "Hard" is left alone.
    const level = line.match(/(?:^|[\s|·,;(\[\-–—])(easy|medium|hard)[)\]]?[\s|·,;]*$/i);
    if (level) line = line.slice(0, level.index);
    title = (title || line).replace(/\s+/g, ' ').replace(edges, '');
    try {
      link = link && new URL(link).href.length <= 4096 ? link : '';
    } catch {
      link = '';
    }
    title ||= readProblemUrl(link).title || link.replace(/^https?:\/\/(www\.)?/, '').replace(/\/+$/, '');
    if (!title) continue;
    if (!sections.length) sections.push({ name: '', items: [] });
    sections.at(-1)!.items.push({ title: title.slice(0, 300), url: link, difficulty: level ? levelOf(level[1]) : '' });
  }
  return sections.filter(section => section.items.length);
}
// A list back as text, in a form parseSheet reads again.
export const sheetText = (sections: SheetRecord['sections']) => sections.map(section => [
  section.name && `# ${section.name}`, ...section.items.map(item => [item.title, item.url, item.difficulty].filter(Boolean).join(' | ')),
].filter(Boolean).join('\n')).join('\n\n');

// Sheet names typed on problems that no list here answers to, with how far each has got.
export function looseLists(d: Dsa, sheets: Sheet[]) {
  const taken = new Set(sheets.map(sheet => nameKey(sheet.name)));
  const groups = new Map<string, { name: string; total: number; solved: number }>();
  for (const p of Object.values(d.problems)) {
    const key = nameKey(p.sheet);
    if (!key || taken.has(key)) continue;
    const group = groups.get(key) ?? { name: p.sheet.trim(), total: 0, solved: 0 };
    group.total++;
    if (finished(p)) group.solved++;
    groups.set(key, group);
  }
  return [...groups.values()].sort((a, b) => b.total - a.total || a.name.localeCompare(b.name));
}
// A list of your own made from the problems that carry a sheet name, in the order they were added.
export function sheetFromLabel(d: Dsa, name: string, now = Date.now()): SheetRecord {
  const items = Object.values(d.problems).filter(p => nameKey(p.sheet) === nameKey(name)).sort((a, b) => a.created - b.created || a.title.localeCompare(b.title))
    .map(p => ({ title: p.title.trim().slice(0, 300), url: p.url, difficulty: p.difficulty }));
  return { ...blankSheet(), name: name.trim(), sections: [{ name: '', items }], created: now, updated: now };
}
