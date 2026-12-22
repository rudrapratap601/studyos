// Demo content for the DSA system. Used only by the local demo workspace; members always start from their own data.
import {
  blankAttempt, blankMistake, blankNote, blankProblem, blankSolution, editSettings, emptyDsa, importLegacy, logAttempt, review, reviewCard, settingsOf,
  type Attempt, type Dsa, type Problem, type Rating,
} from './dsa';
import { addCards, mistakeCard, starterCards } from './dsa-cards';
import { id, monday, shift, type Data } from './study';
import { blankSubject, parseSyllabus } from './subjects';

const twoSum = `vector<int> twoSum(vector<int>& nums, int target) {
    unordered_map<int, int> seen;
    for (int i = 0; i < nums.size(); i++) {
        auto match = seen.find(target - nums[i]);
        if (match != seen.end()) return {match->second, i};
        seen[nums[i]] = i;
    }
    return {};
}`;
const islands = `int numIslands(vector<vector<char>>& grid) {
    int count = 0;
    for (int r = 0; r < grid.size(); r++)
        for (int c = 0; c < grid[0].size(); c++)
            if (grid[r][c] == '1') {
                sink(grid, r, c);
                count++;
            }
    return count;
}

void sink(vector<vector<char>>& grid, int r, int c) {
    if (r < 0 || c < 0 || r >= grid.size() || c >= grid[0].size() || grid[r][c] != '1') return;
    grid[r][c] = '0';
    sink(grid, r + 1, c);
    sink(grid, r - 1, c);
    sink(grid, r, c + 1);
    sink(grid, r, c - 1);
}`;
const coins = `def coinChange(coins, amount):
    best = [0] + [amount + 1] * amount
    for total in range(1, amount + 1):
        for coin in coins:
            if coin <= total:
                best[total] = min(best[total], best[total - coin] + 1)
    return best[amount] if best[amount] <= amount else -1`;
const windowNote = `## When to reach for it
- The answer is a contiguous subarray or substring
- The question says longest, shortest or "at most K"

## Template
\`\`\`cpp
int left = 0, best = 0;
for (int right = 0; right < n; right++) {
    add(s[right]);
    while (!valid()) remove(s[left++]);
    best = max(best, right - left + 1);
}
\`\`\`

## Before submitting
- [x] The window grows from the right
- [ ] It shrinks from the left while it is invalid
- [ ] The answer is updated only when the window is valid
`;
const searchNote = `**Invariant:** if the target exists, it is inside \`[lo, hi]\`.

| Loop | Move left | Move right | Stops when |
| --- | --- | --- | --- |
| \`lo <= hi\` | \`hi = mid - 1\` | \`lo = mid + 1\` | \`lo > hi\` |
| \`lo < hi\` | \`hi = mid\` | \`lo = mid + 1\` | \`lo == hi\` |

Pick one row and never mix them.

\`\`\`cpp
int mid = lo + (hi - lo) / 2; // no overflow
\`\`\`
`;

const softwareSyllabus = `Unit 1: Introduction
- Software crisis and myths
- The software process
- Waterfall and incremental models
- Agile and Scrum

Unit 2: Requirements
- Functional and non-functional requirements
- Elicitation techniques
- Use cases
- The SRS document

Unit 3: Design
- Cohesion and coupling
- Architectural styles
- UML class and sequence diagrams
- User interface design

Unit 4: Testing
- Unit and integration testing
- Black box techniques
- White box techniques
- Test plans

Unit 5: Project management
- Estimation with COCOMO
- Scheduling and Gantt charts
- Risk management
- Quality assurance`;
const databaseSyllabus = `Unit 1: Introduction to databases
- Data models
- Three-schema architecture
- Database users

Unit 2: The relational model
- Keys and constraints
- Relational algebra
- SQL queries and joins

Unit 3: Database design
- ER modelling
- Functional dependencies
- Normal forms up to BCNF

Unit 4: Transactions
- ACID properties
- Concurrency control
- Recovery`;
// A syllabus with its first `ticked` topics covered and a confidence mark on the first units.
function demoUnits(syllabus: string, ticked: number, marks: number[]) {
  const units = parseSyllabus(syllabus);
  let left = ticked;
  units.forEach((unit, i) => {
    unit.confidence = marks[i] ?? 0;
    unit.topics.forEach(topic => { topic.done = left-- > 0; });
  });
  return units;
}

export function demoDsa(legacy: Data['problems'], today: string): Dsa {
  const d = emptyDsa();
  const now = Date.now();
  importLegacy(d, legacy, now);
  editSettings(d).legacy = now;
  // The demo has a made-up history, so nothing in it is marked as coming from before tracking.
  for (const p of Object.values(d.problems)) p.legacy = false;
  const s = settingsOf(d);
  const ago = (days: number) => shift(today, -days);
  const named = (title: string) => Object.values(d.problems).find(p => p.title === title);
  let made = 0;
  const add = (title: string, slug: string, difficulty: Problem['difficulty'], topics: string[], patterns: string[], extra: Partial<Problem> = {}) => {
    const p: Problem = { ...blankProblem(s, now - 60000 * ++made), title, url: `https://leetcode.com/problems/${slug}/`, difficulty, topics, patterns,
      sheet: 'NeetCode 150', ...extra };
    d.problems[p.id] = p;
    return p;
  };
  const tried = (p: Problem | undefined, days: number, minutes: number, outcome: Attempt['outcome'], extra: Partial<Attempt> = {}) => {
    if (!p) return;
    logAttempt(d, { ...blankAttempt(p.id, ago(days), s, minutes * 60), id: id(), at: now - days * 86400000 - made++ * 1000, outcome, ...extra }, ago(days));
  };

  const sum = named('Two Sum');
  if (sum) {
    Object.assign(d.problems[sum.id], { patterns: ['Hash map lookup'], sheet: 'Blind 75', companies: ['Amazon', 'Google'], number: '1' });
    const solution = d.problems[sum.id].solutions[0] ?? blankSolution();
    d.problems[sum.id].solutions = [
      { ...blankSolution('C++'), title: 'Check every pair', kind: 'Brute force', time: 'O(n²)', space: 'O(1)', approach: 'Try every pair and return the first that adds up to the target.',
        code: 'for (int i = 0; i < n; i++)\n    for (int j = i + 1; j < n; j++)\n        if (nums[i] + nums[j] == target) return {i, j};' },
      { ...solution, title: 'One pass with a hash map', kind: 'Optimal', language: 'C++', code: twoSum },
    ];
    tried(sum, 6, 25, 'Solved', { help: 'Hint', confidence: 3, stuck: 'Tried sorting first and lost the original indices.', insight: 'Store value → index while scanning; look for the complement before inserting.' });
    review(d, sum.id, 'Good', ago(5));
    tried(sum, 2, 12, 'Solved', { confidence: 4, insight: 'Insert after the lookup so an element is never paired with itself.' });
    review(d, sum.id, 'Good', ago(2));
  }
  const binary = named('Binary Search');
  if (binary) {
    Object.assign(d.problems[binary.id], { topics: ['Binary Search', 'Arrays'], sheet: 'Blind 75', number: '704' });
    tried(binary, 9, 30, 'Solved', { help: 'Video', confidence: 2, stuck: 'Loop never ended when two elements were left.', insight: 'Decide between lo <= hi and lo < hi first, then keep the matching updates.' });
    d.mistakes.demo1 = { ...blankMistake(ago(9), binary.id), id: 'demo1', title: 'Used hi = mid with lo <= hi', kind: 'Off-by-one', count: 2, topics: ['Binary Search'],
      what: 'With lo <= hi the range must shrink on both sides, but I kept mid in the range and looped forever.',
      fix: 'lo <= hi goes with hi = mid - 1. lo < hi goes with hi = mid.', avoid: 'Trace a two-element array by hand before running the code.' };
  }
  const longest = named('Longest Substring Without Repeating Characters');
  if (longest) {
    Object.assign(d.problems[longest.id], { topics: ['Strings', 'Hashing'], patterns: ['Sliding window'], sheet: 'Blind 75', number: '3', companies: ['Amazon'] });
    tried(longest, 1, 40, 'Stuck', { confidence: 2, tried: 'Restarted the scan from the next character after every repeat.', stuck: 'Too slow, and I could not see how to reuse the window.' });
    d.mistakes.demo2 = { ...blankMistake(ago(1), longest.id), id: 'demo2', title: 'Restarted instead of shrinking the window', kind: 'Forgot the pattern', topics: ['Sliding Window'],
      what: 'On a repeated character I threw the whole window away.', fix: 'Move the left edge just past the previous position of that character.',
      avoid: '"Longest substring" plus a constraint is almost always a sliding window.' };
  }
  const lists = named('Merge k Sorted Lists');
  if (lists) Object.assign(d.problems[lists.id], { topics: ['Linked List', 'Heap'], patterns: ['Top K elements'], sheet: 'Blind 75', number: '23' });

  const island = add('Number of Islands', 'number-of-islands', 'Medium', ['Graphs', 'DFS', 'Matrix'], ['Graph traversal'], { number: '200', companies: ['Amazon', 'Microsoft'],
    solutions: [{ ...blankSolution('C++'), title: 'Sink each island with DFS', kind: 'Optimal', time: 'O(rows × cols)', space: 'O(rows × cols)', code: islands,
      approach: 'Scan the grid. Each time a land cell is found, count one island and flood-fill it to water so it is never counted again.' }] });
  tried(island, 20, 35, 'Solved', { confidence: 3 });
  review(d, island.id, 'Good', ago(19));
  review(d, island.id, 'Good', ago(16));
  tried(island, 14, 18, 'Solved', { confidence: 4 });
  review(d, island.id, 'Good', ago(9));
  tried(island, 8, 11, 'Solved', { confidence: 5, insight: 'Mutating the grid saves the visited set.' });

  const coin = add('Coin Change', 'coin-change', 'Medium', ['Dynamic Programming'], ['Unbounded knapsack'], { number: '322',
    solutions: [{ ...blankSolution('Python'), title: 'Bottom-up table', kind: 'Optimal', time: 'O(amount × coins)', space: 'O(amount)', code: coins,
      approach: 'best[t] is the fewest coins for total t. Build it from 0 upward; every coin offers best[t − coin] + 1.' }] });
  tried(coin, 4, 50, 'Solved', { help: 'Editorial', confidence: 2, stuck: 'Greedy with the largest coin fails for coins like 1, 3, 4.', insight: 'Greedy is wrong here; the table over totals is the reliable route.' });

  const stock = add('Best Time to Buy and Sell Stock', 'best-time-to-buy-and-sell-stock', 'Easy', ['Arrays', 'Greedy'], ['Kadane'], { number: '121', favorite: true });
  tried(stock, 1, 14, 'Solved', { confidence: 4, insight: 'Track the lowest price so far and the best profit against it.' });

  const rain = add('Trapping Rain Water', 'trapping-rain-water', 'Hard', ['Arrays', 'Two Pointers'], ['Two pointers'], { number: '42', companies: ['Google', 'Goldman Sachs'] });
  tried(rain, 3, 45, 'Not solved', { confidence: 1, tried: 'Computed left and right maxima with two nested loops.' });
  tried(rain, 2, 30, 'Stuck', { confidence: 2, stuck: 'Cannot see why moving the smaller side is safe.' });

  add('Top K Frequent Elements', 'top-k-frequent-elements', 'Medium', ['Heap', 'Hashing'], ['Top K elements'], { number: '347' });

  d.folders.demoPatterns = { id: 'demoPatterns', name: 'Patterns', parent: '', created: now - 3 };
  d.folders.demoConcepts = { id: 'demoConcepts', name: 'Concepts', parent: '', created: now - 2 };
  d.notes.demoWindow = { ...blankNote('demoPatterns', windowNote, 'Pattern'), id: 'demoWindow', title: 'Sliding window', tags: ['strings', 'arrays'], favorite: true,
    problems: longest ? [longest.id] : [], updated: now - 3600000 };
  d.notes.demoSearch = { ...blankNote('demoConcepts', searchNote, 'Concept'), id: 'demoSearch', title: 'Binary search invariants', tags: ['searching'],
    problems: binary ? [binary.id] : [], links: ['demoWindow'], updated: now - 7200000 };

  // The learner follows the roadmap and has a small deck of flashcards under way: some learned, some due, some still to come.
  editSettings(d).following = ['roadmap'];
  addCards(d, starterCards().slice(0, 12), today, 100, now);
  const cards = Object.values(d.cards).sort((a, b) => a.created - b.created);
  const seen = (from: number, to: number, ...reviews: [number, Rating][]) => cards.slice(from, to).forEach(card =>
    reviews.forEach(([days, rating]) => reviewCard(d, card.id, rating, ago(days))));
  seen(0, 3, [8, 'Good'], [7, 'Good'], [4, 'Good']);
  seen(3, 5, [3, 'Good'], [2, 'Easy']);
  seen(5, 6, [1, 'Forgot']);
  cards.slice(9).forEach(card => { card.revision.due = shift(today, 1); });
  if (d.mistakes.demo1) addCards(d, [mistakeCard(d.mistakes.demo1)], today, 100, now + 50);

  // Two college subjects of one semester: the first well under way with its exam near, the second just begun.
  d.subjects.demoSoftware = { ...blankSubject('#3f5e8c', now - 2000), id: 'demoSoftware', name: 'Software Engineering', code: 'BCA-301', term: 'Semester 3',
    exam: shift(today, 18), units: demoUnits(softwareSyllabus, 9, [4, 3, 2]) };
  d.subjects.demoDatabases = { ...blankSubject('#3f624d', now - 1000), id: 'demoDatabases', name: 'Database Management Systems', code: 'BCA-302', term: 'Semester 3',
    exam: shift(today, 25), units: demoUnits(databaseSyllabus, 3, [3]) };

  // The week before last was reviewed, so the list of past reviews is not empty. Last week's review is still waiting.
  const reviewed = shift(monday(today), -14);
  d.reviews[reviewed] = { id: reviewed, well: 'Mornings before college were the most reliable hours.', change: 'Plan one block fewer on lab days.',
    priorities: ['Finish the backpropagation lectures', 'Two array problems a day', 'Start Unit 3 of Software Engineering'],
    planned: 11, done: 8, missed: 2, seconds: 27000, goal: 36000, saved: now - 9 * 86400000 };
  return d;
}
