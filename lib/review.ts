// The weekly review: one week of the workspace in numbers, what stood out in it, and what was left unfinished.
// All of that is worked out from the tasks, the study log and the records. Only what is written in a review is stored:
// the notes and priorities, with the week's figures as they stood, one record per week.
import { z } from 'zod';
import { activeDays, breakdown, count, date, duration, id as newId, monday, shift, studied, taskState, toMinutes, waiting, type Data, type Task } from './study';
import type { Dsa } from './dsa';
import { daysLeft, subjectProgress } from './subjects';

export const reviewSchema = z.object({
  // The Monday the week begins on.
  id: date, well: z.string().max(4000).default(''), change: z.string().max(4000).default(''),
  // What matters most in the week that follows.
  priorities: z.array(z.string().max(300)).max(3).default(() => []),
  planned: count.default(0), done: count.default(0), missed: count.default(0), seconds: count.default(0), goal: count.default(0),
  saved: count,
});
export type Review = z.infer<typeof reviewSchema>;

const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);
const byTime = (a: Task, b: Task) => a.date.localeCompare(b.date) || (a.time || 'Z').localeCompare(b.time || 'Z');
// The planner's own DSA revision blocks follow the reviews that are due, so they are never carried over by hand.
const managed = (task: Task) => task.id.startsWith('dsa-rev-');
export const weekDays = (start: string) => Array.from({ length: 7 }, (_, i) => shift(start, i));
const worked = (data: Data, start: string) => weekDays(start).some(day => studied(data, day) > 0) ||
  data.tasks.some(task => task.date >= start && task.date <= shift(start, 6));

// The week whose review is waiting: the latest one whose review day has come, if something happened in it and it has
// no review yet. `reviewDay` is a weekday, 0 for Sunday. '' when no review is waiting.
export function reviewDue(data: Data, reviews: Record<string, Review>, today: string) {
  const current = monday(today);
  const week = today >= shift(current, (data.reviewDay + 6) % 7) ? current : shift(current, -7);
  return reviews[week] || !worked(data, week) ? '' : week;
}

export function weekReview(data: Data, records: Dsa, start: string, today: string) {
  const days = weekDays(start);
  const end = days[6];
  const within = (day: string) => day >= start && day <= end;
  const tasks = data.tasks.filter(task => within(task.date)).sort(byTime);
  const done = tasks.filter(task => task.done).length;
  const missed = tasks.filter(task => taskState(task) === 'missed');
  const overdue = tasks.filter(task => waiting(task) && task.date < today);
  const perDay = days.map(day => studied(data, day));
  const seconds = sum(perDay);
  const attempts = Object.values(records.attempts).filter(attempt => within(attempt.date));
  const problems = Object.values(records.problems);
  const cards = Object.values(records.cards);
  const active = activeDays(data, [...Object.values(records.attempts).map(attempt => attempt.date),
    ...problems.flatMap(problem => [problem.solved, ...problem.revision.history.map(entry => entry.date)]),
    ...cards.flatMap(card => card.revision.history.map(entry => entry.date))]);
  const best = perDay.indexOf(Math.max(...perDay));
  return {
    start, end, days, over: end < today, future: start > today,
    planned: tasks.length, done, missed: missed.length, waiting: tasks.filter(waiting).length,
    rate: tasks.length ? Math.round(100 * done / tasks.length) : 0,
    // What the week left behind: tasks whose day passed with nothing decided, and tasks marked not completed.
    left: [...overdue, ...missed].filter(task => !managed(task)).sort(byTime), unfinished: [...overdue, ...missed],
    seconds, goal: data.weekly * 3600, perDay, best: perDay[best] > 0 ? best : -1,
    focus: sum(days.map(day => data.log[day]?.focus || 0)), segments: breakdown(data, days).segments,
    activeDays: days.filter(day => active.has(day)).length,
    lessons: data.courses.flatMap(course => course.lessons).filter(lesson => lesson.finished && within(lesson.finished)).length,
    solved: problems.filter(problem => problem.solved && within(problem.solved)).length, attempts: attempts.length,
    reviews: sum(problems.map(problem => problem.revision.history.filter(entry => within(entry.date)).length)),
    cards: sum(cards.map(card => card.revision.history.filter(entry => within(entry.date)).length)),
    sessions: Object.values(records.sessions).filter(session => within(session.date)).sort((a, b) => a.started - b.started),
  };
}
export type Week = ReturnType<typeof weekReview>;

// ---------- What stood out ----------
export type Insight = { kind: 'good' | 'care' | 'note'; text: string };
const parts = ['morning', 'afternoon', 'evening', 'night'] as const;
const partOf = (time: string) => parts[[720, 1020, 1260].filter(limit => toMinutes(time) >= limit).length];
const dayNames = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
// Up to three plain observations: how the plan went, how the time compares with the goal, and the one other thing
// most worth knowing (a pattern in what was not done, an exam coming up, reviews piling up, or the strongest day).
export function insights(data: Data, records: Dsa, week: Week, before: Week, today: string): Insight[] {
  const found: Insight[] = [];
  if (!week.planned) found.push({ kind: 'note', text: 'Nothing was planned this week. Even two or three planned blocks make a week easier to start.' });
  else {
    const change = !before.planned ? '' : week.rate > before.rate ? `, up from ${before.rate}% the week before` :
      week.rate < before.rate ? `, down from ${before.rate}% the week before` : ', the same as the week before';
    found.push({ kind: week.rate >= 70 ? 'good' : week.rate < 40 ? 'care' : 'note',
      text: `You finished ${week.done} of ${plural(week.planned, 'planned task')} (${week.rate}%)${change}.` });
  }
  const weekly = `${data.weekly}h`;
  const gap = week.seconds - before.seconds;
  const against = before.seconds && Math.abs(gap) >= 600 ? ` That is ${duration(Math.abs(gap))} ${gap > 0 ? 'more' : 'less'} than the week before.` : '';
  if (week.seconds >= week.goal) found.push({ kind: 'good', text: `You studied ${duration(week.seconds)} and reached your ${weekly} goal.${against}` });
  else if (week.over) found.push({ kind: week.seconds * 2 < week.goal ? 'care' : 'note',
    text: `You studied ${duration(week.seconds)} of your ${weekly} goal.${against} Reaching it takes about ${duration(Math.ceil(week.goal / 420) * 60)} a day.` });
  else {
    const remaining = week.days.filter(day => day >= today).length;
    found.push({ kind: 'note', text: `${duration(week.seconds)} of your ${weekly} goal so far. ${duration(week.goal - week.seconds)} is left for the ${plural(remaining, 'day')} that remain${remaining === 1 ? 's' : ''}, about ${duration(Math.ceil((week.goal - week.seconds) / remaining / 60) * 60)} a day.` });
  }
  const more: Insight[] = [];
  // Most of what was not done sat in one part of the day.
  const timed = week.unfinished.filter(task => task.time);
  const worst = parts.map(part => ({ part, n: timed.filter(task => partOf(task.time) === part).length })).sort((a, b) => b.n - a.n)[0];
  if (timed.length >= 3 && worst.n * 5 >= timed.length * 3) more.push({ kind: 'care',
    text: `${worst.n} of the ${timed.length} timed tasks you did not finish were planned for the ${worst.part}. Try giving that work another time of day.` });
  const exam = Object.values(records.subjects).filter(subject => !subject.archived && subject.exam >= today && subject.exam <= shift(today, 14))
    .sort((a, b) => a.exam.localeCompare(b.exam))[0];
  if (exam) {
    const progress = subjectProgress(exam);
    const days = daysLeft(exam.exam, today)!;
    more.push({ kind: progress.done < progress.total ? 'care' : 'good', text: `The ${exam.name} exam is ${days === 0 ? 'today' : days === 1 ? 'tomorrow' : `in ${days} days`}: ` +
      (progress.done < progress.total ? `${progress.total - progress.done} of ${progress.total} ${progress.unit} are still to cover.` : 'the whole syllabus is ticked.') });
  }
  const dueReviews = Object.values(records.problems).filter(problem => problem.revision.on && problem.revision.due && problem.revision.due <= today).length;
  const dueCards = Object.values(records.cards).filter(card => card.revision.on && card.revision.due && card.revision.due <= today).length;
  if (dueReviews + dueCards >= 5) more.push({ kind: 'care', text: `${[dueReviews ? plural(dueReviews, 'DSA review') : '', dueCards ? plural(dueCards, 'flashcard') : '']
    .filter(Boolean).join(' and ')} ${dueReviews + dueCards === 1 ? 'is' : 'are'} waiting. A few minutes a day keeps them from piling up.` });
  if (week.best >= 0) more.push({ kind: week.activeDays >= 5 ? 'good' : 'note',
    text: `You were active on ${week.activeDays} of 7 days. ${dayNames[week.best]} was the strongest, with ${duration(week.perDay[week.best])} of study.` });
  const top = week.segments[0];
  if (top && week.seconds && top.seconds * 2 >= week.seconds && week.segments.length > 1) more.push({ kind: 'note',
    text: `${Math.round(100 * top.seconds / sum(week.segments.map(segment => segment.seconds)))}% of your time went to ${top.name}.` });
  return [...found, ...more].slice(0, 3);
}

// Closes what a week left behind. The task stays on its day as not completed (that is what happened), and a fresh copy
// is planned for the same weekday of the coming week. A task carried once is not offered again.
export function carryOver(data: Data, ids: string[], today: string) {
  let carried = 0;
  for (const taskId of ids) {
    const task = data.tasks.find(candidate => candidate.id === taskId);
    if (!task || task.done || task.carried || managed(task)) continue;
    let target = shift(task.date, 7);
    while (target < today) target = shift(target, 7);
    task.missed = true;
    task.carried = true;
    data.tasks.push({ ...task, id: newId(), date: target, missed: false, carried: undefined });
    carried++;
  }
  return carried;
}
