// College subjects: a subject has units, a unit has topics, and a subject can have an exam date.
// Each subject is one record in storage, like the DSA entries. This file holds the shapes and the rules; no React.
import { differenceInCalendarDays, parseISO } from 'date-fns';
import { z } from 'zod';
import { count, date, id as newId, key, shift, waiting, type Data, type Task } from './study';

const text = (max: number) => z.string().max(max).default('');
const title = z.string().trim().min(1).max(300);
const unitSchema = z.object({
  id: key, title, topics: z.array(z.object({ title, done: z.boolean().default(false) })).max(400).default(() => []),
  // A unit without topics is ticked as a whole.
  done: z.boolean().default(false),
  // How well it is known, 1 to 5. 0 is not rated yet.
  confidence: z.number().int().min(0).max(5).default(0),
});
export const subjectSchema = z.object({
  id: key, name: z.string().trim().min(1).max(200), code: text(40), term: text(60),
  color: z.string().regex(/^#[a-f0-9]{6}$/i), exam: z.union([date, z.literal('')]).default(''),
  units: z.array(unitSchema).max(100).default(() => []), archived: z.boolean().default(false), created: count,
});
export type Subject = z.infer<typeof subjectSchema>;
export type Unit = Subject['units'][number];
export type Topic = Unit['topics'][number];

export const blankSubject = (color: string, now: number): Subject =>
  ({ id: newId(), name: '', code: '', term: '', color, exam: '', units: [], archived: false, created: now });

// ---------- Reading a syllabus ----------
// The text is read in one of four ways, the first that fits:
//   lines starting with a dash or bullet are topics, and every other line names a unit (this is how it is written back);
//   a printed syllabus is cut into units at lines like "Unit 2" or "MODULE-IV", and the paragraphs under them into topics;
//   blocks separated by empty lines are units, with the unit's name on the first line;
//   otherwise every line is a unit.
const marker = /^(?:unit|module|chapter|section|part|block)\s*[-–—:.#]?\s*(?:\d{1,3}|[ivxlcdm]{1,8})\b/i;
const bullet = /^[-–—•*·▪◦‣→>]+\s+/;
const clean = (line: string) => line.replace(/[\u200b\u200e\ufeff]/g, '').replace(/\s+/g, ' ').trim();
const tidy = (name: string) => clean(name).replace(/[\s:;,.\-–—]+$/, '').slice(0, 300).trim();
const same = (a: string, b: string) => a.toLowerCase().replace(/\s+/g, ' ').trim() === b.toLowerCase().replace(/\s+/g, ' ').trim();
// A paragraph of a printed syllabus lists its topics one after another. A short line someone typed as one topic stays whole.
function pieces(line: string) {
  const breaks = /[,;]|\.\s+(?=[A-Z(])/g;
  return line.length > 80 && (line.match(breaks) || []).length >= 2 ? line.split(breaks) : [line];
}
const topicsIn = (line: string, split: boolean) => (split ? pieces(line) : [line]).map(tidy).filter(name => /[\p{L}\p{N}]/u.test(name));
// Where a heading ends and its list of topics begins: "Introduction: software crisis, …" or "Introduction - software crisis, …".
const turn = (line: string) => line.search(/:\s|\s[-–—]\s/);

export function parseSyllabus(source: string, previous: Unit[] = []): Unit[] {
  const lines = source.split(/\r?\n/).map(clean);
  const filled = lines.filter(Boolean);
  const bulleted = filled.some(line => bullet.test(line));
  const marked = !bulleted && filled.some(line => marker.test(line));
  const blocks = lines.join('\n').split(/\n{2,}/).filter(block => block.trim()).length;
  const found: { title: string; topics: string[] }[] = [];
  let fresh = true; // at the first line of a block
  let bare = false; // the unit so far is only its number, as in "UNIT II" on a line of its own
  for (const line of lines) {
    if (!line) {
      fresh = true;
      continue;
    }
    const unit = found.at(-1);
    if (bulleted) {
      if (!bullet.test(line)) found.push({ title: tidy(line), topics: [] });
      else (unit ?? found[found.push({ title: 'Topics', topics: [] }) - 1]).topics.push(...topicsIn(line.replace(bullet, ''), false));
    } else if (marked) {
      const head = line.match(marker);
      if (head) {
        const rest = line.slice(head[0].length).replace(/^[\s:.\-–—)]+/, '');
        // A long heading line carries its topics as well: "Unit 1: Introduction: software crisis, life cycle models, …".
        const cut = line.length > 90 ? turn(rest) : -1;
        const start = line.length - rest.length;
        found.push(cut >= 3 ? { title: tidy(line.slice(0, start + cut)), topics: topicsIn(rest.slice(cut + 1), true) } : { title: tidy(line), topics: [] });
        bare = !rest;
      } else if (unit && bare) {
        // The line after a bare "UNIT II" names the unit, alone or ahead of its topics.
        const cut = turn(line);
        if (line.length <= 80 && (line.match(/[,;]/g) || []).length < 2) unit.title = `${unit.title}: ${tidy(line)}`.slice(0, 300);
        else if (cut >= 3 && cut <= 80) {
          unit.title = `${unit.title}: ${tidy(line.slice(0, cut))}`.slice(0, 300);
          unit.topics.push(...topicsIn(line.slice(cut + 1), true));
        } else unit.topics.push(...topicsIn(line, true));
        bare = false;
      } else if (unit) unit.topics.push(...topicsIn(line, true));
      // Anything above the first unit (the course title, its objectives) belongs to no unit.
    } else if (blocks < 2 || fresh || !unit) found.push({ title: tidy(line), topics: [] });
    else unit.topics.push(...topicsIn(line, true));
    fresh = false;
  }
  // Ticks, ratings and ids stay with a unit that keeps its name. A renamed unit is recognised by what it still has
  // in common with the old one: the start of its name, or half of its topics.
  const named = found.filter(unit => unit.title).slice(0, 100);
  const kept = new Map<number, Unit>();
  const taken = new Set<Unit>();
  const alike = (old: Unit, unit: (typeof named)[number]) => {
    const a = old.title.toLowerCase(), b = unit.title.toLowerCase();
    let shared = 0;
    while (shared < a.length && a[shared] === b[shared]) shared++;
    const common = unit.topics.filter(name => old.topics.some(topic => same(topic.title, name))).length;
    return shared >= Math.min(8, a.length, b.length) || (common > 0 && common * 2 >= Math.min(old.topics.length, unit.topics.length));
  };
  for (const match of [(old: Unit, unit: (typeof named)[number]) => same(old.title, unit.title), alike]) named.forEach((unit, i) => {
    const old = kept.has(i) ? undefined : previous.find(candidate => !taken.has(candidate) && match(candidate, unit));
    if (!old) return;
    kept.set(i, old);
    taken.add(old);
  });
  return named.map((unit, i) => {
    const old = kept.get(i);
    const topics = unit.topics.filter((name, at, all) => all.findIndex(other => same(other, name)) === at).slice(0, 400);
    return { id: old?.id ?? newId(), title: unit.title, done: old?.done ?? false, confidence: old?.confidence ?? 0,
      topics: topics.map(name => ({ title: name, done: old?.topics.find(topic => same(topic.title, name))?.done ?? false })) };
  });
}
export const syllabusText = (units: Unit[]) => units.map(unit => [unit.title, ...unit.topics.map(topic => `- ${topic.title}`)].join('\n')).join('\n\n');

// ---------- Progress ----------
export const unitCount = (unit: Unit) => unit.topics.length ? { done: unit.topics.filter(topic => topic.done).length, total: unit.topics.length } :
  { done: unit.done ? 1 : 0, total: 1 };
export const unitDone = (unit: Unit) => unitCount(unit).done === unitCount(unit).total;
export function tickUnit(unit: Unit, done: boolean) {
  unit.done = done;
  unit.topics.forEach(topic => { topic.done = done; });
}
export function subjectProgress(subject: Subject) {
  let done = 0, total = 0;
  for (const unit of subject.units) {
    const tally = unitCount(unit);
    done += tally.done;
    total += tally.total;
  }
  const rated = subject.units.filter(unit => unit.confidence > 0);
  return { done, total, percent: total ? Math.round(100 * done / total) : 0, units: subject.units.filter(unitDone).length,
    next: subject.units.find(unit => !unitDone(unit)), unit: subject.units.some(unit => unit.topics.length) ? 'topics' : 'units',
    confidence: rated.length ? rated.reduce((n, unit) => n + unit.confidence, 0) / rated.length : 0 };
}

// ---------- Exams ----------
export const daysLeft = (exam: string, today: string) => exam ? differenceInCalendarDays(parseISO(exam), parseISO(today)) : null;
export function examLabel(exam: string, today: string) {
  const days = daysLeft(exam, today);
  if (days === null) return '';
  return days < 0 ? 'Exam over' : days === 0 ? 'Exam today' : days === 1 ? 'Exam tomorrow' : `Exam in ${days} days`;
}
// Exams from today up to `within` days ahead, soonest first.
export const upcomingExams = (subjects: Subject[], today: string, within = 30) => subjects
  .filter(subject => !subject.archived && subject.exam >= today && subject.exam <= shift(today, within))
  .sort((a, b) => a.exam.localeCompare(b.exam) || a.name.localeCompare(b.name));
// Subjects by term, the term with the newest subject first. Subjects without a term come last.
export function byTerm(subjects: Subject[]) {
  const groups = new Map<string, Subject[]>();
  for (const subject of [...subjects].sort((a, b) => a.created - b.created)) groups.set(subject.term.trim(), [...(groups.get(subject.term.trim()) ?? []), subject]);
  const newest = (list: Subject[]) => Math.max(...list.map(subject => subject.created));
  return [...groups].map(([term, list]) => ({ term, subjects: list })).sort((a, b) => Number(!a.term) - Number(!b.term) || newest(b.subjects) - newest(a.subjects));
}

// ---------- Planning for the exam ----------
export type SubjectPlan = { from: string; through: string; minutes: number; weekdays: number[]; revision: number; time: string };
// What is left of the syllabus is spread over the study days in order, and the last days are kept for revision.
// Nothing is changed here: the blocks come back to be added once the plan is confirmed.
export function planSubject(subject: Subject, tasks: Task[], plan: SubjectPlan) {
  const days = differenceInCalendarDays(parseISO(plan.through), parseISO(plan.from)) + 1;
  const slots = Number.isInteger(days) && days > 0 && days <= 366 && plan.minutes >= 1 && plan.minutes <= 1440 ?
    Array.from({ length: days }, (_, i) => shift(plan.from, i)).filter(day => plan.weekdays.includes(parseISO(day).getDay())) : [];
  const left = subject.units.flatMap(unit => unit.topics.length ? unit.topics.filter(topic => !topic.done).map(topic => ({ unit, topic: topic.title })) :
    unit.done ? [] : [{ unit, topic: '' }]);
  // With something left to study, at least one day stays a study day.
  const revision = Math.max(0, Math.min(Math.floor(plan.revision) || 0, slots.length - (left.length ? 1 : 0)));
  const study = slots.slice(0, slots.length - revision);
  const used = Math.min(study.length, left.length);
  const block = (rest: Pick<Task, 'title' | 'type' | 'date'> & { unit?: string }): Task => ({ id: newId(), time: plan.time, minutes: plan.minutes,
    done: false, missed: false, lesson: '', start: 0, end: 0, generated: true, subject: subject.id, ...rest });
  const made: Task[] = [];
  for (let i = 0; i < used; i++) {
    // More topics than days: each day takes its share, in order. Fewer: the topics are spaced out over the days.
    const crowded = left.length >= study.length;
    const group = crowded ? left.slice(Math.floor(i * left.length / used), Math.floor((i + 1) * left.length / used)) : [left[i]];
    const [first] = group;
    made.push(block({ type: 'Study', date: study[crowded ? i : Math.floor(i * study.length / left.length)], unit: first.unit.id,
      title: `${first.unit.title}${first.topic ? ` · ${first.topic}` : ''}${group.length > 1 ? ` + ${group.length - 1} more` : ''}`.slice(0, 300) }));
  }
  slots.slice(slots.length - revision).forEach(day => made.push(block({ type: 'Revision', date: day, title: `Revise ${subject.name.trim()}`.slice(0, 300) })));
  return { tasks: made, replacing: planned(tasks, subject.id).map(task => task.id), slots: slots.length, study: used, revision, left: left.length,
    share: used ? Math.ceil(left.length / used) : 0 };
}
// A subject's planned blocks that are still waiting. Blocks that are done or marked not completed are history.
export const planned = (tasks: Task[], subject: string) => tasks.filter(task => task.subject === subject && task.generated && waiting(task));
// Deleting a subject removes its waiting planned blocks. Every other task keeps its place, no longer linked.
export function detachSubject(data: Data, subject: string) {
  const gone = new Set(planned(data.tasks, subject).map(task => task.id));
  data.tasks = data.tasks.filter(task => !gone.has(task.id));
  for (const task of data.tasks) if (task.subject === subject) {
    delete task.subject;
    delete task.unit;
  }
  return gone.size;
}
