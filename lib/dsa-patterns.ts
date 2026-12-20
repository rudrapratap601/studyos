// The pattern library that ships with StudyOS. Each entry says when to reach for a pattern, how it goes,
// where it usually goes wrong, and gives one C++ template. The templates assume <bits/stdc++.h> and
// `using namespace std;`, compile as C++11 and are checked by compiling and running them (tests/patterns.test.ts).
// Members can edit any entry (stored as their own record) or add patterns of their own.
import { blankPattern, renameTag, type Dsa, type Pattern } from './dsa';

export type BuiltIn = {
  key: string; name: string; summary: string; cues: string; steps: string; pitfalls: string; variations: string;
  code: string; time: string; space: string; topics: string[];
};
const lines = (...points: string[]) => points.join('\n');

export const builtIns: BuiltIn[] = [
  {
    key: 'two-pointers', name: 'Two pointers', topics: ['Arrays', 'Two Pointers', 'Strings'], time: 'O(n)', space: 'O(1)',
    summary: 'Two indices move toward each other, or in the same direction, so each element is looked at once instead of in every pair.',
    cues: lines('The array is sorted, or sorting it does not lose what you need', 'You want a pair or triple that meets a condition: a sum, a difference, a palindrome',
      'You must rearrange in place: remove duplicates, partition, move zeros'),
    steps: lines('Put one pointer at each end, or both at the start as a reader and a writer', 'Compare, then move the pointer that can still improve the answer',
      'Stop when the pointers meet'),
    pitfalls: lines('Moving the wrong pointer: say out loud which move makes the sum larger and which smaller', 'Duplicates: skip equal neighbours when every answer must be different',
      'It needs order. On unsorted data that you cannot sort, use a hash map instead'),
    variations: lines('Three sum: fix one element and run two pointers on the rest', 'Reader and writer moving the same way, for removing elements in place',
      'Container with most water: move the shorter side'),
    code: `// Indices of two values in a sorted array that add up to target, or {-1, -1}.
pair<int, int> pairWithSum(const vector<int>& a, int target) {
    int lo = 0, hi = (int)a.size() - 1;
    while (lo < hi) {
        long long sum = (long long)a[lo] + a[hi];
        if (sum == target) return {lo, hi};
        if (sum < target) lo++;   // need a larger sum
        else hi--;                // need a smaller sum
    }
    return {-1, -1};
}`,
  },
  {
    key: 'fast-slow', name: 'Fast and slow pointers', topics: ['Linked List', 'Two Pointers'], time: 'O(n)', space: 'O(1)',
    summary: 'Two pointers walk the same structure at different speeds: inside a cycle they meet, and when the fast one reaches the end the slow one is in the middle.',
    cues: lines('Is there a cycle in a linked list or in a sequence of numbers?', 'Find the middle of a list in one pass',
      'Find where a cycle begins, or a repeated number, without extra memory'),
    steps: lines('Slow moves one step, fast moves two', 'If fast reaches the end there is no cycle; if they meet there is one',
      'To find where the cycle starts, send one pointer back to the head and move both one step at a time until they meet'),
    pitfalls: lines('Check fast and fast->next before stepping', 'Compare nodes, not their values', 'For an even length, decide which of the two middle nodes you want'),
    variations: lines('Middle of a linked list', 'Happy number', 'Find the duplicate number by treating the array as a linked list', 'Palindrome list: find the middle, reverse the second half'),
    code: `struct ListNode { int val; ListNode* next; };

// First node of the cycle, or nullptr when the list ends.
ListNode* cycleStart(ListNode* head) {
    ListNode *slow = head, *fast = head;
    while (fast && fast->next) {
        slow = slow->next;
        fast = fast->next->next;
        if (slow == fast) {                   // they met inside the cycle
            for (slow = head; slow != fast; slow = slow->next) fast = fast->next;
            return slow;
        }
    }
    return nullptr;
}`,
  },
  {
    key: 'sliding-window', name: 'Sliding window', topics: ['Arrays', 'Strings', 'Sliding Window'], time: 'O(n)', space: 'O(k)',
    summary: 'A window over a contiguous range grows on the right and shrinks on the left, keeping a running summary instead of recomputing every range.',
    cues: lines('The answer is a contiguous subarray or substring', 'The question says longest, shortest or count, with a limit such as "at most K" or "without repeating"',
      'When the limit is a sum, the numbers are not negative'),
    steps: lines('Extend the right edge and add the new element to the window state', 'While the window breaks the rule, remove the left element and move the left edge',
      'Record the answer while the window is valid'),
    pitfalls: lines('Update the answer only when the window is valid', 'Negative numbers break "shrinking fixes it" for sums: use prefix sums with a hash map',
      '"Exactly K" is "at most K" minus "at most K - 1"'),
    variations: lines('A window of fixed size', 'Smallest window that covers a set: shrink while it is still valid', 'Counting the subarrays that meet the rule'),
    code: `// Length of the longest substring with at most k different characters.
int longestWithKDistinct(const string& s, int k) {
    unordered_map<char, int> count;
    int best = 0;
    for (int left = 0, right = 0; right < (int)s.size(); right++) {
        count[s[right]]++;
        while ((int)count.size() > k) {             // shrink until it is valid again
            if (--count[s[left]] == 0) count.erase(s[left]);
            left++;
        }
        best = max(best, right - left + 1);
    }
    return best;
}`,
  },
  {
    key: 'prefix-sum', name: 'Prefix sum', topics: ['Arrays', 'Prefix Sum', 'Hashing'], time: 'O(n)', space: 'O(n)',
    summary: 'Running totals turn the sum of any range into one subtraction, and a hash map of earlier totals finds ranges with a given sum in one pass.',
    cues: lines('Many questions about the sum of a range', 'Count or find subarrays whose sum is K, with negative numbers allowed', 'Many range updates, then one read: use a difference array'),
    steps: lines('prefix[i] is the sum of the first i elements, so prefix has n + 1 entries', 'sum(l..r) = prefix[r + 1] - prefix[l]',
      'For "sum equals K": at each total, count the earlier totals equal to total - K'),
    pitfalls: lines('Put the empty prefix (0) in the map before the loop', 'Off by one: prefix[0] is 0, not a[0]', 'Totals overflow int: use long long'),
    variations: lines('Two-dimensional prefix sums', 'Prefix XOR', 'Remainders: subarrays whose sum is divisible by K', 'Difference array for range updates'),
    code: `// Number of contiguous subarrays whose sum is k. Works with negative numbers.
int countSubarrays(const vector<int>& a, long long k) {
    unordered_map<long long, int> seen;
    seen[0] = 1;                    // the empty prefix
    long long sum = 0;
    int count = 0;
    for (int x : a) {
        sum += x;
        auto it = seen.find(sum - k);
        if (it != seen.end()) count += it->second;
        seen[sum]++;
    }
    return count;
}`,
  },
  {
    key: 'hash-map-lookup', name: 'Hash map lookup', topics: ['Hashing', 'Arrays'], time: 'O(n)', space: 'O(n)',
    summary: 'Remember what you have seen in a hash map, so "have I met the partner of this element?" is answered at once.',
    cues: lines('Find a pair, a complement or a duplicate in data that is not sorted', 'Count how often things occur', 'Group items that share a key, such as anagrams'),
    steps: lines('Scan once', 'For each element, look up what would complete it', 'Then record the element itself'),
    pitfalls: lines('Look up before inserting, or an element can be paired with itself', 'Choose the key with care: a sorted word, a count signature, a remainder',
      'A map is slower than an array: when keys are small numbers or letters, index an array'),
    variations: lines('Counting frequencies', 'Grouping by a canonical key', 'Index of the last occurrence', 'Four numbers: store pair sums'),
    code: `// Indices of the two values that add up to target, or an empty vector.
vector<int> twoSum(const vector<int>& a, int target) {
    unordered_map<int, int> seen;            // value -> index
    for (int i = 0; i < (int)a.size(); i++) {
        auto it = seen.find(target - a[i]);
        if (it != seen.end()) return {it->second, i};
        seen[a[i]] = i;                      // insert after the lookup
    }
    return {};
}`,
  },
  {
    key: 'binary-search', name: 'Binary search', topics: ['Binary Search', 'Arrays'], time: 'O(log n)', space: 'O(1)',
    summary: 'Halve a sorted range at every step by asking a yes-or-no question about the middle.',
    cues: lines('Sorted data, or a property that is false up to some point and true after it', 'First or last position of something', 'The expected time is O(log n)'),
    steps: lines('Keep one invariant: the answer is inside [lo, hi]', 'mid = lo + (hi - lo) / 2', 'Move the edge that throws away the half without the answer'),
    pitfalls: lines('Mixing styles: "lo <= hi" goes with "hi = mid - 1", "lo < hi" goes with "hi = mid"', '(lo + hi) / 2 can overflow', 'Decide what to return when the target is absent'),
    variations: lines('First and last occurrence', 'Search in a rotated sorted array', 'Peak element', 'Insert position'),
    code: `// First index whose value is >= target (a.size() if there is none). a is sorted.
int lowerBound(const vector<int>& a, int target) {
    int lo = 0, hi = (int)a.size();          // the answer is in [lo, hi]
    while (lo < hi) {
        int mid = lo + (hi - lo) / 2;
        if (a[mid] < target) lo = mid + 1;   // too small: the answer is to the right
        else hi = mid;                       // mid could be the answer
    }
    return lo;
}`,
  },
  {
    key: 'binary-search-answer', name: 'Binary search on answer', topics: ['Binary Search', 'Greedy'], time: 'O(n log range)', space: 'O(1)',
    summary: 'When the answer is a number and "is X enough?" changes from no to yes exactly once, search the value instead of the data.',
    cues: lines('Minimise the maximum, or maximise the minimum', 'Smallest capacity, speed or time such that something is possible', 'Checking one candidate value is easy'),
    steps: lines('Find a lower bound that may fail and an upper bound that surely works', 'Write feasible(x), usually a greedy pass', 'Binary search the first x for which feasible(x) is true'),
    pitfalls: lines('The check has to be monotonic: once it works, every larger value works', 'Bounds: for capacity problems the lower bound is the largest single item',
      'For real-valued answers, run a fixed number of iterations instead of comparing lo and hi'),
    variations: lines('Koko eating bananas', 'Split array largest sum', 'Aggressive cows: maximise the smallest distance', 'Minimum days to make bouquets'),
    code: `// Smallest capacity that ships all weights, in order, within the given number of days.
bool fits(const vector<int>& weights, int days, long long capacity) {
    int used = 1;
    long long load = 0;
    for (int w : weights) {
        if (load + w > capacity) { used++; load = 0; }
        load += w;
    }
    return used <= days;
}
long long smallestCapacity(const vector<int>& weights, int days) {
    long long lo = *max_element(weights.begin(), weights.end());
    long long hi = accumulate(weights.begin(), weights.end(), 0LL);
    while (lo < hi) {
        long long mid = lo + (hi - lo) / 2;
        if (fits(weights, days, mid)) hi = mid;   // enough: try smaller
        else lo = mid + 1;
    }
    return lo;
}`,
  },
  {
    key: 'monotonic-stack', name: 'Monotonic stack', topics: ['Stack', 'Arrays'], time: 'O(n)', space: 'O(n)',
    summary: 'A stack kept in increasing or decreasing order answers "next greater or smaller element" for every position in one pass.',
    cues: lines('Next greater or next smaller element', 'Spans: stock span, daily temperatures', 'Largest rectangle in a histogram, trapping rain water'),
    steps: lines('Walk through the array', 'While the element on top of the stack is beaten by the current one, pop it and write its answer', 'Push the current index'),
    pitfalls: lines('Store indices, not values', 'With duplicates, choose < or <= on purpose', 'What is still on the stack at the end has no answer'),
    variations: lines('Circular array: walk it twice', 'Previous smaller element', 'Histogram: width from the nearest smaller bar on both sides', 'Monotonic deque for a sliding-window maximum'),
    code: `// For each position, the index of the next larger value to the right, or -1.
vector<int> nextGreater(const vector<int>& a) {
    vector<int> answer(a.size(), -1);
    stack<int> waiting;                       // indices still waiting; their values decrease
    for (int i = 0; i < (int)a.size(); i++) {
        while (!waiting.empty() && a[waiting.top()] < a[i]) {
            answer[waiting.top()] = i;
            waiting.pop();
        }
        waiting.push(i);
    }
    return answer;
}`,
  },
  {
    key: 'top-k', name: 'Top K elements', topics: ['Heap', 'Sorting'], time: 'O(n log k)', space: 'O(k)',
    summary: 'A heap of size K keeps the K best items seen so far, so you never sort everything.',
    cues: lines('K largest, smallest, most frequent or closest', 'Data that keeps arriving', 'Merging K sorted lists: a heap of the current heads'),
    steps: lines('For the K largest, keep a min-heap of size K', 'Push each item; when the heap holds more than K, pop the smallest', 'What is left in the heap is the answer'),
    pitfalls: lines('It is a min-heap for the K largest, the opposite of what feels natural', 'priority_queue is a max-heap by default: pass greater<> for a min-heap', 'Say how ties are broken'),
    variations: lines('K most frequent: count first, then a heap of counts', 'K closest points', 'Merge K sorted lists', 'Median of a stream with two heaps'),
    code: `// The k largest values, smallest of them first.
vector<int> kLargest(const vector<int>& a, int k) {
    priority_queue<int, vector<int>, greater<int>> best;   // min-heap of the k best so far
    for (int x : a) {
        best.push(x);
        if ((int)best.size() > k) best.pop();              // drop the smallest
    }
    vector<int> result;
    while (!best.empty()) {
        result.push_back(best.top());
        best.pop();
    }
    return result;
}`,
  },
  {
    key: 'merge-intervals', name: 'Merge intervals', topics: ['Intervals', 'Sorting'], time: 'O(n log n)', space: 'O(n)',
    summary: 'Sort the intervals by start; one pass then merges or compares each with the one before it.',
    cues: lines('Overlapping ranges: meetings, bookings, time slots', 'Merge, insert or count overlaps', 'How many rooms or platforms are needed at once'),
    steps: lines('Sort by start', 'Keep the interval being built', 'If the next one starts before it ends, extend the end; otherwise store it and start a new one'),
    pitfalls: lines('Take the max of the two ends: the next interval may lie inside the current one', 'Decide whether touching intervals count as overlapping (<= or <)',
      'For "most intervals that do not overlap", sort by end instead'),
    variations: lines('Insert an interval', 'Meeting rooms II with a heap or a sweep line', 'Intersections of two interval lists'),
    code: `// Merges overlapping intervals given as {start, end}.
vector<pair<int, int>> mergeIntervals(vector<pair<int, int>> intervals) {
    sort(intervals.begin(), intervals.end());
    vector<pair<int, int>> merged;
    for (const auto& interval : intervals) {
        if (!merged.empty() && interval.first <= merged.back().second)
            merged.back().second = max(merged.back().second, interval.second);
        else merged.push_back(interval);
    }
    return merged;
}`,
  },
  {
    key: 'in-place-reversal', name: 'In-place reversal', topics: ['Linked List'], time: 'O(n)', space: 'O(1)',
    summary: 'Reverse the links one node at a time with three pointers, using no extra memory.',
    cues: lines('Reverse a linked list, or part of one', 'Reverse in groups of K', 'Check a palindrome by reversing the second half'),
    steps: lines('prev starts as null', 'For each node: save next, point the node back at prev, then move prev and the node forward', 'prev is the new head'),
    pitfalls: lines('Save next before changing the link, or the rest of the list is lost', 'When reversing a part, reconnect both ends', 'Return prev, not head'),
    variations: lines('Reverse between two positions', 'Reverse nodes in groups of K', 'Swap nodes in pairs'),
    code: `struct ListNode { int val; ListNode* next; };

// Reverses the list and returns its new head.
ListNode* reverseList(ListNode* head) {
    ListNode* prev = nullptr;
    while (head) {
        ListNode* next = head->next;   // keep the rest of the list
        head->next = prev;
        prev = head;
        head = next;
    }
    return prev;
}`,
  },
  {
    key: 'tree-dfs', name: 'Tree DFS', topics: ['Binary Tree', 'DFS', 'Recursion'], time: 'O(n)', space: 'O(height)',
    summary: 'A recursive call finishes a whole subtree and returns one fact about it; the parent combines the facts from its children.',
    cues: lines('Height, diameter, path sums', 'Is this a valid binary search tree? What is the lowest common ancestor?', 'Anything defined "for every subtree"'),
    steps: lines('Decide what one call returns about its subtree', 'Base case: an empty node', 'Combine the left and right results',
      'When the answer can bend at a node, keep a separate best value next to the returned one'),
    pitfalls: lines('Mixing up what is returned upward with the overall answer (diameter is the classic)', 'Forgetting the empty-node case', 'Very deep trees overflow the call stack'),
    variations: lines('Preorder, inorder, postorder', 'Root-to-leaf paths with backtracking', 'Lowest common ancestor', 'Serialise and rebuild a tree'),
    code: `struct TreeNode { int val; TreeNode *left, *right; };

// Height of the subtree; best collects the longest path (in edges) that turns at any node.
int height(TreeNode* node, int& best) {
    if (!node) return 0;
    int left = height(node->left, best);
    int right = height(node->right, best);
    best = max(best, left + right);         // a path that turns at this node
    return 1 + max(left, right);            // what the parent can extend
}
int diameter(TreeNode* root) {
    int best = 0;
    height(root, best);
    return best;
}`,
  },
  {
    key: 'tree-bfs', name: 'Tree BFS', topics: ['Binary Tree', 'BFS', 'Queue'], time: 'O(n)', space: 'O(width)',
    summary: 'A queue visits the tree level by level; reading the queue size first tells you where each level ends.',
    cues: lines('Level order output', 'Something "per level": the largest, the average, the rightmost node', 'Minimum depth, zigzag order'),
    steps: lines('Push the root', 'While the queue is not empty, read its size: that many nodes form this level', 'Process exactly that many nodes and push their children'),
    pitfalls: lines('Read the level size before the inner loop, because the queue grows inside it', 'An empty tree', 'Do not push missing children'),
    variations: lines('Right side view', 'Zigzag level order', 'Connect next pointers', 'Minimum depth: stop at the first leaf'),
    code: `struct TreeNode { int val; TreeNode *left, *right; };

// Values level by level, top to bottom.
vector<vector<int>> levelOrder(TreeNode* root) {
    vector<vector<int>> levels;
    queue<TreeNode*> q;
    if (root) q.push(root);
    while (!q.empty()) {
        int size = q.size();                  // nodes on this level
        levels.push_back({});
        for (int i = 0; i < size; i++) {
            TreeNode* node = q.front();
            q.pop();
            levels.back().push_back(node->val);
            if (node->left) q.push(node->left);
            if (node->right) q.push(node->right);
        }
    }
    return levels;
}`,
  },
  {
    key: 'graph-traversal', name: 'Graph traversal', topics: ['Graphs', 'BFS', 'DFS', 'Matrix'], time: 'O(V + E)', space: 'O(V)',
    summary: 'Visit everything reachable from a start and mark it as seen; breadth-first search also gives the fewest steps when every step costs the same.',
    cues: lines('Grids: islands, flood fill, rotting oranges', 'Connected components, reachability', 'Shortest path when all moves cost the same'),
    steps: lines('Mark the start as seen and put it in the queue', 'Take a node out and look at its neighbours', 'Mark a neighbour as seen when it goes into the queue',
      'To count components, start a search from every node not yet seen'),
    pitfalls: lines('Mark on entering the queue, not on leaving it, or nodes are added many times', 'Check the grid bounds before reading a cell', 'Recursive DFS overflows on large grids: use a queue or a stack'),
    variations: lines('Several starting points at once', 'Searching over states (word ladder)', 'Two-colouring to test for a bipartite graph', 'Cycle detection'),
    code: `// Fewest steps from (sr, sc) to (tr, tc) through open cells ('.'), or -1.
int shortestPath(const vector<string>& grid, int sr, int sc, int tr, int tc) {
    int rows = grid.size(), cols = grid[0].size();
    vector<vector<int>> dist(rows, vector<int>(cols, -1));
    queue<pair<int, int>> q;
    dist[sr][sc] = 0;
    q.push({sr, sc});
    const int dr[] = {1, -1, 0, 0}, dc[] = {0, 0, 1, -1};
    while (!q.empty()) {
        int r = q.front().first, c = q.front().second;
        q.pop();
        if (r == tr && c == tc) return dist[r][c];
        for (int d = 0; d < 4; d++) {
            int nr = r + dr[d], nc = c + dc[d];
            if (nr < 0 || nc < 0 || nr >= rows || nc >= cols) continue;
            if (grid[nr][nc] != '.' || dist[nr][nc] != -1) continue;
            dist[nr][nc] = dist[r][c] + 1;    // marked as it enters the queue
            q.push({nr, nc});
        }
    }
    return -1;
}`,
  },
  {
    key: 'topological-sort', name: 'Topological sort', topics: ['Graphs', 'Topological Sort'], time: 'O(V + E)', space: 'O(V + E)',
    summary: 'Order the nodes of a directed graph so that every edge points forward; when that cannot be done, the graph has a cycle.',
    cues: lines('Prerequisites, dependencies, build order', 'Is there a cycle in a directed graph?', 'Can every course be finished?'),
    steps: lines('Count the incoming edges of every node', 'Queue the nodes with none', 'Take one out, add it to the order, and remove its outgoing edges',
      'A node whose count reaches zero joins the queue; if some nodes never do, there is a cycle'),
    pitfalls: lines('Edge direction: the prerequisite points to the course that needs it', 'Nodes with no edges still belong in the order', 'There can be many valid orders'),
    variations: lines('Depth-first version with three colours', 'Smallest order alphabetically: a min-heap instead of a queue', 'Longest path in a DAG', 'Alien dictionary'),
    code: `// A valid order of nodes 0..n-1 for edges {from, to}, or an empty vector if there is a cycle.
vector<int> topologicalOrder(int n, const vector<pair<int, int>>& edges) {
    vector<vector<int>> next(n);
    vector<int> incoming(n, 0), order;
    for (const auto& edge : edges) {
        next[edge.first].push_back(edge.second);
        incoming[edge.second]++;
    }
    queue<int> ready;
    for (int v = 0; v < n; v++) if (incoming[v] == 0) ready.push(v);
    while (!ready.empty()) {
        int v = ready.front();
        ready.pop();
        order.push_back(v);
        for (int to : next[v]) if (--incoming[to] == 0) ready.push(to);
    }
    if ((int)order.size() < n) order.clear();     // some nodes never became free: a cycle
    return order;
}`,
  },
  {
    key: 'union-find', name: 'Union find', topics: ['Graphs', 'Union Find'], time: 'Nearly O(1) per operation', space: 'O(n)',
    summary: 'Keep items in groups that can be merged, and answer "are these two in the same group?" in almost constant time.',
    cues: lines('Connections are only ever added', 'Count the connected components', 'Find a cycle in an undirected graph, or build a minimum spanning tree (Kruskal)'),
    steps: lines('Every item starts as its own parent', 'find follows parents to the root and shortens the path on the way', 'unite joins the smaller group under the larger one'),
    pitfalls: lines('Compare roots, never the parent array directly', 'Without path compression and union by size it becomes slow', 'It cannot remove a connection'),
    variations: lines('Track the size of each group', 'Grid cells as ids: row * columns + column', 'Weighted version for ratios', 'Answering queries offline'),
    code: `struct DisjointSet {
    vector<int> parent, size;
    int groups;
    DisjointSet(int n) : parent(n), size(n, 1), groups(n) {
        for (int i = 0; i < n; i++) parent[i] = i;
    }
    int find(int x) {
        while (parent[x] != x) {
            parent[x] = parent[parent[x]];     // path compression
            x = parent[x];
        }
        return x;
    }
    // Joins the groups of a and b; false if they were already together.
    bool unite(int a, int b) {
        a = find(a);
        b = find(b);
        if (a == b) return false;
        if (size[a] < size[b]) swap(a, b);
        parent[b] = a;                         // the smaller group goes under the larger
        size[a] += size[b];
        groups--;
        return true;
    }
};`,
  },
  {
    key: 'dijkstra', name: 'Shortest path (Dijkstra)', topics: ['Graphs', 'Shortest Path', 'Heap'], time: 'O((V + E) log V)', space: 'O(V + E)',
    summary: 'When no edge weight is negative, always expand the closest node that is not settled yet; a min-heap finds it.',
    cues: lines('A weighted graph and the smallest cost, time or distance', 'All weights are zero or more', 'Network delay, cheapest route'),
    steps: lines('Distance to the source is 0, to everything else infinity', 'Pop the closest node from the heap; skip it if a shorter distance is already known',
      'For each edge, push the neighbour when the path through this node is shorter'),
    pitfalls: lines('A negative weight breaks it: use Bellman-Ford', 'Skip stale heap entries', 'Distances overflow int: use long long', 'A min-heap needs greater<>'),
    variations: lines('Keep a parent array to rebuild the path', '0-1 BFS with a deque when weights are only 0 or 1', 'A limit on stops: the state is (node, stops used)'),
    code: `// Shortest distance from source to every node; graph[u] holds {to, weight} with weight >= 0.
vector<long long> dijkstra(const vector<vector<pair<int, int>>>& graph, int source) {
    const long long INF = LLONG_MAX;
    vector<long long> dist(graph.size(), INF);
    priority_queue<pair<long long, int>, vector<pair<long long, int>>, greater<pair<long long, int>>> pq;
    dist[source] = 0;
    pq.push({0, source});
    while (!pq.empty()) {
        long long d = pq.top().first;
        int u = pq.top().second;
        pq.pop();
        if (d > dist[u]) continue;                 // an older, longer entry
        for (const auto& edge : graph[u]) {
            long long candidate = d + edge.second;
            if (candidate < dist[edge.first]) {
                dist[edge.first] = candidate;
                pq.push({candidate, edge.first});
            }
        }
    }
    return dist;
}`,
  },
  {
    key: 'backtracking', name: 'Backtracking', topics: ['Backtracking', 'Recursion'], time: 'Exponential', space: 'O(depth)',
    summary: 'Build a solution one choice at a time; when a branch cannot work, undo the last choice and try the next.',
    cues: lines('"All" subsets, permutations or combinations', 'Placing things under rules: N-Queens, Sudoku', 'The input is small (about 20 or fewer)'),
    steps: lines('Choose, explore, then undo the choice', 'At the goal, store a copy of what was built', 'Cut a branch as soon as a partial answer breaks a rule'),
    pitfalls: lines('Forgetting to undo', 'Storing a reference to the working list instead of a copy', 'Duplicates: sort, then skip equal values at the same depth'),
    variations: lines('Subsets', 'Permutations with a "used" array', 'Combination sum: pass the same index to reuse a value', 'Word search on a grid'),
    code: `// Every combination of candidates (each usable many times) that adds up to target.
void extend(const vector<int>& candidates, int start, int remaining, vector<int>& chosen, vector<vector<int>>& found) {
    if (remaining == 0) {
        found.push_back(chosen);                         // a copy of the current choices
        return;
    }
    for (int i = start; i < (int)candidates.size(); i++) {
        if (candidates[i] > remaining) continue;         // cut this branch
        chosen.push_back(candidates[i]);                 // choose
        extend(candidates, i, remaining - candidates[i], chosen, found);   // i again: reuse allowed
        chosen.pop_back();                               // undo
    }
}
vector<vector<int>> combinationSum(const vector<int>& candidates, int target) {
    vector<vector<int>> found;
    vector<int> chosen;
    extend(candidates, 0, target, chosen, found);
    return found;
}`,
  },
  {
    key: 'kadane', name: 'Kadane', topics: ['Arrays', 'Dynamic Programming'], time: 'O(n)', space: 'O(1)',
    summary: 'The best subarray ending here is either this element alone or this element added to the best one ending just before it.',
    cues: lines('Largest (or smallest) sum of a contiguous subarray', 'Best profit over one continuous period', 'Maximum product, with a small change'),
    steps: lines('current = max(x, current + x)', 'best = max(best, current)'),
    pitfalls: lines('An array of only negative numbers: start from the first element, not from 0', 'The subarray must not be empty unless the problem says so',
      'A circular array needs the total minus the smallest subarray as well'),
    variations: lines('Return the range, not only the sum', 'Maximum product: track both the largest and the smallest so far', 'Circular array', 'Best time to buy and sell a stock'),
    code: `// Largest sum of a non-empty contiguous subarray.
long long maxSubarray(const vector<int>& a) {
    long long current = a[0], best = a[0];
    for (int i = 1; i < (int)a.size(); i++) {
        current = max((long long)a[i], current + a[i]);   // start fresh or extend
        best = max(best, current);
    }
    return best;
}`,
  },
  {
    key: 'knapsack-01', name: '0/1 knapsack', topics: ['Dynamic Programming'], time: 'O(n × capacity)', space: 'O(capacity)',
    summary: 'Each item is taken once or not at all; the table holds the best value for every capacity as the items are considered one by one.',
    cues: lines('Choose a subset under a budget', 'Can some of the numbers add up to exactly this sum? (subset sum, equal partition)', 'Count the ways to reach a target using each item once'),
    steps: lines('best[c] is the best value with capacity c', 'For each item, go through the capacities from high to low', 'best[c] = max(best[c], best[c - weight] + value)'),
    pitfalls: lines('Going through capacities from low to high uses the same item again: that is the unbounded version', 'The table is as large as the capacity, so it must be modest',
      '"Exactly" and "at most" need different starting values'),
    variations: lines('Subset sum and equal partition with true or false', 'Target sum: count the ways', 'Two limits at once: a two-dimensional table'),
    code: `// Best total value of items that fit in the capacity, each item used at most once.
int knapsack(const vector<int>& weight, const vector<int>& value, int capacity) {
    vector<int> best(capacity + 1, 0);
    for (int i = 0; i < (int)weight.size(); i++)
        for (int c = capacity; c >= weight[i]; c--)          // downward: item i is used once
            best[c] = max(best[c], best[c - weight[i]] + value[i]);
    return best[capacity];
}`,
  },
  {
    key: 'unbounded-knapsack', name: 'Unbounded knapsack', topics: ['Dynamic Programming'], time: 'O(amount × items)', space: 'O(amount)',
    summary: 'Every item can be used as often as you like; the answer for a total is built from smaller totals in the same table.',
    cues: lines('Coins, rods, tiles: an unlimited supply of each kind', 'Fewest items to reach a total, or the number of ways to reach it', 'Greedy fails for some inputs'),
    steps: lines('best[0] is the answer for a total of 0', 'For each total from small to large, try every item that fits', 'best[total] comes from best[total - item]'),
    pitfalls: lines('Greedy with the largest coin is wrong for coins such as 1, 3, 4', 'Counting ways: loop over the coins on the outside, or each order is counted separately',
      'Use a value larger than any real answer as "impossible"'),
    variations: lines('Coin change II: number of combinations', 'Rod cutting', 'Perfect squares', 'Combination sum IV: here order matters'),
    code: `// Fewest coins that make the amount, or -1. Each coin can be used any number of times.
int fewestCoins(const vector<int>& coins, int amount) {
    const int INF = amount + 1;                  // more coins than any real answer
    vector<int> best(amount + 1, INF);
    best[0] = 0;
    for (int total = 1; total <= amount; total++)
        for (int coin : coins)
            if (coin <= total) best[total] = min(best[total], best[total - coin] + 1);
    return best[amount] >= INF ? -1 : best[amount];
}`,
  },
  {
    key: 'lis', name: 'Longest increasing subsequence', topics: ['Dynamic Programming', 'Binary Search'], time: 'O(n log n)', space: 'O(n)',
    summary: 'Keep the smallest possible last value for every length; each new value replaces the first of these that is not smaller, found by binary search.',
    cues: lines('Longest increasing or non-decreasing subsequence', 'Things that nest: envelopes, boxes, after sorting by one side', 'Fewest removals to make a sequence sorted'),
    steps: lines('tails starts empty', 'For each x, find the first tail that is >= x', 'If there is none, append x; otherwise replace that tail with x', 'The answer is the length of tails'),
    pitfalls: lines('tails is not the subsequence itself', 'Strictly increasing uses lower_bound; non-decreasing uses upper_bound', 'To print the subsequence, remember where each element came from'),
    variations: lines('The O(n²) table when you need counts', 'Number of longest increasing subsequences', 'Russian doll envelopes: width up, height down', 'Longest bitonic subsequence'),
    code: `// Length of the longest strictly increasing subsequence.
int longestIncreasing(const vector<int>& a) {
    vector<int> tails;                               // tails[k]: smallest last value of a run of length k + 1
    for (int x : a) {
        auto it = lower_bound(tails.begin(), tails.end(), x);
        if (it == tails.end()) tails.push_back(x);   // x extends the longest run
        else *it = x;                                // x is a better ending for that length
    }
    return tails.size();
}`,
  },
  {
    key: 'dp-strings', name: 'DP on strings', topics: ['Dynamic Programming', 'Strings'], time: 'O(n × m)', space: 'O(n × m)',
    summary: 'A table over the prefixes of two strings: each cell is answered from the cells for slightly shorter prefixes.',
    cues: lines('Two strings are compared or lined up: common subsequence, edit distance, interleaving', 'A palindrome question: compare the string with its reverse', 'Lengths up to a few thousand'),
    steps: lines('best[i][j] covers the first i characters of a and the first j of b', 'If the last characters match, extend best[i - 1][j - 1]',
      'Otherwise take the better of dropping a character from a or from b'),
    pitfalls: lines('The table index is one ahead of the string index', 'Fill in the first row and column: one string is empty there', 'Two rows are enough when only the number is needed'),
    variations: lines('Edit distance: insert, delete, replace', 'Longest palindromic subsequence', 'Shortest common supersequence', 'Wildcard and regular-expression matching'),
    code: `// Length of the longest common subsequence of a and b.
int longestCommonSubsequence(const string& a, const string& b) {
    int n = a.size(), m = b.size();
    vector<vector<int>> best(n + 1, vector<int>(m + 1, 0));   // best[i][j]: first i of a, first j of b
    for (int i = 1; i <= n; i++)
        for (int j = 1; j <= m; j++)
            best[i][j] = a[i - 1] == b[j - 1] ? best[i - 1][j - 1] + 1
                                             : max(best[i - 1][j], best[i][j - 1]);
    return best[n][m];
}`,
  },
  {
    key: 'dp-grids', name: 'DP on grids', topics: ['Dynamic Programming', 'Matrix'], time: 'O(rows × cols)', space: 'O(1) extra',
    summary: 'The answer for a cell depends on the cells you could have come from, usually the one above and the one to the left.',
    cues: lines('Count the paths, or find the cheapest one, moving only right and down', 'Obstacles on the grid', 'Largest square of ones, triangle'),
    steps: lines('Say what the value of a cell means', 'Fill the first row and the first column', 'Fill the rest row by row from the cells already known', 'The answer is in the last cell'),
    pitfalls: lines('An obstacle in the first row or column blocks everything after it', 'Path counts overflow quickly', 'If you may move in all four directions it is a graph problem, not this'),
    variations: lines('Unique paths with obstacles', 'Maximal square', 'Triangle: go from the bottom up', 'Cherry pickup: two walkers at once'),
    code: `// Smallest sum along a path from the top-left to the bottom-right, moving right or down.
int minPathSum(vector<vector<int>> grid) {
    int rows = grid.size(), cols = grid[0].size();
    for (int r = 0; r < rows; r++)
        for (int c = 0; c < cols; c++) {
            if (r == 0 && c == 0) continue;
            int up = r > 0 ? grid[r - 1][c] : INT_MAX;
            int left = c > 0 ? grid[r][c - 1] : INT_MAX;
            grid[r][c] += min(up, left);          // cheapest way to arrive here
        }
    return grid[rows - 1][cols - 1];
}`,
  },
  {
    key: 'greedy', name: 'Greedy choice', topics: ['Greedy', 'Sorting', 'Intervals'], time: 'O(n log n)', space: 'O(1) extra',
    summary: 'Take the choice that looks best right now, when you can argue that it never rules out a best overall answer.',
    cues: lines('Sorting by one key makes the next choice obvious', 'The largest number of things you can fit, or the fewest you need', 'Swapping any other choice for yours never makes the result worse'),
    steps: lines('Find the key to sort by', 'Go through the items in that order', 'Take an item when it fits with what you already took',
      'Convince yourself with an exchange argument, or test against a brute force on small inputs'),
    pitfalls: lines('A greedy rule without a reason is a guess', 'The wrong key: for intervals it is usually the end, not the start', 'Coin change with arbitrary coins is not greedy'),
    variations: lines('Jump game: the furthest index you can reach', 'Gas station', 'Fewest arrows to burst balloons', 'Assign cookies'),
    code: `// Largest number of intervals {start, end} that do not overlap (touching ends are fine).
int maxNonOverlapping(vector<pair<int, int>> intervals) {
    sort(intervals.begin(), intervals.end(), [](const pair<int, int>& a, const pair<int, int>& b) { return a.second < b.second; });
    int count = 0;
    long long lastEnd = LLONG_MIN;
    for (const auto& interval : intervals) {
        if (interval.first >= lastEnd) {       // finishing earliest leaves the most room
            count++;
            lastEnd = interval.second;
        }
    }
    return count;
}`,
  },
];

// One pattern as the library shows it: a built-in, your edited copy of one, or one of your own.
export type Entry = Pick<Pattern, 'name' | 'summary' | 'cues' | 'steps' | 'pitfalls' | 'variations' | 'language' | 'code' | 'time' | 'space' | 'topics'> & {
  key: string; origin: 'built-in' | 'edited' | 'own'; record?: Pattern;
};
const known = new Set(builtIns.map(pattern => pattern.key));
// The built-in patterns in learning order, with your edits applied and removed ones left out, then your own.
export function library(d: Dsa): Entry[] {
  const records = Object.values(d.patterns);
  const edits = new Map(records.filter(record => known.has(record.base)).map(record => [record.base, record]));
  const shipped = builtIns.flatMap((pattern): Entry[] => {
    const record = edits.get(pattern.key);
    if (record?.hidden) return [];
    return [record ? { ...record, key: pattern.key, origin: 'edited', record } : { ...pattern, language: 'C++', origin: 'built-in' }];
  });
  const own = records.filter(record => !known.has(record.base)).sort((a, b) => a.name.localeCompare(b.name))
    .map((record): Entry => ({ ...record, key: record.id, origin: 'own', record }));
  return [...shipped, ...own];
}
export const hiddenBuiltIns = (d: Dsa) => builtIns.filter(pattern => Object.values(d.patterns).some(record => record.base === pattern.key && record.hidden));
export const findEntry = (entries: Entry[], name: string) => entries.find(entry => entry.name.toLowerCase() === name.trim().toLowerCase());
// A pattern's points are written one per line.
export const points = (text: string) => text.split('\n').map(line => line.trim()).filter(Boolean);

// ---------- Changing the library ----------
// What the pattern editor works on.
export type Draft = Pick<Pattern, 'name' | 'summary' | 'cues' | 'steps' | 'pitfalls' | 'variations' | 'language' | 'code' | 'time' | 'space' | 'topics'>;
const text = ['name', 'summary', 'cues', 'steps', 'pitfalls', 'variations', 'code', 'time', 'space'] as const;
const shipped = (key: string) => builtIns.find(pattern => pattern.key === key);
const recordsFor = (d: Dsa, key: string) => Object.values(d.patterns).filter(record => record.base === key);
// A built-in pattern as an editor draft, and whether a draft still says exactly what the built-in says.
const draftOf = (pattern: BuiltIn): Draft => ({ ...Object.fromEntries(text.map(field => [field, pattern[field]])), language: 'C++', topics: [...pattern.topics] } as Draft);
const unchanged = (draft: Draft, pattern: BuiltIn) => text.every(field => draft[field] === pattern[field]) && draft.language === 'C++' &&
  draft.topics.join('\n') === pattern.topics.join('\n');
// Saves the editor's draft and returns the entry's key. Editing a built-in pattern stores your copy of it (and drops the copy again
// when it matches the original); anything else is a pattern of your own. A new name follows through to the problems that carry it.
export function savePattern(d: Dsa, key: string | undefined, draft: Draft, now = Date.now()) {
  const entry = key ? library(d).find(candidate => candidate.key === key) : undefined;
  const next: Draft = { ...draft, name: draft.name.trim(), topics: [...draft.topics] };
  const builtIn = entry ? shipped(entry.key) : undefined;
  if (entry && entry.name !== next.name) renameTag(d, 'patterns', entry.name, next.name);
  if (builtIn && unchanged(next, builtIn)) {
    recordsFor(d, builtIn.key).forEach(record => delete d.patterns[record.id]);
    return builtIn.key;
  }
  if (entry?.record) {
    Object.assign(d.patterns[entry.record.id], next, { updated: now });
    return entry.key;
  }
  const record: Pattern = { ...blankPattern(), ...next, base: builtIn?.key ?? '', created: now, updated: now };
  d.patterns[record.id] = record;
  return builtIn?.key ?? record.id;
}
// Takes a pattern out of the library. A built-in one can be restored later; one of your own is deleted. Problems keep the name as a plain tag.
export function removePattern(d: Dsa, key: string, now = Date.now()) {
  const builtIn = shipped(key);
  if (!builtIn) {
    delete d.patterns[key];
    return;
  }
  const records = recordsFor(d, key);
  records.forEach(record => Object.assign(record, { hidden: true, updated: now }));
  if (records.length) return;
  const record: Pattern = { ...blankPattern(), ...draftOf(builtIn), base: key, hidden: true, created: now, updated: now };
  d.patterns[record.id] = record;
}
// Brings a removed built-in pattern back, with your edits if it had any.
export function restorePattern(d: Dsa, key: string, now = Date.now()) {
  const builtIn = shipped(key);
  if (!builtIn) return;
  for (const record of recordsFor(d, key)) {
    if (unchanged(record, builtIn)) delete d.patterns[record.id];
    else Object.assign(record, { hidden: false, updated: now });
  }
}
// Back to the pattern as it ships. Problems tagged with your name for it get the original name again.
export function resetPattern(d: Dsa, key: string) {
  const builtIn = shipped(key);
  if (!builtIn) return;
  for (const record of recordsFor(d, key)) {
    renameTag(d, 'patterns', record.name, builtIn.name);
    delete d.patterns[record.id];
  }
}
