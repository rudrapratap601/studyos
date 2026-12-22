// The study session: given how long you have, the steps that make the best use of that time now.
// Reviews that are due come first, then the work that is planned (or the course or subject under way), then one practice
// problem from the weakest area, with a short break in a long session. Nothing is stored or changed here.
import { format, parseISO } from 'date-fns';
import { dueCards, dueProblems, isRevisionTask, type Dsa } from './dsa';
import { practicePool } from './dsa-insights';
import type { StepKind } from './session';
import { chapterAt, locate, prettyTime, resume, toMinutes, waiting, type Data, type Task } from './study';
import { examLabel, subjectProgress } from './subjects';

export type Step = { kind: StepKind; title: string; detail: string; minutes: number; route: string; task?: string };
// Something the main part of a session can be spent on. A task brings its planned length; the others take what time there is.
export type Choice = { key: string; kind: 'task' | 'course' | 'subject' | 'free'; title: string; detail: string; route: string; minutes: number; task?: string };
export type SessionOptions = { minutes: number; focus: string; reviews: boolean; cards: boolean; practice: boolean };

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
const byTime = (a: Task, b: Task) => a.time.localeCompare(b.time);

// In the order they would be picked: today's tasks whose time has come, the ones for any time, the ones for later today,
// tasks left from earlier days, then courses under way, subjects with work left (nearest exam first), and free study.
export function choices(data: Data, records: Dsa, today: string, minute: number): Choice[] {
  const ofTask = (task: Task, note: string): Choice => {
    const { course, lesson } = locate(data, task.lesson);
    const subject = task.subject ? records.subjects[task.subject] : undefined;
    const at = lesson && task.end ? Math.max(task.start, lesson.position < task.end ? lesson.position : 0) : undefined;
    return { key: `task:${task.id}`, kind: 'task', title: task.title, minutes: task.minutes, task: task.id,
      detail: [course?.name ?? subject?.name, note].filter(Boolean).join(' · '),
      route: course && lesson ? `learn/${course.id}/${lesson.id}${at === undefined ? '' : `/${at}`}` : subject ? `subjects/${subject.id}` : '' };
  };
  const open = data.tasks.filter(task => waiting(task) && !isRevisionTask(task));
  const todays = open.filter(task => task.date === today);
  const timed = todays.filter(task => task.time).sort(byTime);
  const courses = data.courses.filter(course => !course.archived && course.lessons.some(lesson => !lesson.done)).sort((a, b) => b.touched - a.touched).slice(0, 3);
  const subjects = Object.values(records.subjects).filter(subject => !subject.archived && subjectProgress(subject).next)
    .sort((a, b) => Number(!(a.exam >= today)) - Number(!(b.exam >= today)) || a.exam.localeCompare(b.exam) || a.created - b.created).slice(0, 3);
  return [
    ...timed.filter(task => toMinutes(task.time) <= minute).map(task => ofTask(task, `Planned for ${prettyTime(task.time)}`)),
    ...todays.filter(task => !task.time).map(task => ofTask(task, 'Planned for today')),
    ...timed.filter(task => toMinutes(task.time) > minute).map(task => ofTask(task, `Planned for ${prettyTime(task.time)}`)),
    ...open.filter(task => task.date < today).sort((a, b) => b.date.localeCompare(a.date) || byTime(a, b)).slice(0, 3)
      .map(task => ofTask(task, `Left from ${format(parseISO(task.date), 'EEE, MMM d')}`)),
    ...courses.map((course): Choice => {
      const lesson = resume(course)!;
      const topic = lesson.chapters[Math.max(0, chapterAt(lesson, lesson.position))];
      return { key: `course:${course.id}`, kind: 'course', title: `Continue ${course.name}`, detail: topic?.title ?? lesson.title, minutes: 0,
        route: `learn/${course.id}/${lesson.id}` };
    }),
    ...subjects.map((subject): Choice => ({ key: `subject:${subject.id}`, kind: 'subject', title: subject.name, minutes: 0, route: `subjects/${subject.id}`,
      detail: [`Next · ${subjectProgress(subject).next!.title}`, subject.exam >= today ? examLabel(subject.exam, today) : ''].filter(Boolean).join(' · ') })),
    { key: 'free', kind: 'free', title: 'Free study', detail: 'Nothing linked: the time is yours', minutes: 0, route: '' },
  ];
}

export function buildSession(data: Data, records: Dsa, today: string, minute: number, options: SessionOptions) {
  const total = Math.min(240, Math.max(10, Math.round(options.minutes) || 25));
  const list = choices(data, records, today, minute);
  const chosen = list.find(choice => choice.key === options.focus) ?? list[0];
  const reviewsDue = dueProblems(records, today).length, cardsDue = dueCards(records, today).length;
  // The warm-up takes at most three tenths of the session.
  const warm = Math.floor(total * 0.3);
  const reviews = options.reviews && reviewsDue ? Math.min(reviewsDue * 3, total >= 50 ? 10 : 5, warm) : 0;
  const few = options.cards && cardsDue ? Math.min(Math.ceil(cardsDue / 2), 5, warm - reviews) : 0;
  const cards = few < 2 ? 0 : few;
  // One problem from the weakest topic, in a session long enough to hold it beside the main work.
  const problem = options.practice && total >= 50 ? records.problems[practicePool(records, { mode: 'weak', difficulty: '', tag: '' }, () => 0)[0]] : undefined;
  const rest = total >= 80 ? 5 : 0;
  const practice = problem && total - reviews - cards - rest - (total >= 90 ? 20 : 15) >= 15 ? (total >= 90 ? 20 : 15) : 0;
  let left = total - reviews - cards - practice - rest;

  // The chosen work first. A task takes its planned length and the next task follows it; whatever is not a task takes all that is left.
  const order = chosen.kind === 'task' ? [chosen, ...list.filter(choice => choice.kind === 'task' && choice !== chosen), ...list.filter(choice => choice.kind !== 'task')] : [chosen];
  const main: Step[] = [];
  for (const choice of order) {
    if (left <= 0) break;
    const wanted = choice.kind === 'task' ? Math.min(choice.minutes, left) : left;
    // A tail of under ten minutes is not worth a step of its own.
    const minutes = left - wanted < 10 ? left : wanted;
    main.push({ kind: choice.kind, title: choice.title, detail: choice.detail, minutes, route: choice.route, ...(choice.task ? { task: choice.task } : {}) });
    left -= minutes;
    if (choice.kind !== 'task') break;
  }
  const pause: Step = { kind: 'break', title: 'Break', detail: 'Stand up and look away from the screen', minutes: rest, route: '' };
  if (rest && !practice) {
    if (main.length > 1) {
      // Between two pieces of work, where the session is nearest its middle.
      const half = main.reduce((n, step) => n + step.minutes, 0) / 2;
      let run = 0, after = 0, gap = Infinity;
      main.slice(0, -1).forEach((step, i) => {
        run += step.minutes;
        if (Math.abs(run - half) < gap) [after, gap] = [i, Math.abs(run - half)];
      });
      main.splice(after + 1, 0, pause);
    } else {
      // One long piece of work is cut in two around the break.
      const [only] = main;
      const first = Math.ceil(only.minutes / 2);
      main.splice(0, 1, { ...only, minutes: first }, pause, { ...only, minutes: only.minutes - first, detail: 'Continued after the break' });
    }
  }
  const steps: Step[] = [
    ...(reviews ? [{ kind: 'reviews' as const, title: `Review ${plural(reviewsDue, 'DSA problem')}`, detail: 'Spaced revision that is due', minutes: reviews, route: 'dsa/revision/session' }] : []),
    ...(cards ? [{ kind: 'cards' as const, title: plural(cardsDue, 'flashcard'), detail: 'Flashcards that are due', minutes: cards, route: 'dsa/cards/review' }] : []),
    ...main,
    ...(practice && rest ? [pause] : []),
    ...(practice && problem ? [{ kind: 'practice' as const, title: problem.title, detail: `Practice · ${problem.topics[0] ?? problem.difficulty}`, minutes: practice,
      route: `dsa/problems/${problem.id}` }] : []),
  ];
  return { steps, choices: list, chosen: chosen.key, minutes: total, due: { reviews: reviewsDue, cards: cardsDue }, practice: !!problem };
}
