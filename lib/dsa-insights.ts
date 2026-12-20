// What the DSA records add up to: mastery per topic and pattern, the numbers behind the analytics page, today's goals,
// what to do next, and the queue for a practice session. Everything here is worked out from the records; nothing is stored.
import { differenceInCalendarDays, parseISO } from 'date-fns';
import { difficulties, monday, shift } from './study';
import {
  activeDsaDays, attemptsByProblem, dsaStatuses, dueCards, dueProblems, isDue, method, ratings, settingsOf, statsFor,
  type Difficulty, type Dsa, type Listed, type Problem, type Status,
} from './dsa';

const daysBetween = (from: string, to: string) => differenceInCalendarDays(parseISO(to), parseISO(from));
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
const percent = (share: number) => `${Math.round(share * 100)}%`;
const solvedNow = (status: Status) => status === 'Solved' || status === 'Mastered';
const openNow = (status: Status) => status === 'Unattempted' || status === 'Attempting' || status === 'Stuck';
// Every problem with the numbers from its attempts.
export function listed(d: Dsa): Listed[] {
  const groups = attemptsByProblem(d);
  return Object.values(d.problems).map(p => ({ p, s: statsFor(p, groups.get(p.id) ?? []) }));
}

// ---------- Mastery ----------
export const levels = ['Not started', 'Learning', 'Practising', 'Confident', 'Strong'] as const;
export type Level = (typeof levels)[number];
// Harder problems say more about a topic than easy ones.
const weights: Record<Difficulty, number> = { Easy: 1, Medium: 1.5, Hard: 2 };
// What one problem contributes, from 0 to 100: how far it is, and how it was solved.
export function problemScore({ p, s }: Listed) {
  if (p.status === 'Mastered') return 100;
  if (p.status === 'Solved') return s.method === 'Independent' ? 75 : s.method === 'With hints' ? 60 : 50;
  if (p.status === 'Needs Revision') return 35;
  return p.status === 'Unattempted' ? 0 : 15;
}
export type Group = {
  name: string; total: number; solved: number; mastered: number; open: number; due: number; attempts: number; seconds: number;
  // Share of attempts that ended solved; null before the first attempt.
  rate: number | null; score: number; level: Level;
  // Fewer than three problems: too few to call the topic confident or strong.
  thin: boolean;
};
// Mastery for every value of a tag-like field (topics or patterns): the weighted average of its problems' scores.
export function masteryBy(rows: Listed[], pick: (p: Problem) => string[], today = ''): Group[] {
  const groups = new Map<string, { name: string; rows: Listed[] }>();
  for (const row of rows) for (const name of pick(row.p)) {
    const group = groups.get(name.toLowerCase()) ?? { name, rows: [] };
    group.rows.push(row);
    groups.set(name.toLowerCase(), group);
  }
  return [...groups.values()].map(({ name, rows: members }) => {
    let weight = 0, points = 0, attempts = 0, solves = 0, seconds = 0;
    for (const row of members) {
      weight += weights[row.p.difficulty];
      points += weights[row.p.difficulty] * problemScore(row);
      attempts += row.s.attempts;
      solves += row.s.solves;
      seconds += row.s.seconds;
    }
    const score = Math.round(points / weight);
    const thin = members.length < 3;
    const started = members.some(row => row.p.status !== 'Unattempted');
    const reached: Level = !started ? 'Not started' : score < 30 ? 'Learning' : score < 55 ? 'Practising' : score < 80 ? 'Confident' : 'Strong';
    return {
      name, total: members.length, solved: members.filter(row => solvedNow(row.p.status)).length,
      mastered: members.filter(row => row.p.status === 'Mastered').length, open: members.filter(row => openNow(row.p.status)).length,
      due: today ? members.filter(row => isDue(row.p, today)).length : 0, attempts, seconds, rate: attempts ? solves / attempts : null,
      score, thin, level: thin && (reached === 'Confident' || reached === 'Strong') ? 'Practising' : reached,
    };
  }).sort((a, b) => b.total - a.total || a.name.localeCompare(b.name));
}

// ---------- Goals ----------
export function dsaStreak(d: Dsa, today: string) {
  const days = activeDsaDays(d);
  let day = days.has(today) ? today : shift(today, -1);
  let length = 0;
  while (days.has(day)) {
    length++;
    day = shift(day, -1);
  }
  return length;
}
// Today's and this week's progress against the targets in DSA settings. A goal of 0 is switched off.
export function goalProgress(d: Dsa, today: string) {
  const goals = settingsOf(d).goals;
  const attempts = Object.values(d.attempts);
  const problems = Object.values(d.problems);
  // A problem counts once per period, whether it was solved in a logged attempt or marked as solved by hand.
  const solvedBetween = (from: string, to: string) => new Set([
    ...attempts.filter(a => a.outcome === 'Solved' && a.date >= from && a.date <= to).map(a => a.problem),
    ...problems.filter(p => p.solved && p.solved >= from && p.solved <= to).map(p => p.id),
  ]).size;
  const seconds = attempts.filter(a => a.date === today).reduce((n, a) => n + a.seconds, 0);
  return {
    solved: { have: solvedBetween(today, today), goal: goals.solved },
    minutes: { have: Math.round(seconds / 60), goal: goals.minutes },
    weekly: { have: solvedBetween(monday(today), today), goal: goals.weekly },
    reviews: { done: problems.reduce((n, p) => n + p.revision.history.filter(h => h.date === today).length, 0), due: problems.filter(p => isDue(p, today)).length },
    cards: { done: Object.values(d.cards).reduce((n, c) => n + c.revision.history.filter(h => h.date === today).length, 0), due: dueCards(d, today).length },
    streak: dsaStreak(d, today),
  };
}

// ---------- Analytics ----------
export const spans = ['month', 'quarter', 'year', 'all'] as const;
export type Span = (typeof spans)[number];
export type Bucket = { key: string; Easy: number; Medium: number; Hard: number; attempts: number; seconds: number };
const monthKey = (date: string, add = 0) => {
  const months = Number(date.slice(0, 4)) * 12 + Number(date.slice(5, 7)) - 1 + add;
  return `${Math.floor(months / 12)}-${String(months % 12 + 1).padStart(2, '0')}`;
};
// Numbers for a period ending today. The last 30 days are shown per day, 12 weeks per week, a year and all time per month.
export function analyse(d: Dsa, today: string, span: Span) {
  const rows = listed(d);
  const everyAttempt = Object.values(d.attempts);
  const earliest = [...everyAttempt.map(a => a.date), ...rows.flatMap(row => [row.p.solved, ...row.p.revision.history.map(h => h.date)])]
    .filter(Boolean).sort()[0] ?? today;
  const unit = span === 'month' ? 'day' : span === 'quarter' ? 'week' : 'month';
  const from = span === 'month' ? shift(today, -29) : span === 'quarter' ? shift(monday(today), -77) :
    `${span === 'year' ? monthKey(today, -11) : monthKey(earliest < today ? earliest : today)}-01`;
  const keyOf = (date: string) => unit === 'day' ? date : unit === 'week' ? monday(date) : date.slice(0, 7);
  const keys: string[] = [];
  if (unit === 'month') for (let key = from.slice(0, 7); key <= today.slice(0, 7); key = monthKey(`${key}-01`, 1)) keys.push(key);
  else for (let date = from; date <= today; date = shift(date, unit === 'day' ? 1 : 7)) keys.push(date);
  const buckets = new Map(keys.map(key => [key, { key, Easy: 0, Medium: 0, Hard: 0, attempts: 0, seconds: 0 } as Bucket]));
  const within = (date: string) => !!date && date >= from && date <= today;

  const attempts = everyAttempt.filter(a => within(a.date));
  const solves = attempts.filter(a => a.outcome === 'Solved');
  const timedSolves = solves.filter(a => a.seconds > 0);
  const reviews = rows.flatMap(row => row.p.revision.history.filter(h => within(h.date)));
  const firstSolves = rows.filter(row => within(row.p.solved));
  for (const row of firstSolves) buckets.get(keyOf(row.p.solved))![row.p.difficulty]++;
  for (const a of attempts) {
    const bucket = buckets.get(keyOf(a.date))!;
    bucket.attempts++;
    bucket.seconds += a.seconds;
  }
  const average = (list: { seconds: number }[]) => list.length ? Math.round(list.reduce((n, a) => n + a.seconds, 0) / list.length) : 0;
  // An attempt from a timed session with no time on the clock cannot be judged against the limit.
  const timed = attempts.filter(a => a.limit > 0 && a.seconds > 0);
  const kinds = new Map<string, number>();
  for (const m of Object.values(d.mistakes)) if (within(m.date)) kinds.set(m.kind, (kinds.get(m.kind) || 0) + 1);
  return {
    from, unit,
    // Monthly charts stay readable at three years; the totals still cover the whole period.
    buckets: [...buckets.values()].slice(-36),
    totals: {
      solved: firstSolves.length, attempts: attempts.length, seconds: attempts.reduce((n, a) => n + a.seconds, 0),
      rate: attempts.length ? solves.length / attempts.length : null,
      unaided: solves.length ? solves.filter(a => method(a) === 'Independent').length / solves.length : null,
      solveTime: average(timedSolves), reviews: reviews.length,
      retention: reviews.length ? reviews.filter(h => h.rating === 'Good' || h.rating === 'Easy').length / reviews.length : null,
      days: new Set([...attempts.map(a => a.date), ...reviews.map(h => h.date)]).size,
      timed: timed.length, inTime: timed.filter(a => a.outcome === 'Solved' && a.seconds <= a.limit).length,
    },
    difficulty: difficulties.map(name => {
      const members = rows.filter(row => row.p.difficulty === name);
      const ids = new Set(members.map(row => row.p.id));
      const tries = attempts.filter(a => ids.has(a.problem));
      const done = tries.filter(a => a.outcome === 'Solved');
      return { name, total: members.length, solved: members.filter(row => solvedNow(row.p.status)).length, attempts: tries.length,
        rate: tries.length ? done.length / tries.length : null, solveTime: average(done.filter(a => a.seconds > 0)) };
    }),
    statuses: dsaStatuses.map(name => ({ name, count: rows.filter(row => row.p.status === name).length })),
    // How each problem that has been solved was solved at its best.
    methods: (['Independent', 'With hints', 'After solution', 'Unknown'] as const)
      .map(name => ({ name, count: rows.filter(row => row.p.solved && row.s.method === name).length })),
    ratings: ratings.map(name => ({ name, count: reviews.filter(h => h.rating === name).length })),
    mistakes: [...kinds].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)),
  };
}
export type Analysis = ReturnType<typeof analyse>;

// The latest attempts and reviews, newest first.
export type Activity = { key: string; date: string; at: number; problem: string; title: string; kind: 'attempt' | 'review'; result: string; seconds: number };
export function recentActivity(d: Dsa, limit = 8): Activity[] {
  const events: Activity[] = [];
  for (const a of Object.values(d.attempts)) {
    const p = d.problems[a.problem];
    if (p) events.push({ key: a.id, date: a.date, at: a.at, problem: p.id, title: p.title, kind: 'attempt', result: a.outcome, seconds: a.seconds });
  }
  for (const p of Object.values(d.problems)) p.revision.history.forEach((h, i) => {
    events.push({ key: `${p.id}-${i}`, date: h.date, at: 0, problem: p.id, title: p.title, kind: 'review', result: h.rating, seconds: 0 });
  });
  return events.sort((a, b) => b.date.localeCompare(a.date) || b.at - a.at || a.title.localeCompare(b.title)).slice(0, limit);
}

// ---------- Practice ----------
export const practiceModes = ['random', 'weak', 'backlog', 'unaided', 'tag'] as const;
export type PracticeMode = (typeof practiceModes)[number];
// `tag` is a topic or pattern name, used by the 'tag' mode. An empty difficulty means any.
export type PracticeOptions = { mode: PracticeMode; count: number; difficulty: Difficulty | ''; tag: string };
// Every problem a practice mode can draw on, in the order it would be served. Mastered problems are left out; unsolved ones come first.
export function practicePool(d: Dsa, options: Omit<PracticeOptions, 'count'>, random: () => number = Math.random): string[] {
  const rows = listed(d).filter(row => row.p.status !== 'Mastered' && (!options.difficulty || row.p.difficulty === options.difficulty));
  const shuffle = <T>(items: T[]) => {
    const result = [...items];
    for (let i = result.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [result[i], result[j]] = [result[j], result[i]];
    }
    return result;
  };
  const open = (row: Listed) => openNow(row.p.status);
  const unsolvedFirst = (pool: Listed[]) => [...shuffle(pool.filter(open)), ...shuffle(pool.filter(row => !open(row)))];
  const oldestFirst = (pool: Listed[]) => pool.sort((a, b) => a.s.last.localeCompare(b.s.last) || a.p.title.localeCompare(b.p.title));
  let queue: Listed[];
  if (options.mode === 'backlog') queue = oldestFirst(rows.filter(row => row.p.status === 'Attempting' || row.p.status === 'Stuck'));
  else if (options.mode === 'unaided') {
    queue = oldestFirst(rows.filter(row => (row.p.status === 'Solved' || row.p.status === 'Needs Revision') && row.s.method !== 'Independent'));
  } else if (options.mode === 'tag') {
    const tag = options.tag.trim().toLowerCase();
    queue = unsolvedFirst(rows.filter(row => [...row.p.topics, ...row.p.patterns].some(name => name.toLowerCase() === tag)));
  } else if (options.mode === 'weak') {
    // Topics from weakest to strongest; within a topic, what is still unsolved comes first.
    const topics = masteryBy(rows, p => p.topics).sort((a, b) => a.score - b.score || a.name.localeCompare(b.name));
    const taken = new Set<string>();
    queue = topics.flatMap(topic => unsolvedFirst(rows.filter(row => row.p.topics.some(name => name.toLowerCase() === topic.name.toLowerCase())))
      .filter(row => !taken.has(row.p.id) && !!taken.add(row.p.id)));
  } else queue = unsolvedFirst(rows);
  return queue.map(row => row.p.id);
}
// The problems for one session: the first few of the pool, 20 at most.
export const practiceQueue = (d: Dsa, options: PracticeOptions, random: () => number = Math.random) =>
  practicePool(d, options, random).slice(0, Math.min(20, Math.max(1, Math.floor(options.count) || 1)));

// ---------- What to do next ----------
export type Advice = {
  key: string; title: string; reason: string; weight: number;
  action: { kind: 'review' } | { kind: 'problem'; id: string } | { kind: 'practice'; options: PracticeOptions } | { kind: 'mistakes' } |
    { kind: 'schedule'; ids: string[] } | { kind: 'add' } | { kind: 'cards' } | { kind: 'sheet'; key: string };
};
// Suggestions from your own records, most useful first. Each one says what it is based on.
export function recommend(d: Dsa, today: string): Advice[] {
  const rows = listed(d);
  const advice: Advice[] = [];
  if (!rows.length) {
    return [{ key: 'add', weight: 10, action: { kind: 'add' }, title: 'Add the problems you are working on',
      reason: 'Paste a link and the name fills in. Revision, mastery and these suggestions all build on your problem list.' }];
  }
  const ago = (date: string) => {
    const days = daysBetween(date, today);
    return days <= 0 ? 'today' : days === 1 ? 'yesterday' : `${days} days ago`;
  };

  const due = dueProblems(d, today);
  if (due.length) {
    const late = daysBetween(due[0].revision.due, today);
    advice.push({ key: 'review', weight: 100 + Math.min(late, 20), action: { kind: 'review' }, title: `Review ${plural(due.length, 'problem')}`,
      reason: late > 0 ? `The oldest has been waiting ${plural(late, 'day')}. A late review still beats a skipped one.` :
        'They are due today. Recall each one before you look at your solution.' });
  }

  const cards = dueCards(d, today);
  if (cards.length) {
    advice.push({ key: 'cards', weight: 90, action: { kind: 'cards' }, title: `Go through ${plural(cards.length, 'flashcard')}`,
      reason: `${cards.length === 1 ? 'It is' : 'They are'} due, and a card takes seconds. Answer in your head before you turn it over.` });
  }

  const waiting = rows.filter(row => (row.p.status === 'Stuck' || row.p.status === 'Attempting') && row.s.last && row.s.last < today)
    .sort((a, b) => b.s.last.localeCompare(a.s.last));
  if (waiting.length) {
    const { p, s } = waiting[0];
    advice.push({ key: `stuck-${p.id}`, weight: 80, action: { kind: 'problem', id: p.id }, title: `Go back to ${p.title}`,
      reason: `You ${p.status === 'Stuck' ? 'got stuck on' : 'last worked on'} it ${ago(s.last)}. A fresh look often gets it.` +
        (waiting.length > 1 ? ` ${plural(waiting.length - 1, 'more unfinished problem')} after that.` : '') });
  }

  const topics = masteryBy(rows, p => p.topics);
  const failing = topics.filter(topic => topic.attempts >= 3 && topic.rate !== null && topic.rate < 0.5 && topic.total > topic.mastered)
    .sort((a, b) => a.rate! - b.rate! || b.attempts - a.attempts)[0];
  const lowest = topics.filter(topic => !topic.thin && topic.level !== 'Not started' && topic.score < 55 && topic.total > topic.mastered)
    .sort((a, b) => a.score - b.score)[0];
  if (failing) {
    advice.push({ key: `weak-${failing.name}`, weight: 70, title: `Practise ${failing.name}`,
      action: { kind: 'practice', options: { mode: 'tag', tag: failing.name, count: 3, difficulty: '' } },
      reason: `You solve ${percent(failing.rate!)} of your attempts in ${failing.name}, the lowest of your topics (${plural(failing.attempts, 'attempt')}).` });
  } else if (lowest) {
    advice.push({ key: `weak-${lowest.name}`, weight: 60, title: `Practise ${lowest.name}`,
      action: { kind: 'practice', options: { mode: 'tag', tag: lowest.name, count: 3, difficulty: '' } },
      reason: `${lowest.name} scores ${lowest.score} out of 100, the lowest of your topics with three or more problems.` });
  }

  const helped = rows.filter(row => (row.p.status === 'Solved' || row.p.status === 'Needs Revision') &&
    (row.s.method === 'After solution' || row.s.method === 'With hints') && row.s.last <= shift(today, -2))
    .sort((a, b) => Number(b.s.method === 'After solution') - Number(a.s.method === 'After solution') || a.s.last.localeCompare(b.s.last));
  if (helped.length) {
    const { p, s } = helped[0];
    advice.push({ key: `unaided-${p.id}`, weight: s.method === 'After solution' ? 62 : 50, action: { kind: 'problem', id: p.id },
      title: `Solve ${p.title} without help`,
      reason: `So far you have only solved it ${s.method === 'After solution' ? 'after seeing the solution' : 'with a hint'}. Solving it alone is what makes it stick.` });
  }

  const repeated = Object.values(d.mistakes).filter(m => !m.resolved && m.count >= 2).sort((a, b) => b.count - a.count || b.date.localeCompare(a.date))[0];
  if (repeated) {
    advice.push({ key: `mistake-${repeated.id}`, weight: 58, action: { kind: 'mistakes' }, title: `Reread: ${repeated.title}`,
      reason: `This mistake has happened ${repeated.count} times. Read what you wrote about catching it before your next attempt.` });
  }

  // Never scheduled, as opposed to taken out of revision by you (those keep their old date). Problems from before
  // tracking have no solved date and count too. With automatic revision switched off, this is your choice and is left alone.
  const loose = !settingsOf(d).autoRevise ? [] : rows.filter(row => row.p.status === 'Solved' && !row.p.revision.on && !row.p.revision.due &&
    (!row.p.solved || row.p.solved <= shift(today, -7)));
  if (loose.length) {
    advice.push({ key: 'schedule', weight: 45, action: { kind: 'schedule', ids: loose.map(row => row.p.id) },
      title: `Bring ${plural(loose.length, 'solved problem')} back for review`,
      reason: loose.length === 1 ? 'It is solved but not in revision, so nothing will bring it back before you forget it.' :
        'They are solved but not in revision, so nothing will bring them back before you forget them.' });
  }

  const shaky = rows.filter(row => row.p.status === 'Solved' && row.p.confidence > 0 && row.p.confidence <= 2 && !isDue(row.p, today) &&
    row.s.last <= shift(today, -3)).sort((a, b) => a.p.confidence - b.p.confidence || a.s.last.localeCompare(b.s.last))[0];
  if (shaky) {
    advice.push({ key: `shaky-${shaky.p.id}`, weight: 48, action: { kind: 'problem', id: shaky.p.id }, title: `Rebuild confidence in ${shaky.p.title}`,
      reason: `You rated your confidence ${shaky.p.confidence} out of 5 after solving it.` });
  }

  const easy = rows.filter(row => row.p.difficulty === 'Easy');
  const easySolved = easy.filter(row => solvedNow(row.p.status)).length;
  const easyAttempts = easy.reduce((n, row) => n + row.s.attempts, 0);
  const easyRate = easyAttempts ? easy.reduce((n, row) => n + row.s.solves, 0) / easyAttempts : null;
  const medium = rows.filter(row => row.p.difficulty === 'Medium');
  const mediumTried = medium.filter(row => row.p.status !== 'Unattempted').length;
  if (easySolved >= 5 && (easyRate === null || easyRate >= 0.8) && mediumTried * 2 < easySolved && medium.some(row => openNow(row.p.status))) {
    advice.push({ key: 'step-up', weight: 40, action: { kind: 'practice', options: { mode: 'random', tag: '', count: 2, difficulty: 'Medium' } },
      title: 'Move up to Medium problems',
      reason: `You have solved ${easySolved} Easy problems${easyRate === null ? '' : ` at ${percent(easyRate)}`} and tried ${mediumTried === 0 ? 'no' : `only ${mediumTried}`} Medium.` });
  }

  const untouched = rows.filter(row => row.p.status === 'Unattempted')
    .sort((a, b) => difficulties.indexOf(a.p.difficulty) - difficulties.indexOf(b.p.difficulty) || a.p.created - b.p.created);
  if (untouched.length) {
    const { p } = untouched[0];
    advice.push({ key: `start-${p.id}`, weight: 30, action: { kind: 'problem', id: p.id }, title: `Start ${p.title}`,
      reason: `It is the easiest problem on your list that you have not tried${untouched.length > 1 ? `, with ${untouched.length - 1} more waiting` : ''}.` });
  }
  return advice.sort((a, b) => b.weight - a.weight);
}
