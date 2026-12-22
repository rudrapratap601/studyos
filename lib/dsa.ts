// The DSA learning system: problems, attempts, revision, notes, mistakes, patterns, code templates, sheets and flashcards.
// Unlike the rest of the workspace, every entry here is stored as its own record, so saving one
// attempt never re-uploads everything else. This file holds the shapes and the rules; no React.
import { z } from 'zod';
import { body, count, date, difficulties, id as newId, includes, key, label, ref, shift, url, type Data, type Task } from './study';
import { reviewSchema as weeklyReviewSchema } from './review';
import { sessionSchema } from './session';
import { subjectSchema } from './subjects';

export const dsaStatuses = ['Unattempted', 'Attempting', 'Stuck', 'Needs Revision', 'Solved', 'Mastered'] as const;
export const outcomes = ['Solved', 'Partially solved', 'Stuck', 'Not solved'] as const;
export const helps = ['None', 'Hint', 'Discussion', 'Editorial', 'Video', 'Solution'] as const;
export const methods = ['Independent', 'With hints', 'After solution', 'Unsolved'] as const;
export const ratings = ['Forgot', 'Hard', 'Good', 'Easy'] as const;
export const solutionKinds = ['Solution', 'Brute force', 'Better', 'Optimal', 'Alternative'] as const;
export const mistakeKinds = ['Wrong approach', 'Missed edge case', 'Off-by-one', 'Implementation bug', 'Misread the problem',
  'Complexity too high', 'Forgot the pattern', 'Syntax or API', 'Ran out of time', 'Other'] as const;
export const noteTypes = ['Note', 'Concept', 'Data structure', 'Algorithm', 'Pattern', 'Problem write-up', 'Cheat sheet'] as const;
export const languages = ['C++', 'Java', 'Python', 'JavaScript', 'TypeScript', 'C', 'C#', 'Go', 'Rust', 'Kotlin', 'Swift', 'SQL'] as const;
export const columnKeys = ['difficulty', 'status', 'topics', 'patterns', 'platform', 'attempts', 'time', 'last', 'review', 'confidence', 'method', 'added'] as const;
export const sortKeys = ['updated', 'added', 'title', 'difficulty', 'status', 'last', 'review', 'attempts', 'time', 'confidence'] as const;
export const defaultIntervals = [1, 3, 7, 14, 30, 60];
export const masteryGoals = { independent: 3, reviews: 2, confidence: 4 };
// A record must fit in one database row (2 MB there); this leaves room for multi-byte text.
export const recordLimit = 900_000;

export const helpLabels: Record<Help, string> = {
  None: 'No help', Hint: 'A hint', Discussion: 'Discussion or AI', Editorial: 'Read the editorial', Video: 'Watched a video', Solution: 'Saw the solution',
};
export const methodLabels: Record<Method | 'Unknown', string> = {
  Independent: 'Solved independently', 'With hints': 'Solved with a hint', 'After solution': 'Solved after seeing the solution',
  Unsolved: 'Not solved yet', Unknown: 'Solved before tracking',
};
export const topicIdeas = ['Arrays', 'Strings', 'Hashing', 'Two Pointers', 'Sliding Window', 'Prefix Sum', 'Binary Search', 'Sorting', 'Matrix',
  'Linked List', 'Stack', 'Queue', 'Recursion', 'Backtracking', 'Binary Tree', 'Binary Search Tree', 'Heap', 'Trie', 'Graphs', 'BFS', 'DFS',
  'Topological Sort', 'Union Find', 'Shortest Path', 'Dynamic Programming', 'Greedy', 'Intervals', 'Bit Manipulation', 'Math', 'Segment Tree'];
export const sheetIdeas = ['Striver A2Z', 'Striver SDE Sheet', 'NeetCode 150', 'Blind 75', 'Love Babbar 450', 'LeetCode Top 150', 'CSES Problem Set'];

const day = z.union([date, z.literal('')]);
const short = (max: number) => z.string().max(max).default('');
const tag = z.string().trim().min(1).max(80);
const tagList = z.array(tag).max(40).default(() => []);
const rank = z.number().int().min(0).max(5).default(0);
const stage = z.number().int().min(0).max(20);

const solutionSchema = z.object({
  id: key, title: short(120), kind: z.enum(solutionKinds).default('Solution'), language: short(30),
  code: body.default(''), approach: body.default(''), time: short(200), space: short(200),
});
// One entry per completed review. `due` is the date it had been due, `next` the date it was moved to.
const reviewSchema = z.object({ date, rating: z.enum(ratings), stage, due: day, next: date });
const revisionSchema = z.object({
  on: z.boolean().default(false), stage: stage.default(0), due: day.default(''),
  history: z.array(reviewSchema).max(500).default(() => []),
});
export const blankRevision = (): Revision => ({ on: false, stage: 0, due: '', history: [] });
// Fields added later must carry defaults so records written by earlier versions still load.
export const problemSchema = z.object({
  id: key, title: label, url: z.union([url, z.literal('')]).default(''), platform: short(300), number: short(40),
  difficulty: z.enum(difficulties), status: z.enum(dsaStatuses),
  topics: tagList, patterns: tagList, tags: tagList, companies: tagList, sheet: short(120),
  notes: body.default(''), favorite: z.boolean().default(false), lesson: ref.default(''),
  solutions: z.array(solutionSchema).max(12).default(() => []),
  revision: revisionSchema.default(blankRevision),
  // Latest self-rating from 1 to 5; 0 means not rated yet.
  confidence: rank, solved: day.default(''), created: count, updated: count,
  // Brought over from the old tracker: anything before that is unknown, not zero.
  legacy: z.boolean().default(false),
});
export const attemptSchema = z.object({
  id: key, problem: key, date, at: count, seconds: z.number().int().min(0).max(360000),
  outcome: z.enum(outcomes), help: z.enum(helps).default('None'), confidence: rank, language: short(30),
  tried: short(20000), stuck: short(20000), insight: short(20000), mode: z.enum(['Practice', 'Revision']).default('Practice'),
  // Time allowed in a timed practice session, in seconds; 0 when the attempt was not timed.
  limit: z.number().int().min(0).max(36000).default(0),
});
export const mistakeSchema = z.object({
  id: key, title: label, kind: z.enum(mistakeKinds), problem: ref.default(''), attempt: ref.default(''),
  what: short(20000), fix: short(20000), avoid: short(20000), topics: tagList,
  // How many times it has happened, and whether the lesson has stuck.
  count: z.number().int().min(1).max(999).default(1), resolved: z.boolean().default(false),
  date, created: count, updated: count,
});
export const noteSchema = z.object({
  id: key, title: label, text: body.default(''), folder: ref.default(''), type: z.enum(noteTypes).default('Note'),
  tags: tagList, favorite: z.boolean().default(false),
  // Time the note went to the trash, or 0 while it is live.
  trashed: count.default(0),
  problems: z.array(key).max(200).default(() => []), links: z.array(key).max(200).default(() => []),
  created: count, updated: count,
});
export const folderSchema = z.object({ id: key, name: label, parent: ref.default(''), created: count });
// A pattern you wrote, or your version of a built-in one. Lists (cues, steps, pitfalls, variations) hold one point per line.
export const patternSchema = z.object({
  id: key, name: label,
  // Key of the built-in pattern this record replaces; empty for a pattern of your own.
  base: ref.default(''),
  // A built-in pattern you removed from your library.
  hidden: z.boolean().default(false),
  summary: short(1000), cues: short(20000), steps: short(20000), pitfalls: short(20000), variations: short(20000),
  language: short(30), code: body.default(''), time: short(200), space: short(200),
  topics: tagList, favorite: z.boolean().default(false), created: count, updated: count,
});
export const templateGroups = ['Setup', 'Arrays', 'Data structures', 'Graphs', 'Strings', 'Maths', 'Other'] as const;
// A code template you wrote, or your version of a built-in one. `base` and `hidden` work as they do for patterns; notes hold one point per line.
export const templateSchema = z.object({
  id: key, name: label, base: ref.default(''), hidden: z.boolean().default(false),
  group: short(60), summary: short(1000), notes: short(20000), language: short(30), code: body.default(''), time: short(200), space: short(200),
  // Names of the patterns this code belongs to.
  patterns: tagList, created: count, updated: count,
});
// A problem list of your own. Progress is not stored here: it is read from the tracker, so a problem has one status everywhere.
const sheetItemSchema = z.object({
  title: z.string().trim().min(1).max(300), url: z.union([url, z.literal('')]).default(''),
  // Empty when the list did not say.
  difficulty: z.enum(['', ...difficulties]).default(''),
});
const sheetSectionSchema = z.object({ name: short(200), items: z.array(sheetItemSchema).max(1000).default(() => []) });
export const sheetSchema = z.object({
  id: key, name: label, about: short(2000), sections: z.array(sheetSectionSchema).max(200).default(() => []), created: count, updated: count,
});
// A flashcard. It comes back on the same ladder of gaps as a solved problem; switching its revision off pauses it.
export const cardSchema = z.object({
  id: key, front: z.string().trim().min(1).max(20000), back: short(20000), code: body.default(''), language: short(30),
  deck: short(120), topics: tagList,
  // What the card was made from, such as "pattern:two-pointers" or "mistake:<id>"; empty for a card you wrote.
  source: short(160),
  revision: revisionSchema.default(blankRevision), created: count, updated: count,
});
const filterSchema = z.object({
  q: short(200), status: z.array(z.enum(dsaStatuses)).default(() => []), difficulty: z.array(z.enum(difficulties)).default(() => []),
  topics: tagList, patterns: tagList, tags: tagList, platform: short(300), sheet: short(120),
  favorite: z.boolean().default(false), due: z.boolean().default(false), code: z.enum(['', 'yes', 'no']).default(''),
  method: z.enum(['', 'Independent', 'With hints', 'After solution', 'Unsolved', 'Unknown']).default(''),
});
const sortSchema = z.object({ by: z.enum(sortKeys).default('updated'), desc: z.boolean().default(true) });
const columnList = z.array(z.enum(columnKeys)).max(columnKeys.length);
const viewSchema = z.object({ id: key, name: label, filter: filterSchema, sort: sortSchema, columns: columnList });
// Daily and weekly targets; 0 switches a target off.
const goalsSchema = z.object({
  solved: z.number().int().min(0).max(50).default(2), minutes: z.number().int().min(0).max(600).default(45),
  weekly: z.number().int().min(0).max(300).default(10),
});
// Minutes allowed per problem in timed practice.
const limitsSchema = z.object({
  Easy: z.number().int().min(1).max(240).default(15), Medium: z.number().int().min(1).max(240).default(25),
  Hard: z.number().int().min(1).max(240).default(40),
});
export const settingsSchema = z.object({
  id: z.literal('main'),
  // When the old tracker's problems were brought over; 0 until that has happened.
  legacy: count.default(0),
  autoRevise: z.boolean().default(true),
  intervals: z.array(z.number().int().min(1).max(365)).min(2).max(12).default(() => [...defaultIntervals]),
  planner: z.boolean().default(true), reviewMinutes: z.number().int().min(1).max(120).default(10),
  language: z.string().max(30).default('C++'), platform: z.string().max(300).default('LeetCode'),
  columns: columnList.default((): ColumnKey[] => ['difficulty', 'status', 'topics', 'attempts', 'review']),
  sort: sortSchema.default(() => ({ by: 'updated' as const, desc: true })),
  views: z.array(viewSchema).max(30).default(() => []),
  goals: goalsSchema.default(() => ({ solved: 2, minutes: 45, weekly: 10 })),
  limits: limitsSchema.default(() => ({ Easy: 15, Medium: 25, Hard: 40 })),
  // The roadmaps and sheets you are working through, by key, most recently followed first.
  following: z.array(key).max(30).default(() => []),
  // Achievement levels reached, as the day each was first seen ('' when it predates the record): { solved: ['', '2026-12-20'] }.
  awards: z.record(z.string().regex(/^[a-z]{2,20}$/), z.array(day).max(12)).default(() => ({})),
});

export type Status = (typeof dsaStatuses)[number];
export type Outcome = (typeof outcomes)[number];
export type Help = (typeof helps)[number];
export type Method = (typeof methods)[number];
export type Rating = (typeof ratings)[number];
export type ColumnKey = (typeof columnKeys)[number];
export type SortKey = (typeof sortKeys)[number];
export type Difficulty = (typeof difficulties)[number];
export type Solution = z.infer<typeof solutionSchema>;
export type Revision = z.infer<typeof revisionSchema>;
export type Problem = z.infer<typeof problemSchema>;
export type Attempt = z.infer<typeof attemptSchema>;
export type Mistake = z.infer<typeof mistakeSchema>;
export type DsaNote = z.infer<typeof noteSchema>;
export type Folder = z.infer<typeof folderSchema>;
export type Pattern = z.infer<typeof patternSchema>;
export type Template = z.infer<typeof templateSchema>;
export type SheetRecord = z.infer<typeof sheetSchema>;
export type Card = z.infer<typeof cardSchema>;
export type Filter = z.infer<typeof filterSchema>;
export type Sort = z.infer<typeof sortSchema>;
export type View = z.infer<typeof viewSchema>;
export type Settings = z.infer<typeof settingsSchema>;

// Each collection is one record kind in storage. The store began with the DSA system and keeps its name;
// it now also carries the other things that are kept one record each, such as college subjects.
export const collections = {
  problems: { kind: 'problem', schema: problemSchema }, attempts: { kind: 'attempt', schema: attemptSchema },
  notes: { kind: 'note', schema: noteSchema }, folders: { kind: 'folder', schema: folderSchema },
  mistakes: { kind: 'mistake', schema: mistakeSchema }, settings: { kind: 'setting', schema: settingsSchema },
  patterns: { kind: 'pattern', schema: patternSchema }, templates: { kind: 'template', schema: templateSchema },
  sheets: { kind: 'sheet', schema: sheetSchema }, cards: { kind: 'card', schema: cardSchema },
  subjects: { kind: 'subject', schema: subjectSchema }, reviews: { kind: 'review', schema: weeklyReviewSchema },
  sessions: { kind: 'session', schema: sessionSchema },
} as const;
export type Collection = keyof typeof collections;
export type Dsa = { [C in Collection]: Record<string, z.infer<(typeof collections)[C]['schema']>> };
export type Row = { kind: string; id: string; data: unknown };
export type RowKey = Pick<Row, 'kind' | 'id'>;
const names = Object.keys(collections) as Collection[];
const byKind = new Map(names.map(name => [collections[name].kind as string, name]));
type Table = Record<string, { id: string }>;
const table = (d: Dsa, name: Collection) => d[name] as Table;

export const emptyDsa = (): Dsa => ({
  problems: {}, attempts: {}, notes: {}, folders: {}, mistakes: {}, settings: {}, patterns: {}, templates: {}, sheets: {}, cards: {},
  subjects: {}, reviews: {}, sessions: {},
});
const defaults = settingsSchema.parse({ id: 'main' });
export const settingsOf = (d: Dsa): Settings => d.settings.main ?? defaults;
// For use inside a change: makes sure the settings record exists, then returns it for editing.
export const editSettings = (d: Dsa) => d.settings.main ??= settingsSchema.parse({ id: 'main' });

// ---------- Storage ----------
// Rows of an unknown kind (from a newer version) are left alone; rows that fail validation are counted and never overwritten.
export function fromRows(rows: Row[]) {
  const dsa = emptyDsa();
  let skipped = 0;
  for (const row of rows) {
    const name = byKind.get(row.kind);
    if (!name) continue;
    const parsed = collections[name].schema.safeParse(row.data);
    if (parsed.success && parsed.data.id === row.id) table(dsa, name)[row.id] = parsed.data;
    else skipped++;
  }
  return { dsa, skipped };
}
export const toRows = (d: Dsa): Row[] => names.flatMap(name =>
  Object.values(table(d, name)).map(data => ({ kind: collections[name].kind, id: data.id, data })));
// What has to be written to turn the stored state into the current one. Unchanged records keep their identity.
export function diff(saved: Dsa, current: Dsa) {
  const upserts: Row[] = [];
  const deletes: RowKey[] = [];
  for (const name of names) {
    const before = table(saved, name), after = table(current, name), kind = collections[name].kind;
    if (before === after) continue;
    for (const [id, data] of Object.entries(after)) if (before[id] !== data) upserts.push({ kind, id, data });
    for (const id of Object.keys(before)) if (!(id in after)) deletes.push({ kind, id });
  }
  return { upserts, deletes };
}
// Validates every record that differs from `before`. Records are kept exactly as typed (a trailing space in a title
// that is still being written must survive); tidying such as trimming happens when they are next loaded.
export function check(before: Dsa, after: Dsa): { dsa: Dsa; error?: undefined } | { error: string; dsa?: undefined } {
  for (const name of names) {
    const old = table(before, name), next = table(after, name);
    if (old === next) continue;
    for (const [id, data] of Object.entries(next)) {
      if (old[id] === data) continue;
      const parsed = collections[name].schema.safeParse(data);
      if (!parsed.success) {
        const issue = parsed.error.issues[0];
        return { error: `check ${issue.path.filter(part => typeof part === 'string').at(-1) || 'this value'} (${issue.message.toLowerCase()})` };
      }
      if (parsed.data.id !== id) return { error: 'this entry has a mismatched id' };
      if (JSON.stringify(parsed.data).length > recordLimit) return { error: 'this entry is too large; shorten its text or code' };
    }
  }
  return { dsa: after };
}
export const exportDsa = (d: Dsa) => ({ format: 1 as const, ...Object.fromEntries(names.map(name => [name, Object.values(table(d, name))])) });
const backupSchema = z.object({
  format: z.literal(1), problems: z.array(problemSchema).default(() => []), attempts: z.array(attemptSchema).default(() => []),
  notes: z.array(noteSchema).default(() => []), folders: z.array(folderSchema).default(() => []),
  mistakes: z.array(mistakeSchema).default(() => []), settings: z.array(settingsSchema).max(1).default(() => []),
  patterns: z.array(patternSchema).default(() => []), templates: z.array(templateSchema).default(() => []),
  sheets: z.array(sheetSchema).default(() => []), cards: z.array(cardSchema).default(() => []),
  subjects: z.array(subjectSchema).default(() => []), reviews: z.array(weeklyReviewSchema).default(() => []),
  sessions: z.array(sessionSchema).default(() => []),
});
// Reads the DSA part of a backup file. Anything invalid rejects the whole file.
export function parseDsa(raw: unknown): Dsa {
  const parsed = backupSchema.parse(raw);
  const dsa = emptyDsa();
  for (const name of names) for (const record of parsed[name]) table(dsa, name)[record.id] = record;
  return dsa;
}

// ---------- Moving over from the old tracker ----------
type Legacy = Data['problems'][number];
const legacyStatus: Record<Legacy['status'], Status> = { Unattempted: 'Unattempted', Attempted: 'Attempting', Solved: 'Solved', Revisit: 'Needs Revision' };
export const splitTags = (text: string) => [...new Set(text.split(',').map(part => part.trim().slice(0, 80)).filter(Boolean))].slice(0, 40);
// Keeps the same id, text, solution, review date and lecture link. No attempts are invented.
export function fromLegacy(p: Legacy, now: number): Problem {
  const written = [p.approach, p.solution, p.time, p.space].some(value => value.trim());
  return problemSchema.parse({
    id: p.id, title: p.title, url: p.url, platform: p.platform, difficulty: p.difficulty, status: legacyStatus[p.status],
    topics: splitTags(p.topics), lesson: p.lesson, solved: p.solved, created: now, updated: now, legacy: true,
    solutions: written ? [{ id: newId(), code: p.solution, approach: p.approach, time: p.time, space: p.space }] : [],
    revision: { on: !!p.review, stage: 0, due: p.review, history: [] },
  });
}
// Existing records are never overwritten, so running this again adds only what is missing.
// A problem that cannot be converted is counted and left where it is.
export function importLegacy(d: Dsa, legacy: Legacy[], now: number) {
  let added = 0, failed = 0;
  legacy.forEach((p, i) => {
    if (d.problems[p.id]) return;
    try {
      d.problems[p.id] = fromLegacy(p, now - i);
      added++;
    } catch {
      failed++;
    }
  });
  return { added, failed };
}

// ---------- Attempts, status and mastery ----------
// How a problem was solved comes from the attempt, and stays separate from the problem's status.
export const method = (a: Pick<Attempt, 'outcome' | 'help'>): Method => a.outcome !== 'Solved' ? 'Unsolved' :
  a.help === 'None' ? 'Independent' : a.help === 'Hint' || a.help === 'Discussion' ? 'With hints' : 'After solution';
const newest = (a: Attempt, b: Attempt) => b.date.localeCompare(a.date) || b.at - a.at;
// Attempts grouped by problem, newest first.
export function attemptsByProblem(d: Dsa) {
  const groups = new Map<string, Attempt[]>();
  for (const a of Object.values(d.attempts)) groups.set(a.problem, [...(groups.get(a.problem) ?? []), a]);
  groups.forEach(list => list.sort(newest));
  return groups;
}
export const attemptsOf = (d: Dsa, problem: string) => Object.values(d.attempts).filter(a => a.problem === problem).sort(newest);
// Mastered means: solved unaided on three different days, two good reviews in a row since the last lapse, and confidence of 4 or more.
export function mastery(p: Problem, attempts: Attempt[]) {
  const independent = new Set(attempts.filter(a => method(a) === 'Independent').map(a => a.date)).size;
  const lapse = p.revision.history.findLastIndex(h => h.rating === 'Forgot');
  const reviews = p.revision.history.slice(lapse + 1).filter(h => h.rating === 'Good' || h.rating === 'Easy').length;
  return { independent, reviews, confidence: p.confidence,
    met: independent >= masteryGoals.independent && reviews >= masteryGoals.reviews && p.confidence >= masteryGoals.confidence };
}
const known = (status: Status) => status === 'Solved' || status === 'Mastered' || status === 'Needs Revision';
// `attempts` already includes `a`.
export function statusAfterAttempt(p: Problem, attempts: Attempt[], a: Attempt): Status {
  if (a.outcome === 'Solved') {
    if (method(a) === 'After solution') return 'Needs Revision';
    if (mastery({ ...p, confidence: a.confidence || p.confidence }, attempts).met) return 'Mastered';
    return p.status === 'Mastered' && method(a) === 'Independent' ? 'Mastered' : 'Solved';
  }
  if (a.outcome === 'Stuck') return 'Stuck';
  return known(p.status) ? 'Needs Revision' : 'Attempting';
}
// Keeps the first-solved date in step with the status and the attempts.
export function settle(p: Problem, attempts: Attempt[], today: string) {
  const first = attempts.filter(a => a.outcome === 'Solved').map(a => a.date).sort()[0] || '';
  if (first) p.solved = p.solved && p.solved < first ? p.solved : first;
  else if (p.status === 'Solved' || p.status === 'Mastered') p.solved ||= today;
  else if (p.status !== 'Needs Revision') p.solved = '';
}
// A status picked by hand: the first-solved date follows, and a solved problem joins revision when that is switched on.
export function setStatus(d: Dsa, problemId: string, status: Status, today: string) {
  const p = d.problems[problemId];
  if (!p || p.status === status) return;
  p.status = status;
  settle(p, attemptsOf(d, p.id), today);
  const s = settingsOf(d);
  if (s.autoRevise && !p.revision.on && (status === 'Solved' || status === 'Needs Revision')) startRevision(p, today, s.intervals);
  p.updated = Date.now();
}
// Adds or updates an attempt, then brings the problem up to date. A status passed in wins over the suggested one.
export function logAttempt(d: Dsa, a: Attempt, today: string, status?: Status) {
  const p = d.problems[a.problem];
  if (!p) return;
  const previous = d.attempts[a.id];
  const latest = !Object.values(d.attempts).some(other => other.problem === p.id && other.id !== a.id && newest(other, a) < 0);
  d.attempts[a.id] = a;
  const all = attemptsOf(d, p.id);
  if (latest) {
    if (a.confidence) p.confidence = a.confidence;
    p.status = status ?? statusAfterAttempt(p, all, a);
  }
  // When the attempt that set the first-solved date is edited, the date is worked out again.
  const was = p.solved;
  if (previous?.outcome === 'Solved' && previous.date === was) p.solved = '';
  settle(p, all, was || today);
  p.updated = Date.now();
  const s = settingsOf(d);
  if (s.autoRevise && !p.revision.on && latest && (a.outcome === 'Solved' || p.status === 'Needs Revision')) startRevision(p, today, s.intervals);
}
export function removeAttempt(d: Dsa, attemptId: string, today: string) {
  const a = d.attempts[attemptId];
  if (!a) return;
  delete d.attempts[attemptId];
  for (const m of Object.values(d.mistakes)) if (m.attempt === attemptId) m.attempt = '';
  const p = d.problems[a.problem];
  if (!p) return;
  const rest = attemptsOf(d, p.id);
  // If this attempt set the first-solved date, the date moves to the next solved attempt, or stays when none is left.
  const was = p.solved;
  if (was === a.date) p.solved = '';
  settle(p, rest, was || today);
  p.updated = Date.now();
}
// Attempts go with the problem. Mistakes and notes are kept, unlinked.
export function removeProblem(d: Dsa, problemId: string) {
  delete d.problems[problemId];
  for (const a of Object.values(d.attempts)) if (a.problem === problemId) delete d.attempts[a.id];
  for (const m of Object.values(d.mistakes)) if (m.problem === problemId) Object.assign(m, { problem: '', attempt: '' });
  for (const n of Object.values(d.notes)) if (n.problems.includes(problemId)) n.problems = n.problems.filter(x => x !== problemId);
}
// Notes and subfolders move up to the folder's parent.
export function removeFolder(d: Dsa, folderId: string) {
  const parent = d.folders[folderId]?.parent ?? '';
  delete d.folders[folderId];
  for (const f of Object.values(d.folders)) if (f.parent === folderId) f.parent = parent;
  for (const n of Object.values(d.notes)) if (n.folder === folderId) n.folder = parent;
}
export function removeNote(d: Dsa, noteId: string) {
  delete d.notes[noteId];
  for (const n of Object.values(d.notes)) if (n.links.includes(noteId)) n.links = n.links.filter(x => x !== noteId);
}
export function folderPath(folders: Record<string, Folder>, folderId: string) {
  const parts: string[] = [];
  const seen = new Set<string>();
  for (let f = folders[folderId]; f && !seen.has(f.id); f = folders[f.parent]) {
    seen.add(f.id);
    parts.unshift(f.name);
  }
  return parts.join(' / ');
}
// A folder together with everything nested inside it.
export function folderTree(folders: Record<string, Folder>, folderId: string) {
  const result = new Set([folderId]);
  for (const current of result) for (const f of Object.values(folders)) if (f.parent === current) result.add(f.id);
  return result;
}
export type Stats = ReturnType<typeof statsFor>;
export function statsFor(p: Problem, attempts: Attempt[]) {
  const solved = attempts.filter(a => a.outcome === 'Solved');
  const timed = attempts.filter(a => a.seconds > 0);
  const solveTimes = solved.filter(a => a.seconds > 0).map(a => a.seconds);
  const seconds = attempts.reduce((n, a) => n + a.seconds, 0);
  const best = (['Independent', 'With hints', 'After solution'] as const).find(m => solved.some(a => method(a) === m));
  return {
    attempts: attempts.length, seconds, solves: solved.length,
    fastest: solveTimes.length ? Math.min(...solveTimes) : 0,
    average: timed.length ? Math.round(seconds / timed.length) : 0,
    last: attempts.reduce((latest, a) => a.date > latest ? a.date : latest, ''),
    // A solve from before tracking began is unknown, not unsolved.
    method: (best ?? (p.solved ? 'Unknown' : attempts.length ? 'Unsolved' : '')) as Method | 'Unknown' | '',
  };
}

// ---------- Spaced revision ----------
export const isDue = (p: Problem, today: string) => p.revision.on && !!p.revision.due && p.revision.due <= today;
export const dueProblems = (d: Dsa, today: string) => Object.values(d.problems).filter(p => isDue(p, today))
  .sort((a, b) => a.revision.due.localeCompare(b.revision.due) || a.title.localeCompare(b.title));
export function startRevision(p: Problem, from: string, intervals: number[], due = '') {
  p.revision.on = true;
  p.revision.stage = 0;
  p.revision.due = due || shift(from, intervals[0]);
}
// Forgot starts over tomorrow, Hard repeats the step at half its length, Good moves on one step and Easy two.
// The next date always counts from the day the review is done, not from the day it was due.
export function nextReview(r: Revision, rating: Rating, today: string, intervals: number[]) {
  const last = intervals.length - 1;
  const current = Math.min(r.stage, last);
  const next = rating === 'Forgot' ? 0 : rating === 'Hard' ? current : Math.min(last, current + (rating === 'Good' ? 1 : 2));
  const days = rating === 'Forgot' ? intervals[0] : rating === 'Hard' ? Math.max(1, Math.round(intervals[current] / 2)) : intervals[next];
  return { stage: next, days, due: shift(today, days) };
}
// Flashcards use the same ladder. A card never seen before comes back after the first gap on Good, and skips one step on Easy.
export const isCardDue = (c: Card, today: string) => c.revision.on && !!c.revision.due && c.revision.due <= today;
export const dueCards = (d: Dsa, today: string) => Object.values(d.cards).filter(c => isCardDue(c, today))
  .sort((a, b) => a.revision.due.localeCompare(b.revision.due) || a.created - b.created || a.id.localeCompare(b.id));
export function nextCardReview(r: Revision, rating: Rating, today: string, intervals: number[]) {
  if (r.history.length) return nextReview(r, rating, today, intervals);
  const stage = rating === 'Easy' ? 1 : 0;
  return { stage, days: intervals[stage], due: shift(today, intervals[stage]) };
}
export function reviewCard(d: Dsa, cardId: string, rating: Rating, today: string) {
  const card = d.cards[cardId];
  if (!card) return;
  const r = card.revision;
  const next = nextCardReview(r, rating, today, settingsOf(d).intervals);
  r.history.push({ date: today, rating, stage: r.stage, due: r.due, next: next.due });
  if (r.history.length > 500) r.history.splice(0, r.history.length - 500);
  Object.assign(r, { on: true, stage: next.stage, due: next.due });
  card.updated = Date.now();
  return next;
}
export function statusAfterReview(p: Problem, attempts: Attempt[], rating: Rating): Status {
  if (rating === 'Forgot') return 'Needs Revision';
  if (rating === 'Hard') return p.status === 'Mastered' ? 'Solved' : p.status;
  if (mastery(p, attempts).met) return 'Mastered';
  return p.status === 'Needs Revision' ? 'Solved' : p.status;
}
// Records a review and returns the status the problem ends up with.
export function review(d: Dsa, problemId: string, rating: Rating, today: string) {
  const p = d.problems[problemId];
  if (!p) return;
  const r = p.revision;
  const next = nextReview(r, rating, today, settingsOf(d).intervals);
  r.history.push({ date: today, rating, stage: r.stage, due: r.due, next: next.due });
  if (r.history.length > 500) r.history.splice(0, r.history.length - 500);
  Object.assign(r, { on: true, stage: next.stage, due: next.due });
  p.confidence = rating === 'Forgot' ? 1 : rating === 'Hard' ? Math.min(p.confidence || 3, 3) : rating === 'Good' ? Math.max(p.confidence, 4) : 5;
  p.status = statusAfterReview(p, attemptsOf(d, p.id), rating);
  p.updated = Date.now();
  return p.status;
}

// ---------- Planner ----------
// Reviews appear in the study planner as one block per day, with a fixed id so a day never gets two.
export const revisionTaskId = (date: string) => `dsa-rev-${date}`;
export const isRevisionTask = (t: Pick<Task, 'id'>) => t.id.startsWith('dsa-rev-');
// Returns the planner's tasks with the revision blocks brought up to date, or null when nothing has to change.
export function syncPlanner(tasks: Task[], problems: Problem[], today: string, s: Pick<Settings, 'planner' | 'reviewMinutes'>): Task[] | null {
  const want = new Map<string, { title: string; minutes: number; finished: boolean }>();
  const block = (n: number) => Math.min(1440, Math.max(5, n * s.reviewMinutes));
  const name = (n: number) => `DSA revision · ${n} problem${n === 1 ? '' : 's'}`;
  if (s.planner) {
    const queued = problems.filter(p => p.revision.on && p.revision.due);
    const pending = queued.filter(p => p.revision.due <= today).length;
    const reviewed = problems.filter(p => p.revision.history.some(h => h.date === today)).length;
    if (pending) want.set(today, { title: name(pending), minutes: block(pending), finished: false });
    else if (reviewed) want.set(today, { title: `DSA revision · ${reviewed} reviewed`, minutes: block(reviewed), finished: true });
    const horizon = shift(today, 60);
    const ahead = new Map<string, number>();
    for (const p of queued) if (p.revision.due > today && p.revision.due <= horizon) ahead.set(p.revision.due, (ahead.get(p.revision.due) || 0) + 1);
    ahead.forEach((n, date) => want.set(date, { title: name(n), minutes: block(n), finished: false }));
  }
  let changed = false;
  const result: Task[] = [];
  for (const t of tasks) {
    if (!isRevisionTask(t)) {
      result.push(t);
      continue;
    }
    const date = t.id.slice(8);
    const target = want.get(date);
    want.delete(date);
    // A block with no reviews behind it is removed, unless it was completed or marked not completed: those stay as history.
    if (!target) {
      if (t.done || t.missed) result.push(t);
      else changed = true;
      continue;
    }
    // A tick or a not-completed mark made by hand holds until the number of pending reviews changes.
    const held = t.title === target.title;
    const done = target.finished || (t.done && held);
    const missed = !done && t.missed && held;
    if (held && t.minutes === target.minutes && t.done === done && t.missed === missed && t.date === date && t.type === 'Revision') {
      result.push(t);
      continue;
    }
    result.push({ ...t, title: target.title, minutes: target.minutes, done, missed, date, type: 'Revision' });
    changed = true;
  }
  [...want].sort(([a], [b]) => a.localeCompare(b)).forEach(([date, target]) => {
    result.push({ id: revisionTaskId(date), title: target.title, type: 'Revision', date, time: '', minutes: target.minutes,
      done: target.finished, missed: false, lesson: '', start: 0, end: 0, generated: false });
    changed = true;
  });
  return changed ? result : null;
}

// ---------- Finding problems ----------
export const emptyFilter = (): Filter => filterSchema.parse({});
export const filterCount = (f: Filter) => f.status.length + f.difficulty.length + f.topics.length + f.patterns.length + f.tags.length +
  [f.platform, f.sheet, f.favorite, f.due, f.code, f.method].filter(Boolean).length;
const anyOf = (wanted: string[], have: string[]) => !wanted.length ||
  wanted.some(w => have.some(h => h.toLowerCase() === w.toLowerCase()));
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
export function matches(p: Problem, f: Filter, today: string, stats: Pick<Stats, 'method'>) {
  return (!f.q.trim() || includes(f.q, p.title, p.number, p.platform, p.sheet, ...p.topics, ...p.patterns, ...p.tags, ...p.companies)) &&
    (!f.status.length || f.status.includes(p.status)) && (!f.difficulty.length || f.difficulty.includes(p.difficulty)) &&
    anyOf(f.topics, p.topics) && anyOf(f.patterns, p.patterns) && anyOf(f.tags, p.tags) &&
    (!f.platform || same(f.platform, p.platform)) && (!f.sheet || same(f.sheet, p.sheet)) &&
    (!f.favorite || p.favorite) && (!f.due || isDue(p, today)) &&
    (!f.code || (f.code === 'yes') === p.solutions.some(s => s.code.trim() !== '')) && (!f.method || stats.method === f.method);
}
export type Listed = { p: Problem; s: Stats };
const order = { Easy: 0, Medium: 1, Hard: 2 };
const sorters: Record<SortKey, (a: Listed, b: Listed) => number> = {
  updated: (a, b) => a.p.updated - b.p.updated, added: (a, b) => a.p.created - b.p.created,
  title: (a, b) => a.p.title.localeCompare(b.p.title), difficulty: (a, b) => order[a.p.difficulty] - order[b.p.difficulty],
  status: (a, b) => dsaStatuses.indexOf(a.p.status) - dsaStatuses.indexOf(b.p.status),
  last: (a, b) => a.s.last.localeCompare(b.s.last), review: (a, b) => a.p.revision.due.localeCompare(b.p.revision.due),
  attempts: (a, b) => a.s.attempts - b.s.attempts, time: (a, b) => a.s.seconds - b.s.seconds,
  confidence: (a, b) => a.p.confidence - b.p.confidence,
};
// Rows with nothing to sort on (never attempted, not in revision) always go last.
const unranked: Partial<Record<SortKey, (row: Listed) => boolean>> = {
  last: row => !row.s.last, review: row => !(row.p.revision.on && row.p.revision.due), confidence: row => !row.p.confidence,
};
export function sortRows(rows: Listed[], sort: Sort) {
  const blank = unranked[sort.by] ?? (() => false);
  return [...rows].sort((a, b) => Number(blank(a)) - Number(blank(b)) || (sort.desc ? -1 : 1) * sorters[sort.by](a, b) ||
    a.p.title.localeCompare(b.p.title));
}
// Every value in use for a tag-like field, most used first, for filters and suggestions.
export function tally<T>(items: T[], pick: (item: T) => string[]) {
  const counts = new Map<string, { name: string; count: number }>();
  for (const item of items) for (const value of pick(item)) {
    const entry = counts.get(value.toLowerCase()) ?? { name: value, count: 0 };
    entry.count++;
    counts.set(value.toLowerCase(), entry);
  }
  return [...counts.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}
// Days with DSA activity, for the study streak and the activity calendar.
export function activeDsaDays(d: Dsa) {
  return new Set([
    ...Object.values(d.attempts).map(a => a.date),
    ...Object.values(d.problems).flatMap(p => [p.solved, ...p.revision.history.map(h => h.date)]),
    ...Object.values(d.cards).flatMap(c => c.revision.history.map(h => h.date)),
  ].filter(Boolean));
}

// ---------- New entries ----------
const sites: [RegExp, string][] = [
  [/(^|\.)leetcode\.(com|cn)$/, 'LeetCode'], [/(^|\.)geeksforgeeks\.org$/, 'GeeksforGeeks'], [/(^|\.)codeforces\.com$/, 'Codeforces'],
  [/(^|\.)codechef\.com$/, 'CodeChef'], [/(^|\.)hackerrank\.com$/, 'HackerRank'], [/(^|\.)atcoder\.jp$/, 'AtCoder'],
  [/(^|\.)interviewbit\.com$/, 'InterviewBit'], [/(^|\.)(naukri|codingninjas)\.com$/, 'Code360'], [/(^|\.)cses\.fi$/, 'CSES'],
  [/(^|\.)spoj\.com$/, 'SPOJ'], [/(^|\.)hackerearth\.com$/, 'HackerEarth'], [/(^|\.)neetcode\.io$/, 'NeetCode'],
  [/(^|\.)takeuforward\.org$/, 'takeUforward'],
];
// Reads the platform, and a title where the address spells one out, from a pasted problem link.
export function readProblemUrl(input: string) {
  try {
    const link = new URL(input.trim());
    const host = link.hostname.toLowerCase().replace(/^www\./, '');
    const parts = link.pathname.split('/').filter(Boolean);
    const at = parts.findIndex(part => ['problems', 'problem', 'challenges'].includes(part));
    const slug = at >= 0 ? decodeURIComponent(parts[at + 1] || '') : '';
    const title = /[a-z]{2}/i.test(slug) && !/^\d+$/.test(slug) ?
      slug.split(/[-_]+/).filter(Boolean).map(word => word[0].toUpperCase() + word.slice(1)).join(' ').slice(0, 300) : '';
    return { platform: sites.find(([pattern]) => pattern.test(host))?.[1] ?? '', title };
  } catch {
    return { platform: '', title: '' };
  }
}
export const blankSolution = (language = ''): Solution => ({ id: newId(), title: '', kind: 'Solution', language, code: '', approach: '', time: '', space: '' });
export const blankProblem = (s: Settings, now = Date.now()): Problem => ({
  id: newId(), title: '', url: '', platform: s.platform, number: '', difficulty: 'Medium', status: 'Unattempted',
  topics: [], patterns: [], tags: [], companies: [], sheet: '', notes: '', favorite: false, lesson: '', solutions: [],
  revision: blankRevision(), confidence: 0, solved: '', created: now, updated: now, legacy: false,
});
export const blankAttempt = (problem: string, today: string, s: Settings, seconds = 0): Attempt => ({
  id: newId(), problem, date: today, at: Date.now(), seconds, outcome: 'Solved', help: 'None', confidence: 0, language: s.language,
  tried: '', stuck: '', insight: '', mode: 'Practice', limit: 0,
});
export const blankMistake = (today: string, problem = '', attempt = ''): Mistake => ({
  id: newId(), title: '', kind: 'Wrong approach', problem, attempt, what: '', fix: '', avoid: '', topics: [], count: 1, resolved: false,
  date: today, created: Date.now(), updated: Date.now(),
});
export const blankNote = (folder = '', text = '', type: DsaNote['type'] = 'Note'): DsaNote => ({
  id: newId(), title: 'Untitled', text, folder, type, tags: [], favorite: false, trashed: 0, problems: [], links: [],
  created: Date.now(), updated: Date.now(),
});
export const blankPattern = (language = ''): Pattern => ({
  id: newId(), name: '', base: '', hidden: false, summary: '', cues: '', steps: '', pitfalls: '', variations: '', language, code: '',
  time: '', space: '', topics: [], favorite: false, created: Date.now(), updated: Date.now(),
});
export const blankTemplate = (language = ''): Template => ({
  id: newId(), name: '', base: '', hidden: false, group: 'Other', summary: '', notes: '', language, code: '', time: '', space: '', patterns: [],
  created: Date.now(), updated: Date.now(),
});
export const blankSheet = (): SheetRecord => ({ id: newId(), name: '', about: '', sections: [], created: Date.now(), updated: Date.now() });
// A new card is due straight away, so it shows up in the next session.
export const blankCard = (today: string, deck = ''): Card => ({
  id: newId(), front: '', back: '', code: '', language: '', deck, topics: [], source: '',
  revision: { on: true, stage: 0, due: today, history: [] }, created: Date.now(), updated: Date.now(),
});
// Renames a pattern or topic on every problem that carries it, so a renamed pattern keeps its problems.
export function renameTag(d: Dsa, field: 'patterns' | 'topics', from: string, to: string) {
  const old = from.trim().toLowerCase();
  const next = to.trim();
  if (!old || !next || old === next.toLowerCase()) return 0;
  let changed = 0;
  for (const p of Object.values(d.problems)) {
    if (!p[field].some(tag => tag.toLowerCase() === old)) continue;
    const renamed = p[field].map(tag => tag.toLowerCase() === old ? next : tag);
    p[field] = renamed.filter((tag, i) => renamed.findIndex(other => other.toLowerCase() === tag.toLowerCase()) === i);
    changed++;
  }
  return changed;
}
