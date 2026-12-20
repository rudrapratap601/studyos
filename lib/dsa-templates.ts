// The code templates that ship with StudyOS: implementations worth having at hand, as opposed to the pattern library,
// which is about recognising what a problem needs. Each one is C++ that assumes <bits/stdc++.h> and `using namespace std;`,
// compiles as C++11 and is checked by compiling and running it (tests/templates.test.ts).
// Members can edit any entry (stored as their own record) or add templates of their own, in any language.
import { blankTemplate, type Dsa, type Template } from './dsa';

export type BuiltInTemplate = {
  key: string; name: string; group: string; summary: string; notes: string; code: string; time: string; space: string; patterns: string[];
};
const lines = (...points: string[]) => points.join('\n');

export const builtInTemplates: BuiltInTemplate[] = [
  {
    key: 'contest-starter', name: 'Contest starter', group: 'Setup', time: '', space: '', patterns: [],
    summary: 'The file to start a contest solution from: fast input and output, the usual typedef, and one solve() per test case.',
    notes: lines('Replace the body of solve() with your solution; everything else stays', 'After sync_with_stdio(false), do not mix cin and cout with scanf and printf',
      'Print "\\n" rather than endl: endl flushes the output every time and can cost a time limit',
      'Use long long as soon as a sum or a product can pass 2 × 10^9'),
    code: `#include <bits/stdc++.h>
using namespace std;

typedef long long ll;

void solve() {
    int n;
    cin >> n;
    vector<ll> a(n);
    for (ll& x : a) cin >> x;
    ll sum = 0;
    for (ll x : a) sum += x;
    cout << sum << "\\n";
}

int main() {
    ios::sync_with_stdio(false);    // cin and cout stop syncing with scanf and printf
    cin.tie(nullptr);               // cin no longer flushes cout before every read
    int tests = 1;
    // cin >> tests;                // uncomment when the input starts with the number of test cases
    while (tests--) solve();
    return 0;
}`,
  },
  {
    key: 'prefix-2d', name: '2-D prefix sums', group: 'Arrays', time: 'O(rows × cols) to build, O(1) per query', space: 'O(rows × cols)', patterns: ['Prefix sum'],
    summary: 'The sum of any rectangle of a grid in constant time, after one pass over the grid.',
    notes: lines('The table has one extra row and column of zeros, so no query needs a special case at the border',
      'Inclusion and exclusion: add the big rectangle, take away the strips above and to the left, add back the corner taken away twice',
      'For a grid that changes, use a 2-D Fenwick tree instead'),
    code: `// Sum of any rectangle of a grid in O(1), after O(rows x cols) preparation.
struct PrefixGrid {
    vector<vector<long long>> pre;      // pre[r][c] = sum of the rectangle from (0, 0) to (r - 1, c - 1)

    explicit PrefixGrid(const vector<vector<int>>& grid) {
        int rows = grid.size(), cols = rows ? (int)grid[0].size() : 0;
        pre.assign(rows + 1, vector<long long>(cols + 1, 0));
        for (int r = 0; r < rows; r++)
            for (int c = 0; c < cols; c++)
                pre[r + 1][c + 1] = grid[r][c] + pre[r][c + 1] + pre[r + 1][c] - pre[r][c];
    }
    // Sum of rows r1..r2 and columns c1..c2, both ends included.
    long long sum(int r1, int c1, int r2, int c2) const {
        return pre[r2 + 1][c2 + 1] - pre[r1][c2 + 1] - pre[r2 + 1][c1] + pre[r1][c1];
    }
};`,
  },
  {
    key: 'difference-array', name: 'Difference array', group: 'Arrays', time: 'O(1) per update, O(n) to build', space: 'O(n)', patterns: ['Prefix sum'],
    summary: 'Add a value to every element of a range in constant time, then read the finished array once.',
    notes: lines('It is the reverse of a prefix sum: mark where a change starts and where it stops, then take a running sum',
      'All updates must come before the read. For updates mixed with queries, use a Fenwick or segment tree',
      'Typical uses: bookings over time, overlapping intervals, "how many ranges cover each point"'),
    code: `// Add a value to every element of a range in O(1); read the final array once at the end.
struct DifferenceArray {
    vector<long long> diff;

    explicit DifferenceArray(int n) : diff(n + 1, 0) {}
    // Adds value to positions l..r, both ends included.
    void add(int l, int r, long long value) {
        diff[l] += value;
        diff[r + 1] -= value;
    }
    // The array after every update: a running sum of the differences.
    vector<long long> build() const {
        vector<long long> result(diff.size() - 1);
        long long running = 0;
        for (size_t i = 0; i + 1 < diff.size(); i++) {
            running += diff[i];
            result[i] = running;
        }
        return result;
    }
};`,
  },
  {
    key: 'coordinate-compression', name: 'Coordinate compression', group: 'Arrays', time: 'O(n log n)', space: 'O(n)', patterns: [],
    summary: 'Replaces large or sparse values by their rank, so they can index an array, a Fenwick tree or a segment tree.',
    notes: lines('Only the order of the values survives, not the distances between them', 'Equal values get the same rank',
      'Keep the sorted list if you need to turn a rank back into the original value'),
    code: `// Replaces each value by its rank among the distinct values (0, 1, 2, ...), keeping the order.
vector<int> compress(const vector<long long>& values) {
    vector<long long> sorted(values);
    sort(sorted.begin(), sorted.end());
    sorted.erase(unique(sorted.begin(), sorted.end()), sorted.end());
    vector<int> rank(values.size());
    for (size_t i = 0; i < values.size(); i++)
        rank[i] = lower_bound(sorted.begin(), sorted.end(), values[i]) - sorted.begin();
    return rank;
}`,
  },
  {
    key: 'merge-sort-inversions', name: 'Merge sort and counting inversions', group: 'Arrays', time: 'O(n log n)', space: 'O(n)', patterns: [],
    summary: 'Merge sort written out, counting on the way how many pairs are in the wrong order.',
    notes: lines('When an element of the right half is placed first, it jumps over everything still waiting in the left half: that many inversions at once',
      'Use <= when taking from the left, so equal elements are not counted and the sort stays stable',
      'The same skeleton answers "count pairs with a[i] > 2 * a[j]" and "smaller elements to the right"'),
    code: `// Sorts a[lo, hi) and returns the number of pairs i < j with a[i] > a[j].
long long sortAndCount(vector<int>& a, vector<int>& buffer, int lo, int hi) {
    if (hi - lo < 2) return 0;
    int mid = lo + (hi - lo) / 2;
    long long count = sortAndCount(a, buffer, lo, mid) + sortAndCount(a, buffer, mid, hi);
    int i = lo, j = mid, k = lo;
    while (i < mid && j < hi) {
        if (a[i] <= a[j]) buffer[k++] = a[i++];
        else {
            buffer[k++] = a[j++];
            count += mid - i;           // everything still waiting on the left is larger
        }
    }
    while (i < mid) buffer[k++] = a[i++];
    while (j < hi) buffer[k++] = a[j++];
    copy(buffer.begin() + lo, buffer.begin() + hi, a.begin() + lo);
    return count;
}

long long countInversions(vector<int> a) {
    vector<int> buffer(a.size());
    return sortAndCount(a, buffer, 0, a.size());
}`,
  },
  {
    key: 'quickselect', name: 'Quickselect', group: 'Arrays', time: 'O(n) on average, O(n²) at worst', space: 'O(1)', patterns: ['Top K elements'],
    summary: 'The k-th smallest element without sorting the whole array.',
    notes: lines('A random pivot is what keeps the average linear; a fixed pivot is slow on sorted input', 'It reorders its copy of the array: everything before position k ends up no larger than a[k]',
      'In a contest, nth_element(a.begin(), a.begin() + k, a.end()) does the same job', 'For the k-th largest, ask for position n - k'),
    code: `// The k-th smallest value (k = 0 is the minimum) in O(n) on average, without sorting everything.
int kthSmallest(vector<int> a, int k) {
    int lo = 0, hi = (int)a.size() - 1;
    while (lo < hi) {
        int pivot = a[lo + rand() % (hi - lo + 1)];
        int i = lo, j = hi;
        while (i <= j) {
            while (a[i] < pivot) i++;
            while (a[j] > pivot) j--;
            if (i <= j) swap(a[i++], a[j--]);
        }
        if (k <= j) hi = j;             // the answer is in the left part
        else if (k >= i) lo = i;        // the answer is in the right part
        else break;                     // k sits between the two parts, on the pivot value
    }
    return a[k];
}`,
  },
  {
    key: 'fenwick', name: 'Fenwick tree', group: 'Data structures', time: 'O(log n) per update and query', space: 'O(n)', patterns: ['Prefix sum'],
    summary: 'Prefix sums over an array that keeps changing: add to one position and read any range sum, both in logarithmic time.',
    notes: lines('i & -i is the lowest set bit of i: it is the length of the block a node is responsible for',
      'Reach for it before a segment tree whenever the operation is a sum or a count: it is shorter and faster',
      'With coordinate compression it counts "how many values so far are smaller than x"', 'It cannot answer a range minimum: that needs a segment tree'),
    code: `// Fenwick tree (binary indexed tree): point update and prefix sum, both O(log n).
struct Fenwick {
    int n;
    vector<long long> tree;             // 1-based inside

    explicit Fenwick(int size) : n(size), tree(size + 1, 0) {}
    // Adds delta to position i (0-based).
    void add(int i, long long delta) {
        for (i++; i <= n; i += i & -i) tree[i] += delta;
    }
    // Sum of positions 0..i, both included; prefix(-1) is 0.
    long long prefix(int i) const {
        long long sum = 0;
        for (i++; i > 0; i -= i & -i) sum += tree[i];
        return sum;
    }
    // Sum of positions l..r, both included.
    long long range(int l, int r) const { return prefix(r) - prefix(l - 1); }
};`,
  },
  {
    key: 'segment-tree', name: 'Segment tree', group: 'Data structures', time: 'O(n) to build, O(log n) per update and query', space: 'O(n)', patterns: [],
    summary: 'Change one element and ask about any range in logarithmic time. Written for sums; two lines turn it into minimum or maximum.',
    notes: lines('For a minimum: combine returns min(a, b) and neutral is LLONG_MAX. For a maximum: max(a, b) and LLONG_MIN',
      'The leaves sit at positions n to 2n - 1 and node i covers its children 2i and 2i + 1', 'query takes both ends included',
      'When whole ranges must be updated at once, use the lazy version'),
    code: `// Segment tree: change one element and query any range in O(log n). Shown for sums;
// for a minimum or a maximum change combine() and neutral.
struct SegmentTree {
    int n;
    vector<long long> tree;             // leaves at n .. 2n - 1, node i covers nodes 2i and 2i + 1
    const long long neutral = 0;        // the value that changes nothing: 0 for a sum, LLONG_MAX for a minimum
    long long combine(long long a, long long b) const { return a + b; }

    explicit SegmentTree(const vector<long long>& values) : n(values.size()), tree(2 * values.size()) {
        for (int i = 0; i < n; i++) tree[n + i] = values[i];
        for (int i = n - 1; i > 0; i--) tree[i] = combine(tree[2 * i], tree[2 * i + 1]);
    }
    // Sets position i to value.
    void update(int i, long long value) {
        for (tree[i += n] = value; i > 1; i /= 2) tree[i / 2] = combine(tree[i & ~1], tree[i | 1]);
    }
    // The result over positions l..r, both included.
    long long query(int l, int r) const {
        long long left = neutral, right = neutral;
        for (l += n, r += n + 1; l < r; l /= 2, r /= 2) {
            if (l & 1) left = combine(left, tree[l++]);
            if (r & 1) right = combine(tree[--r], right);
        }
        return combine(left, right);
    }
};`,
  },
  {
    key: 'lazy-segment-tree', name: 'Segment tree with lazy propagation', group: 'Data structures', time: 'O(log n) per update and query', space: 'O(n)', patterns: [],
    summary: 'Add a value to a whole range and read a range sum, both in logarithmic time, by postponing work until a node is actually visited.',
    notes: lines('pending[node] is an addition that the node has taken in but its children have not', 'Always push before going down into the children, and recompute the node on the way back up',
      'For "set a range to a value" keep a separate flag that says whether an assignment is waiting',
      'Check that the point updates of a plain segment tree are not enough before writing this one'),
    code: `// Segment tree with lazy propagation: add a value to a whole range and read a range sum, both in O(log n).
struct LazySegmentTree {
    int n;
    vector<long long> sum, pending;     // pending[node]: an addition not yet passed down to the children

    explicit LazySegmentTree(int size) : n(size), sum(4 * size, 0), pending(4 * size, 0) {}

    void apply(int node, int lo, int hi, long long value) {
        sum[node] += value * (hi - lo + 1);
        pending[node] += value;
    }
    void push(int node, int lo, int hi) {
        if (!pending[node]) return;
        int mid = lo + (hi - lo) / 2;
        apply(2 * node, lo, mid, pending[node]);
        apply(2 * node + 1, mid + 1, hi, pending[node]);
        pending[node] = 0;
    }
    void add(int l, int r, long long value, int node, int lo, int hi) {
        if (r < lo || hi < l) return;
        if (l <= lo && hi <= r) {
            apply(node, lo, hi, value);
            return;
        }
        push(node, lo, hi);
        int mid = lo + (hi - lo) / 2;
        add(l, r, value, 2 * node, lo, mid);
        add(l, r, value, 2 * node + 1, mid + 1, hi);
        sum[node] = sum[2 * node] + sum[2 * node + 1];
    }
    long long query(int l, int r, int node, int lo, int hi) {
        if (r < lo || hi < l) return 0;
        if (l <= lo && hi <= r) return sum[node];
        push(node, lo, hi);
        int mid = lo + (hi - lo) / 2;
        return query(l, r, 2 * node, lo, mid) + query(l, r, 2 * node + 1, mid + 1, hi);
    }
    // Both ends included.
    void add(int l, int r, long long value) { add(l, r, value, 1, 0, n - 1); }
    long long query(int l, int r) { return query(l, r, 1, 0, n - 1); }
};`,
  },
  {
    key: 'sparse-table', name: 'Sparse table', group: 'Data structures', time: 'O(n log n) to build, O(1) per query', space: 'O(n log n)', patterns: [],
    summary: 'The minimum of any range in constant time, for an array that does not change.',
    notes: lines('Two overlapping blocks of length 2^k cover any range, and for a minimum the overlap does no harm',
      'That is why it works for min, max and gcd but not for sums', 'If the array changes, use a segment tree'),
    code: `// Sparse table: the minimum of any range in O(1) after O(n log n) preparation. The array must not change.
struct SparseTable {
    vector<vector<int>> table;          // table[k][i] = minimum of the 2^k elements starting at i
    vector<int> logOf;

    explicit SparseTable(const vector<int>& a) {
        int n = a.size();
        logOf.assign(n + 1, 0);
        for (int i = 2; i <= n; i++) logOf[i] = logOf[i / 2] + 1;
        table.assign(logOf[n] + 1, a);
        for (int k = 1; k <= logOf[n]; k++)
            for (int i = 0; i + (1 << k) <= n; i++)
                table[k][i] = min(table[k - 1][i], table[k - 1][i + (1 << (k - 1))]);
    }
    // Minimum of positions l..r, both included.
    int query(int l, int r) const {
        int k = logOf[r - l + 1];
        return min(table[k][l], table[k][r - (1 << k) + 1]);
    }
};`,
  },
  {
    key: 'trie', name: 'Trie', group: 'Data structures', time: 'O(length) per word', space: 'O(total letters × 26)', patterns: [],
    summary: 'A tree of letters: insert a word, look one up, or ask whether any word starts with a prefix, each in time that depends only on the length of the word.',
    notes: lines('Nodes live in one vector and point to each other by index, so there is nothing to free', 'For other alphabets change 26 and the way a character becomes an index',
      'Store a count in each node to answer "how many words start with this prefix"',
      'A trie over the bits of numbers, highest bit first, finds the maximum XOR of two numbers'),
    code: `// Trie over lowercase letters: insert a word, look one up, or ask whether any word starts with a prefix.
struct Trie {
    struct Node {
        int next[26];
        bool word;
        Node() : word(false) { fill(next, next + 26, -1); }
    };
    vector<Node> nodes;

    Trie() : nodes(1) {}
    void insert(const string& word) {
        int at = 0;
        for (char ch : word) {
            int c = ch - 'a';
            if (nodes[at].next[c] < 0) {
                nodes[at].next[c] = nodes.size();
                nodes.push_back(Node());
            }
            at = nodes[at].next[c];
        }
        nodes[at].word = true;
    }
    // The node the text ends on, or -1 when no word goes that way.
    int walk(const string& text) const {
        int at = 0;
        for (char ch : text) {
            at = nodes[at].next[ch - 'a'];
            if (at < 0) return -1;
        }
        return at;
    }
    bool contains(const string& word) const {
        int at = walk(word);
        return at >= 0 && nodes[at].word;
    }
    bool startsWith(const string& prefix) const { return walk(prefix) >= 0; }
};`,
  },
  {
    key: 'lru-cache', name: 'LRU cache', group: 'Data structures', time: 'O(1) per get and put', space: 'O(capacity)', patterns: [],
    summary: 'A cache that throws out whatever was used longest ago. A linked list keeps the order of use and a hash map finds a key’s place in the list.',
    notes: lines('splice moves a list node to the front without copying it and without spoiling the iterators in the map',
      'Both get and put count as a use', 'Erase from the map before popping from the list: the key is read from the node that is about to go'),
    code: `// Least-recently-used cache: get and put in O(1). A list keeps the order of use, a map finds the list node.
class LRUCache {
    int capacity;
    list<pair<int, int>> order;         // key and value, most recently used at the front
    unordered_map<int, list<pair<int, int>>::iterator> where;

public:
    explicit LRUCache(int capacity) : capacity(capacity) {}

    int get(int key) {
        auto found = where.find(key);
        if (found == where.end()) return -1;
        order.splice(order.begin(), order, found->second);      // move to the front without copying
        return found->second->second;
    }
    void put(int key, int value) {
        if (capacity <= 0) return;
        auto found = where.find(key);
        if (found != where.end()) {
            found->second->second = value;
            order.splice(order.begin(), order, found->second);
            return;
        }
        if ((int)order.size() == capacity) {
            where.erase(order.back().first);
            order.pop_back();
        }
        order.push_front(make_pair(key, value));
        where[key] = order.begin();
    }
};`,
  },
  {
    key: 'monotonic-deque', name: 'Monotonic deque', group: 'Data structures', time: 'O(n)', space: 'O(k)', patterns: ['Sliding window', 'Monotonic stack'],
    summary: 'The maximum of every window of k elements in one pass. The deque keeps only the elements that can still become a maximum.',
    notes: lines('Store indices, not values: the index says when an element has slid out of the window', 'Each index is pushed once and popped at most once, so the whole pass is linear',
      'For minimums, pop while the back is greater than or equal to the new element', 'The same idea speeds up DP of the form best[i] = value[i] + max of the previous k'),
    code: `// Maximum of every window of k consecutive elements in O(n). The deque holds indices whose values
// decrease from front to back, so the front is always the maximum of the current window.
vector<int> windowMaximums(const vector<int>& a, int k) {
    vector<int> result;
    deque<int> candidates;
    for (int i = 0; i < (int)a.size(); i++) {
        while (!candidates.empty() && a[candidates.back()] <= a[i]) candidates.pop_back();    // can never be a maximum again
        candidates.push_back(i);
        if (candidates.front() <= i - k) candidates.pop_front();                              // slid out of the window
        if (i >= k - 1) result.push_back(a[candidates.front()]);
    }
    return result;
}`,
  },
  {
    key: 'custom-heap', name: 'Heap with your own order', group: 'Data structures', time: 'O(log n) per push and pop', space: 'O(n)', patterns: ['Top K elements'],
    summary: 'A priority queue ordered by a rule of your own, with the comparison written the right way round.',
    notes: lines('The comparison says which of two items comes out later. "a.cost > b.cost" therefore gives the cheapest first: a min-heap',
      'For plain numbers, priority_queue<int, vector<int>, greater<int>> is a min-heap', 'A pair compares by first, then by second, so pair<cost, node> needs no comparison of its own',
      'There is no decrease-key: push the better entry and skip the stale one when it comes out'),
    code: `// A priority queue ordered by your own rule. The comparison says which of two items comes out LATER,
// so "a.cost > b.cost" makes the cheapest item come out first.
struct Task {
    int cost;
    string name;
};
struct Dearer {
    bool operator()(const Task& a, const Task& b) const { return a.cost > b.cost; }
};

// The names from cheapest to dearest.
vector<string> byCost(const vector<Task>& tasks) {
    priority_queue<Task, vector<Task>, Dearer> heap(tasks.begin(), tasks.end());
    vector<string> order;
    while (!heap.empty()) {
        order.push_back(heap.top().name);
        heap.pop();
    }
    return order;
}`,
  },
  {
    key: 'bellman-ford', name: 'Bellman–Ford', group: 'Graphs', time: 'O(V × E)', space: 'O(V)', patterns: ['Shortest path (Dijkstra)'],
    summary: 'Shortest paths from one node when edges can be negative, and a way to notice a negative cycle.',
    notes: lines('A shortest path has at most V - 1 edges, so V - 1 rounds over all edges settle everything', 'If a round after that still improves a distance, a negative cycle can be reached',
      'Nodes that cannot be reached keep the value LLONG_MAX', 'Limiting the rounds to K, each working from a copy of the previous round, answers "at most K edges"'),
    code: `struct Edge {
    int from, to;
    long long weight;
};

// Shortest distances from source with negative edges allowed, in O(V x E).
// Returns an empty vector when a negative cycle can be reached from the source.
vector<long long> bellmanFord(int n, const vector<Edge>& edges, int source) {
    const long long INF = LLONG_MAX;
    vector<long long> dist(n, INF);
    dist[source] = 0;
    for (int round = 0; round < n; round++) {
        bool changed = false;
        for (const Edge& e : edges) {
            if (dist[e.from] == INF || dist[e.from] + e.weight >= dist[e.to]) continue;
            dist[e.to] = dist[e.from] + e.weight;
            changed = true;
        }
        if (!changed) return dist;      // settled
    }
    return vector<long long>();         // still improving after n rounds: a negative cycle
}`,
  },
  {
    key: 'floyd-warshall', name: 'Floyd–Warshall', group: 'Graphs', time: 'O(V³)', space: 'O(V²)', patterns: [],
    summary: 'The shortest distance between every pair of nodes, in three nested loops. Fine up to a few hundred nodes.',
    notes: lines('The loop over the middle node k has to be the outermost one', 'Start with the edge weights, INF where there is no edge and 0 on the diagonal',
      'A negative number on the diagonal afterwards means a negative cycle', 'With true and false instead of distances it gives reachability between every pair'),
    code: `// Shortest distance between every pair of nodes in O(V^3). dist[i][j] starts as the weight of the edge
// from i to j, INF where there is no edge, and 0 on the diagonal.
const long long INF = LLONG_MAX / 4;

void floydWarshall(vector<vector<long long>>& dist) {
    int n = dist.size();
    for (int k = 0; k < n; k++)         // the middle node must be the outermost loop
        for (int i = 0; i < n; i++)
            for (int j = 0; j < n; j++)
                if (dist[i][k] < INF && dist[k][j] < INF && dist[i][k] + dist[k][j] < dist[i][j])
                    dist[i][j] = dist[i][k] + dist[k][j];
}`,
  },
  {
    key: 'kruskal', name: 'Minimum spanning tree (Kruskal)', group: 'Graphs', time: 'O(E log E)', space: 'O(V)', patterns: ['Union find', 'Greedy choice'],
    summary: 'The cheapest set of edges that connects every node: take edges from cheapest to dearest and skip any that would close a cycle.',
    notes: lines('Union find answers "are these two already connected?" in almost constant time', 'A spanning tree of V nodes has exactly V - 1 edges: fewer means the graph is not connected',
      'For a dense graph given as a matrix, Prim’s algorithm in O(V²) is simpler', 'Sorting the other way round gives the maximum spanning tree'),
    code: `struct WeightedEdge {
    int a, b;
    long long weight;
};

int findRoot(vector<int>& parent, int x) {
    while (parent[x] != x) x = parent[x] = parent[parent[x]];       // halve the path on the way up
    return x;
}

// Total weight of a minimum spanning tree, or -1 when the graph is not connected.
long long spanningTreeWeight(int n, vector<WeightedEdge> edges) {
    sort(edges.begin(), edges.end(), [](const WeightedEdge& x, const WeightedEdge& y) { return x.weight < y.weight; });
    vector<int> parent(n);
    for (int i = 0; i < n; i++) parent[i] = i;
    long long total = 0;
    int used = 0;
    for (const WeightedEdge& e : edges) {
        int a = findRoot(parent, e.a), b = findRoot(parent, e.b);
        if (a == b) continue;           // already connected: this edge would close a cycle
        parent[a] = b;
        total += e.weight;
        used++;
    }
    return used == n - 1 ? total : -1;
}`,
  },
  {
    key: 'lca', name: 'Lowest common ancestor', group: 'Graphs', time: 'O(n log n) to build, O(log n) per query', space: 'O(n log n)', patterns: ['Tree DFS'],
    summary: 'The lowest node that is an ancestor of two given nodes, by jumping up the tree in powers of two.',
    notes: lines('up[k][v] is the ancestor 2^k steps above v, built from up[k - 1] twice', 'First lift the deeper node to the same depth, then lift both for as long as their ancestors differ',
      'The distance between a and b is depth[a] + depth[b] - 2 × depth[lca]', 'The same table answers "the k-th ancestor of v" by following the bits of k'),
    code: `// Lowest common ancestor by binary lifting: O(n log n) to prepare, O(log n) per query.
// The tree is given as adjacency lists.
struct LCA {
    int levels;
    vector<int> depth;
    vector<vector<int>> up;             // up[k][v] = the ancestor 2^k steps above v (the root points to itself)

    LCA(const vector<vector<int>>& tree, int root) {
        int n = tree.size();
        levels = 1;
        while ((1 << levels) < n) levels++;
        depth.assign(n, 0);
        up.assign(levels, vector<int>(n, root));
        vector<int> order(1, root);     // breadth-first, so a parent is always handled before its children
        for (size_t at = 0; at < order.size(); at++) {
            int v = order[at];
            for (int next : tree[v]) {
                if (next == up[0][v]) continue;
                up[0][next] = v;
                depth[next] = depth[v] + 1;
                order.push_back(next);
            }
        }
        for (int k = 1; k < levels; k++)
            for (int v = 0; v < n; v++) up[k][v] = up[k - 1][up[k - 1][v]];
    }
    int query(int a, int b) const {
        if (depth[a] < depth[b]) swap(a, b);
        for (int k = levels - 1; k >= 0; k--)
            if (depth[a] - (1 << k) >= depth[b]) a = up[k][a];      // lift a to the depth of b
        if (a == b) return a;
        for (int k = levels - 1; k >= 0; k--)
            if (up[k][a] != up[k][b]) {                             // jump while the ancestors still differ
                a = up[k][a];
                b = up[k][b];
            }
        return up[0][a];
    }
};`,
  },
  {
    key: 'bipartite', name: 'Bipartite check', group: 'Graphs', time: 'O(V + E)', space: 'O(V)', patterns: ['Graph traversal'],
    summary: 'Can the nodes be split into two groups so that every edge runs between the groups? Colour the graph with two colours and see whether it works.',
    notes: lines('A graph is bipartite exactly when it has no cycle of odd length', 'Start a new search from every node that has no colour yet: the graph may be in several pieces',
      'Signs that a problem is this one: two teams, enemies, "no two neighbours alike"'),
    code: `// Colours every node 0 or 1 so that neighbours differ. Returns false when that is impossible,
// which happens exactly when the graph has a cycle of odd length.
bool twoColour(const vector<vector<int>>& graph, vector<int>& colour) {
    int n = graph.size();
    colour.assign(n, -1);
    for (int start = 0; start < n; start++) {
        if (colour[start] != -1) continue;
        colour[start] = 0;
        queue<int> waiting;
        waiting.push(start);
        while (!waiting.empty()) {
            int v = waiting.front();
            waiting.pop();
            for (int next : graph[v]) {
                if (colour[next] == colour[v]) return false;
                if (colour[next] != -1) continue;
                colour[next] = 1 - colour[v];
                waiting.push(next);
            }
        }
    }
    return true;
}`,
  },
  {
    key: 'kmp', name: 'KMP string search', group: 'Strings', time: 'O(text + pattern)', space: 'O(pattern)', patterns: [],
    summary: 'Finds every place a pattern occurs in a text without ever moving backwards in the text.',
    notes: lines('prefix[i] is the longest proper prefix of the pattern that is also a suffix of its first i + 1 characters',
      'On a mismatch, fall back to that shorter match instead of starting again', 'The smallest period of a string of length n is n - prefix[n - 1], when that divides n',
      'Running the prefix function on pattern + "#" + text is a second way to search'),
    code: `// prefix[i] = length of the longest proper prefix of s[0..i] that is also a suffix of it.
vector<int> prefixFunction(const string& s) {
    vector<int> prefix(s.size(), 0);
    for (size_t i = 1; i < s.size(); i++) {
        int k = prefix[i - 1];
        while (k > 0 && s[i] != s[k]) k = prefix[k - 1];        // fall back to the next shorter match
        if (s[i] == s[k]) k++;
        prefix[i] = k;
    }
    return prefix;
}

// Every position where pattern starts in text, in O(text + pattern).
vector<int> findAll(const string& text, const string& pattern) {
    vector<int> found;
    if (pattern.empty()) return found;
    vector<int> prefix = prefixFunction(pattern);
    int k = 0;                          // how much of the pattern is matched so far
    for (int i = 0; i < (int)text.size(); i++) {
        while (k > 0 && text[i] != pattern[k]) k = prefix[k - 1];
        if (text[i] == pattern[k]) k++;
        if (k == (int)pattern.size()) {
            found.push_back(i - k + 1);
            k = prefix[k - 1];
        }
    }
    return found;
}`,
  },
  {
    key: 'z-function', name: 'Z-function', group: 'Strings', time: 'O(n)', space: 'O(n)', patterns: [],
    summary: 'For every position, how far the string from there on agrees with the start of the string.',
    notes: lines('To search, build it for pattern + "#" + text: every position whose value equals the length of the pattern is a match',
      'The window [l, r) is the match that reaches furthest right; inside it, earlier answers can be reused', 'z[0] is left as 0 here; some write-ups set it to n'),
    code: `// z[i] = length of the longest substring starting at i that matches a prefix of s. z[0] is left as 0.
vector<int> zFunction(const string& s) {
    int n = s.size();
    vector<int> z(n, 0);
    for (int i = 1, l = 0, r = 0; i < n; i++) {     // [l, r) is the match found so far that reaches furthest right
        if (i < r) z[i] = min(r - i, z[i - l]);
        while (i + z[i] < n && s[z[i]] == s[i + z[i]]) z[i]++;
        if (i + z[i] > r) {
            l = i;
            r = i + z[i];
        }
    }
    return z;
}`,
  },
  {
    key: 'rolling-hash', name: 'Rolling hash', group: 'Strings', time: 'O(n) to build, O(1) per substring', space: 'O(n)', patterns: [],
    summary: 'A number for every substring, so two substrings can be compared in constant time.',
    notes: lines('Equal hashes mean equal substrings with overwhelming probability, not with certainty', 'Against tests built to break one modulus, keep two hashes with different moduli and compare both',
      'Adding 1 to every character keeps a run of the lowest character from hashing to zero', 'Typical uses: longest repeated substring with binary search, counting distinct substrings, comparing rotations'),
    code: `// Polynomial hash of every prefix, so any two substrings can be compared in O(1).
// Equal hashes mean equal substrings with overwhelming probability, not with certainty.
struct StringHash {
    static const long long MOD = 1000000007LL, BASE = 131;
    vector<long long> prefix, power;    // prefix[i] = hash of the first i characters

    explicit StringHash(const string& s) : prefix(s.size() + 1, 0), power(s.size() + 1, 1) {
        for (size_t i = 0; i < s.size(); i++) {
            prefix[i + 1] = (prefix[i] * BASE + (unsigned char)s[i] + 1) % MOD;
            power[i + 1] = power[i] * BASE % MOD;
        }
    }
    // Hash of the substring s[l..r], both ends included.
    long long get(int l, int r) const {
        return ((prefix[r + 1] - prefix[l] * power[r - l + 1]) % MOD + MOD) % MOD;
    }
};`,
  },
  {
    key: 'mod-pow', name: 'Fast power and modular inverse', group: 'Maths', time: 'O(log exponent)', space: 'O(1)', patterns: [],
    summary: 'A power modulo m by repeated squaring, and from it the inverse modulo a prime, which is how you divide under a modulus.',
    notes: lines('Take the remainder after every multiplication: two numbers below 10^9 + 7 multiply to less than 2^63, three do not', 'To divide by b modulo a prime p, multiply by modInverse(b, p)',
      'The inverse by Fermat needs p to be prime and b not to be a multiple of p', 'A difference can go negative: write ((a - b) % m + m) % m'),
    code: `// (base ^ exponent) mod m in O(log exponent), by squaring.
long long modPow(long long base, long long exponent, long long m) {
    long long result = 1 % m;
    base %= m;
    if (base < 0) base += m;
    while (exponent > 0) {
        if (exponent & 1) result = result * base % m;
        base = base * base % m;
        exponent >>= 1;
    }
    return result;
}

// The inverse of a modulo a prime p, by Fermat's little theorem: a^(p - 2).
long long modInverse(long long a, long long p) { return modPow(a, p - 2, p); }`,
  },
  {
    key: 'sieve', name: 'Sieve with smallest prime factors', group: 'Maths', time: 'O(n log log n) to build, O(log x) per factorisation', space: 'O(n)', patterns: [],
    summary: 'Every prime up to n in one pass, and with it the prime factors of any number up to n almost for free.',
    notes: lines('spf[x] == x exactly when x is a prime (for x of 2 or more)', 'Crossing out starts at i × i: smaller multiples of i were already handled by a smaller prime',
      'Good up to about 10^7. For one large number, try dividing by every candidate up to its square root instead'),
    code: `// Smallest prime factor of every number up to n, in O(n log log n). spf[x] == x exactly when x is prime.
vector<int> smallestPrimeFactors(int n) {
    vector<int> spf(n + 1);
    for (int i = 0; i <= n; i++) spf[i] = i;
    for (int i = 2; (long long)i * i <= n; i++) {
        if (spf[i] != i) continue;      // not a prime
        for (int j = i * i; j <= n; j += i)
            if (spf[j] == j) spf[j] = i;
    }
    return spf;
}

// Prime factors of x in increasing order, with repeats, in O(log x) once the sieve is built.
vector<int> factorize(int x, const vector<int>& spf) {
    vector<int> factors;
    while (x > 1) {
        factors.push_back(spf[x]);
        x /= spf[x];
    }
    return factors;
}`,
  },
  {
    key: 'ext-gcd', name: 'GCD, LCM and extended Euclid', group: 'Maths', time: 'O(log min(a, b))', space: 'O(log min(a, b))', patterns: [],
    summary: 'The greatest common divisor, the least common multiple, and the two numbers x and y with a·x + b·y = gcd(a, b).',
    notes: lines('For the LCM, divide before multiplying so the result does not overflow early', 'The extended version gives an inverse modulo any m, prime or not, as long as gcd(a, m) is 1',
      'a·x + b·y = c has whole-number solutions exactly when gcd(a, b) divides c', 'C++17 has std::gcd and std::lcm; older compilers have __gcd'),
    code: `long long gcdOf(long long a, long long b) { return b == 0 ? a : gcdOf(b, a % b); }
long long lcmOf(long long a, long long b) { return a / gcdOf(a, b) * b; }      // divide first, so it overflows later

// Finds x and y with a*x + b*y = gcd(a, b), and returns that gcd.
long long extendedGcd(long long a, long long b, long long& x, long long& y) {
    if (b == 0) {
        x = 1;
        y = 0;
        return a;
    }
    long long x1, y1;
    long long g = extendedGcd(b, a % b, x1, y1);
    x = y1;
    y = x1 - (a / b) * y1;
    return g;
}

// The inverse of a modulo m for any m with gcd(a, m) = 1, or -1 when there is none.
long long inverseMod(long long a, long long m) {
    long long x, y;
    if (extendedGcd(((a % m) + m) % m, m, x, y) != 1) return -1;
    return (x % m + m) % m;
}`,
  },
  {
    key: 'ncr-mod', name: 'Combinations modulo a prime', group: 'Maths', time: 'O(limit) to build, O(1) per query', space: 'O(limit)', patterns: [],
    summary: 'n choose r modulo 10^9 + 7 in constant time, from factorials and their inverses worked out once.',
    notes: lines('Only one modular inverse is computed; the rest follow from inverseFact[i - 1] = inverseFact[i] × i', 'limit must be at least the largest n you will ask for',
      'It needs a prime modulus larger than limit', 'For small n without a modulus, Pascal’s triangle is simpler'),
    code: `// n choose r modulo a prime, in O(1) per query after O(limit) preparation.
struct Combinations {
    static const long long MOD = 1000000007LL;
    vector<long long> fact, inverseFact;

    static long long power(long long base, long long exponent) {
        long long result = 1;
        for (base %= MOD; exponent > 0; exponent >>= 1, base = base * base % MOD)
            if (exponent & 1) result = result * base % MOD;
        return result;
    }
    explicit Combinations(int limit) : fact(limit + 1, 1), inverseFact(limit + 1, 1) {
        for (int i = 1; i <= limit; i++) fact[i] = fact[i - 1] * i % MOD;
        inverseFact[limit] = power(fact[limit], MOD - 2);
        for (int i = limit; i > 0; i--) inverseFact[i - 1] = inverseFact[i] * i % MOD;
    }
    long long choose(int n, int r) const {
        if (r < 0 || r > n) return 0;
        return fact[n] * inverseFact[r] % MOD * inverseFact[n - r] % MOD;
    }
};`,
  },
  {
    key: 'matrix-power', name: 'Matrix exponentiation', group: 'Maths', time: 'O(size³ × log exponent)', space: 'O(size²)', patterns: [],
    summary: 'The n-th term of a linear recurrence in logarithmic time, by raising its step matrix to a power.',
    notes: lines('Write the recurrence as "the next state is a matrix times the current state", then take the matrix to the power n',
      'Fibonacci uses {{1, 1}, {1, 0}}; a recurrence over the last k terms needs a k × k matrix', 'Use it when n is far too large for a loop, such as 10^18',
      'The same power counts the walks of exactly n steps between two nodes of a graph'),
    code: `typedef vector<vector<long long>> Matrix;
const long long MOD = 1000000007LL;

Matrix multiply(const Matrix& a, const Matrix& b) {
    int n = a.size(), inner = b.size(), m = b[0].size();
    Matrix result(n, vector<long long>(m, 0));
    for (int i = 0; i < n; i++)
        for (int k = 0; k < inner; k++) {
            if (!a[i][k]) continue;
            for (int j = 0; j < m; j++) result[i][j] = (result[i][j] + a[i][k] * b[k][j]) % MOD;
        }
    return result;
}

// base ^ exponent for a square matrix, in O(size^3 x log exponent).
Matrix matrixPower(Matrix base, long long exponent) {
    int n = base.size();
    Matrix result(n, vector<long long>(n, 0));
    for (int i = 0; i < n; i++) result[i][i] = 1;       // the identity
    while (exponent > 0) {
        if (exponent & 1) result = multiply(result, base);
        base = multiply(base, base);
        exponent >>= 1;
    }
    return result;
}

// The n-th Fibonacci number modulo MOD (fib(0) = 0, fib(1) = 1), as an example of a linear recurrence.
long long fibonacci(long long n) {
    Matrix step = {{1, 1}, {1, 0}};
    return matrixPower(step, n)[0][1];
}`,
  },
  {
    key: 'bit-tricks', name: 'Bit tricks and submasks', group: 'Maths', time: 'O(1) each; O(2^bits) for submasks', space: 'O(1)', patterns: ['Backtracking'],
    summary: 'The single-bit operations worth knowing by heart, and the loop that visits every subset of a mask.',
    notes: lines('Going through the submasks of every mask of n bits costs 3^n in total, not 4^n', 'Use 1LL << i once i can reach 31',
      'mask & (mask - 1) is zero exactly for a power of two (and for 0)', 'A set of up to about 20 items fits in one int, which is what makes DP over subsets possible'),
    code: `bool hasBit(int mask, int i) { return (mask >> i) & 1; }
int lowestBit(int mask) { return mask & -mask; }                // the value of the lowest set bit
int withoutLowestBit(int mask) { return mask & (mask - 1); }
int countBits(int mask) { return __builtin_popcount(mask); }

// Every subset of the bits of mask, from mask itself down to 0.
vector<int> submasksOf(int mask) {
    vector<int> result;
    for (int sub = mask; ; sub = (sub - 1) & mask) {
        result.push_back(sub);
        if (sub == 0) break;
    }
    return result;
}`,
  },
];

// One template as the library shows it: a built-in, your edited copy of one, or one of your own.
export type TemplateEntry = Pick<Template, 'name' | 'group' | 'summary' | 'notes' | 'language' | 'code' | 'time' | 'space' | 'patterns'> & {
  key: string; origin: 'built-in' | 'edited' | 'own'; record?: Template;
};
const known = new Set(builtInTemplates.map(template => template.key));
// The built-in templates in their order, with your edits applied and removed ones left out, then your own by name.
export function templateLibrary(d: Dsa): TemplateEntry[] {
  const records = Object.values(d.templates);
  const edits = new Map(records.filter(record => known.has(record.base)).map(record => [record.base, record]));
  const shipped = builtInTemplates.flatMap((template): TemplateEntry[] => {
    const record = edits.get(template.key);
    if (record?.hidden) return [];
    return [record ? { ...record, key: template.key, origin: 'edited', record } : { ...template, language: 'C++', origin: 'built-in' }];
  });
  const own = records.filter(record => !known.has(record.base)).sort((a, b) => a.name.localeCompare(b.name))
    .map((record): TemplateEntry => ({ ...record, key: record.id, origin: 'own', record }));
  return [...shipped, ...own];
}
export const hiddenTemplates = (d: Dsa) => builtInTemplates.filter(template => Object.values(d.templates).some(record => record.base === template.key && record.hidden));
// The templates that say they belong to a pattern.
export const templatesFor = (entries: TemplateEntry[], pattern: string) =>
  entries.filter(entry => entry.patterns.some(name => name.toLowerCase() === pattern.trim().toLowerCase()));

// ---------- Changing the library ----------
// What the template editor works on.
export type TemplateDraft = Pick<Template, 'name' | 'group' | 'summary' | 'notes' | 'language' | 'code' | 'time' | 'space' | 'patterns'>;
const text = ['name', 'group', 'summary', 'notes', 'code', 'time', 'space'] as const;
const shipped = (key: string) => builtInTemplates.find(template => template.key === key);
const recordsFor = (d: Dsa, key: string) => Object.values(d.templates).filter(record => record.base === key);
const draftOf = (template: BuiltInTemplate): TemplateDraft =>
  ({ ...Object.fromEntries(text.map(field => [field, template[field]])), language: 'C++', patterns: [...template.patterns] } as TemplateDraft);
const unchanged = (draft: TemplateDraft, template: BuiltInTemplate) => text.every(field => draft[field] === template[field]) && draft.language === 'C++' &&
  draft.patterns.join('\n') === template.patterns.join('\n');
// Saves the editor's draft and returns the entry's key. Editing a built-in template stores your copy of it (and drops the copy again
// when it matches the original); anything else is a template of your own.
export function saveTemplate(d: Dsa, key: string | undefined, draft: TemplateDraft, now = Date.now()) {
  const entry = key ? templateLibrary(d).find(candidate => candidate.key === key) : undefined;
  const next: TemplateDraft = { ...draft, name: draft.name.trim(), patterns: [...draft.patterns] };
  const builtIn = entry ? shipped(entry.key) : undefined;
  if (builtIn && unchanged(next, builtIn)) {
    recordsFor(d, builtIn.key).forEach(record => delete d.templates[record.id]);
    return builtIn.key;
  }
  if (entry?.record) {
    Object.assign(d.templates[entry.record.id], next, { updated: now });
    return entry.key;
  }
  const record: Template = { ...blankTemplate(), ...next, base: builtIn?.key ?? '', created: now, updated: now };
  d.templates[record.id] = record;
  return builtIn?.key ?? record.id;
}
// Takes a template out of the library. A built-in one can be restored later; one of your own is deleted.
export function removeTemplate(d: Dsa, key: string, now = Date.now()) {
  const builtIn = shipped(key);
  if (!builtIn) {
    delete d.templates[key];
    return;
  }
  const records = recordsFor(d, key);
  records.forEach(record => Object.assign(record, { hidden: true, updated: now }));
  if (records.length) return;
  const record: Template = { ...blankTemplate(), ...draftOf(builtIn), base: key, hidden: true, created: now, updated: now };
  d.templates[record.id] = record;
}
// Brings a removed built-in template back, with your edits if it had any.
export function restoreTemplate(d: Dsa, key: string, now = Date.now()) {
  const builtIn = shipped(key);
  if (!builtIn) return;
  for (const record of recordsFor(d, key)) {
    if (unchanged(record, builtIn)) delete d.templates[record.id];
    else Object.assign(record, { hidden: false, updated: now });
  }
}
// Back to the template as it ships.
export function resetTemplate(d: Dsa, key: string) {
  if (shipped(key)) recordsFor(d, key).forEach(record => delete d.templates[record.id]);
}
