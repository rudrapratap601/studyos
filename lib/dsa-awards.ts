// Achievements: milestones worked out from your records. Nothing is claimed by hand. Each has a ladder of levels, and a level
// that has been reached is kept, with the day it was first seen, even if the number behind it later drops.
import { shift } from './study';
import { activeDsaDays, editSettings, method, settingsOf, type Dsa } from './dsa';
import { listed, masteryBy } from './dsa-insights';
import { allSheets, finder, sheetProgress } from './dsa-sheets';

const specs = [
  { key: 'solved', name: 'Problem solver', about: 'Problems you have solved at least once.', levels: [1, 10, 25, 50, 100, 200, 350, 500] },
  { key: 'hard', name: 'Hard hitter', about: 'Hard problems solved.', levels: [1, 5, 15, 30, 50] },
  { key: 'unaided', name: 'On your own', about: 'Problems solved without a hint or the solution.', levels: [5, 20, 50, 100, 200] },
  { key: 'mastered', name: 'Made it stick', about: 'Problems that reached Mastered.', levels: [1, 5, 15, 30, 60] },
  { key: 'streak', name: 'Showing up', about: 'Your longest run of days in a row with any DSA work.', levels: [3, 7, 14, 30, 60, 100] },
  { key: 'goals', name: 'Goal getter', about: 'Days on which you met your daily problem goal.', levels: [1, 7, 30, 100] },
  { key: 'reviews', name: 'Second look', about: 'Reviews of solved problems completed.', levels: [5, 25, 100, 250, 500] },
  { key: 'cards', name: 'Card sharp', about: 'Flashcard reviews completed.', levels: [20, 100, 300, 1000, 2500] },
  { key: 'topics', name: 'Well rounded', about: 'Topics at Confident or Strong.', levels: [1, 3, 6, 10] },
  { key: 'patterns', name: 'Pattern spotter', about: 'Patterns with three or more solved problems.', levels: [1, 5, 10, 15, 20] },
  { key: 'roadmap', name: 'On the path', about: 'Stages of the DSA roadmap completed.', levels: [1, 4, 8, 12, 16] },
  { key: 'lists', name: 'Finisher', about: 'Roadmaps and sheets with every problem solved.', levels: [1, 2, 3] },
  { key: 'timed', name: 'Beat the clock', about: 'Timed attempts solved inside the limit.', levels: [1, 10, 25, 50] },
  { key: 'hours', name: 'Hours in', about: 'Hours of solving logged in your attempts.', levels: [5, 25, 50, 100, 250] },
  { key: 'mistakes', name: 'Lesson learned', about: 'Mistakes you have marked as fixed.', levels: [1, 5, 15, 30] },
  { key: 'notes', name: 'In your own words', about: 'Notes in your DSA notebook.', levels: [1, 5, 15, 30] },
] as const;
export type AwardKey = (typeof specs)[number]['key'];
export const awardKeys = specs.map(spec => spec.key);

// The longest run of consecutive days in a set of dates.
export function longestRun(days: Set<string>) {
  let best = 0;
  for (const day of days) {
    if (days.has(shift(day, -1))) continue;
    let length = 1;
    for (let next = shift(day, 1); days.has(next); next = shift(next, 1)) length++;
    best = Math.max(best, length);
  }
  return best;
}
// The number behind every achievement.
export function measure(d: Dsa): Record<AwardKey, number> {
  const rows = listed(d);
  const attempts = Object.values(d.attempts);
  const goal = settingsOf(d).goals.solved;
  // Problems solved per day: by a logged attempt, or marked as solved on that day.
  const perDay = new Map<string, Set<string>>();
  const count = (day: string, problem: string) => day && perDay.set(day, (perDay.get(day) ?? new Set()).add(problem));
  attempts.forEach(a => a.outcome === 'Solved' && count(a.date, a.problem));
  rows.forEach(row => count(row.p.solved, row.p.id));
  const find = finder(rows.map(row => row.p));
  const lists = allSheets(d).map(sheet => ({ sheet, progress: sheetProgress(sheet, find) }));
  const roadmap = lists.find(entry => entry.sheet.key === 'roadmap');
  return {
    solved: rows.filter(row => row.p.solved).length,
    hard: rows.filter(row => row.p.solved && row.p.difficulty === 'Hard').length,
    unaided: rows.filter(row => row.s.method === 'Independent').length,
    mastered: rows.filter(row => row.p.status === 'Mastered').length,
    streak: longestRun(activeDsaDays(d)),
    goals: goal ? [...perDay.values()].filter(problems => problems.size >= goal).length : 0,
    reviews: rows.reduce((n, row) => n + row.p.revision.history.length, 0),
    cards: Object.values(d.cards).reduce((n, card) => n + card.revision.history.length, 0),
    topics: masteryBy(rows, p => p.topics).filter(group => group.level === 'Confident' || group.level === 'Strong').length,
    patterns: masteryBy(rows, p => p.patterns).filter(group => group.solved >= 3).length,
    roadmap: roadmap ? roadmap.progress.sections.filter(group => group.rows.length > 0 && group.solved === group.rows.length).length : 0,
    lists: lists.filter(entry => entry.progress.total > 0 && entry.progress.solved === entry.progress.total).length,
    timed: attempts.filter(a => a.limit > 0 && a.seconds > 0 && a.outcome === 'Solved' && method(a) !== 'After solution' && a.seconds <= a.limit).length,
    hours: Math.floor(attempts.reduce((n, a) => n + a.seconds, 0) / 3600),
    mistakes: Object.values(d.mistakes).filter(m => m.resolved).length,
    notes: Object.values(d.notes).filter(note => !note.trashed).length,
  };
}

// `reached` counts the levels held: those the number supports now, or those recorded earlier. `dates` are the days each was first seen
// ('' for a level that was already there when achievements were introduced). `next` is the number to get to, if there is a level left.
export type Award = { key: AwardKey; name: string; about: string; levels: readonly number[]; value: number; reached: number; dates: string[]; next?: number };
export function awards(d: Dsa): Award[] {
  const values = measure(d);
  const kept = settingsOf(d).awards;
  return specs.map(spec => {
    const dates = kept[spec.key] ?? [];
    const reached = Math.min(spec.levels.length, Math.max(dates.length, spec.levels.filter(level => values[spec.key] >= level).length));
    return { ...spec, value: values[spec.key], reached, dates, next: spec.levels[reached] };
  });
}
export const awardTotals = (list: Award[]) => ({ reached: list.reduce((n, award) => n + award.reached, 0), levels: list.reduce((n, award) => n + award.levels.length, 0) });
// Records the levels reached since the last look and returns them, newest achievement first. More than three at once is a catch-up
// (the first look, or a restored backup): those are recorded without a date and without fanfare.
export function recordAwards(d: Dsa, today: string) {
  const fresh = awards(d).filter(award => award.reached > award.dates.length);
  const levels = fresh.reduce((n, award) => n + award.reached - award.dates.length, 0);
  if (!levels) return { fresh: [], quiet: true };
  const quiet = levels > 3;
  const kept = editSettings(d).awards;
  for (const award of fresh) kept[award.key] = [...award.dates, ...Array.from({ length: award.reached - award.dates.length }, () => quiet ? '' : today)];
  return { fresh: fresh.map(award => ({ key: award.key, name: award.name, level: award.reached, at: award.levels[award.reached - 1] })), quiet };
}
