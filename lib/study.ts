import { addDays, differenceInCalendarDays, format, isMatch, parseISO, startOfWeek } from 'date-fns';
import { z } from 'zod';

// Muted tones that sit well on Warm Paper and Matte Carbon. The first is the signature accent.
export const colors = ['#b4532a', '#3f624d', '#a16207', '#3f5e8c', '#7a4e7e', '#2f6f6f', '#57534e'];
// The signature accent uses separate tuned values for light and dark; '#5355de' was the old default.
export const isSignature = (accent: string) => ['#b4532a', '#d97746', '#5355de'].includes(accent.toLowerCase());
export const statuses = ['Unattempted', 'Attempted', 'Solved', 'Revisit'] as const;
export const difficulties = ['Easy', 'Medium', 'Hard'] as const;
export const taskTypes = ['Lesson', 'Practice', 'Revision', 'Study'] as const;
export const id = () => crypto.randomUUID();
export const dayKey = (date = new Date()) => format(date, 'yyyy-MM-dd');
export const shift = (day: string, n: number) => dayKey(addDays(parseISO(day), n));
export const monday = (day: string) => dayKey(startOfWeek(parseISO(day), { weekStartsOn: 1 }));
export const stamp = (n: number) => {
  const s = Math.max(0, Math.floor(n));
  const hours = Math.floor(s / 3600);
  return [hours || null, Math.floor(s / 60) % 60, s % 60]
    .filter(v => v !== null).map((v, i) => i === 0 ? String(v) : String(v).padStart(2, '0')).join(':');
};
export const duration = (seconds: number) => {
  const m = Math.max(0, Math.round(seconds / 60));
  return m < 60 ? `${m}m` : `${Math.floor(m / 60)}h${m % 60 ? ` ${m % 60}m` : ''}`;
};
export const toMinutes = (s: string) => {
  const [h, m] = s.split(':').map(Number);
  return h * 60 + m;
};
export const asTime = (mins: number) => `${String(Math.floor(mins / 60)).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`;
export const prettyTime = (s: string) => s && format(parseISO(`2000-01-01T${s}`), 'h:mm a');
export const plain = (markdown: string) => markdown.replace(/```[a-z]*|[#*_`>~|]/gi, '').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/\s+/g, ' ').trim();
export const includes = (q: string, ...fields: (string | undefined)[]) =>
  fields.join(' ').toLowerCase().includes(q.trim().toLowerCase());

export const ref = z.string().regex(/^[a-zA-Z0-9_-]{0,100}$/);
export const key = ref.min(1);
export const date = z.string().refine(day => isMatch(day, 'yyyy-MM-dd'));
export const label = z.string().trim().min(1).max(600);
export const count = z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER);
export const body = z.string().max(250000);
const color = z.string().regex(/^#[a-f0-9]{6}$/i);
export const url = z.url({ protocol: /^https?$/ }).max(4096);
export const videoID = z.string().regex(/^[a-zA-Z0-9_-]{11}$/);
const chapterSchema = z.object({ title: label, start: count, done: z.boolean() });
export const timerDefaults = { focus: 25, short: 5, long: 15, every: 4, auto: false, sound: true, notify: false };
export const timerSchema = z.object({
  focus: z.number().int().min(1).max(240), short: z.number().int().min(1).max(60), long: z.number().int().min(1).max(120),
  every: z.number().int().min(2).max(12), auto: z.boolean(), sound: z.boolean(), notify: z.boolean(),
});
// New fields carry defaults so workspaces saved by earlier versions still load.
const lessonSchema = z.object({
  id: key, video: videoID, title: label, seconds: count, position: count, done: z.boolean(),
  saved: z.boolean(), revise: z.boolean(), finished: z.union([date, z.literal('')]),
  chapters: z.array(chapterSchema).max(500).default(() => []),
});
const courseSchema = z.object({
  id: key, name: label, creator: z.string().max(500), category: ref, color, archived: z.boolean(),
  lessons: z.array(lessonSchema), current: ref, touched: count, playlist: ref,
});
const taskSchema = z.object({
  id: key, title: label, type: z.enum(taskTypes), date,
  time: z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$|^$/),
  minutes: z.number().int().min(1).max(1440), done: z.boolean(), lesson: ref,
  start: count, end: count, generated: z.boolean(),
  // Marked not completed: the block stays on its day as a record and is no longer waiting to be done.
  missed: z.boolean().default(false),
  // A task for a college subject, and the unit of it when there is one. Most tasks have neither, so they are left out, not stored empty.
  subject: ref.optional(), unit: ref.optional(),
  // Set by the weekly review on a task whose fresh copy was planned for the week after.
  carried: z.boolean().optional(),
});
export const questionSchema = z.object({
  question: label, options: z.array(label).length(4), answer: z.number().int().min(0).max(3),
  why: z.string().max(2000),
});
export const schema = z.object({
  format: z.literal(1), sample: z.boolean(), name: label,
  theme: z.enum(['light', 'dark', 'system']), accent: color, autoplay: z.boolean().default(true),
  speed: z.number().min(0.25).max(2).default(1),
  daily: z.number().int().min(1).max(1440), weekly: z.number().int().min(1).max(168),
  // The weekday of the weekly review, 0 for Sunday.
  reviewDay: z.number().int().min(0).max(6).default(0),
  timer: timerSchema.default(() => ({ ...timerDefaults })),
  categories: z.array(z.object({ id: key, name: label, parent: ref, color })),
  courses: z.array(courseSchema), tasks: z.array(taskSchema),
  notes: z.array(z.object({ id: key, title: label, text: body, lesson: ref, at: count, updated: count })),
  problems: z.array(z.object({
    id: key, title: label, url: z.union([url, z.literal('')]), platform: z.string().max(300),
    topics: z.string().max(500), difficulty: z.enum(difficulties), status: z.enum(statuses),
    approach: body, solution: body, time: z.string().max(200), space: z.string().max(200), lesson: ref,
    review: z.union([date, z.literal('')]), solved: z.union([date, z.literal('')]),
  })),
  links: z.array(z.object({
    id: key, title: label, url, tags: z.string().max(500), course: ref, category: ref, favorite: z.boolean(),
  })),
  quizzes: z.array(z.object({
    id: key, title: label, questions: z.array(questionSchema).min(1).max(100),
    results: z.array(z.object({ date, correct: count })),
  })),
  log: z.record(z.string().regex(/^\d{4}-\d\d-\d\d$/), z.object({
    watch: count, focus: count, study: count,
    // Seconds of video watched per course, used for the time breakdown by category.
    courses: z.record(key, count).default(() => ({})),
    // Seconds on the DSA practice stopwatch. Like video, it only adds to `study` outside a focus session.
    practice: count.default(0),
  })),
});
export type Data = z.infer<typeof schema>;
export type Course = Data['courses'][number];
export type Lesson = Course['lessons'][number];
export type Chapter = Lesson['chapters'][number];
export type TimerSettings = Data['timer'];
export type Task = Data['tasks'][number];
export type Problem = Data['problems'][number];
export type Question = z.infer<typeof questionSchema>;
export type Quiz = Data['quizzes'][number];
export type Link = Data['links'][number];
export type Note = Data['notes'][number];
export type Category = Data['categories'][number];
export type Meta = Pick<Lesson, 'video' | 'seconds' | 'title'> & { chapters?: Chapter[] };
export type Config = { url: string; publishable: string; youtube: boolean; ai: boolean; cloud: boolean };

export function blank(name = 'Learner'): Data {
  return { format: 1, sample: false, name, theme: 'light', accent: colors[0], autoplay: true, speed: 1, daily: 90, weekly: 10, reviewDay: 0,
    timer: { ...timerDefaults }, courses: [], categories: [], links: [], problems: [], quizzes: [], tasks: [], notes: [], log: {} };
}
export function newLesson(meta: Meta): Lesson {
  return { video: meta.video, title: meta.title, seconds: meta.seconds, chapters: meta.chapters ?? [],
    id: id(), position: 0, done: false, saved: false, revise: false, finished: '' };
}

// Chapters ("topics") split one long video. A chapter ends where the next begins, or at the video's end.
const toSeconds = (token: string) => token.split(':').map(Number).reduce((n, part) => n * 60 + part, 0);
const tidy = (title: string) => title.replace(/^[\s\-–—|:.)\]•*]+|[\s\-–—|:(\[]+$/g, '').trim().slice(0, 300);
export function parseChapters(text: string, length = 0): Chapter[] {
  const found: { start: number; title: string }[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/[\u200b\u200e]/g, '').trim();
    const lead = line.match(/^[^\p{L}\p{N}]{0,8}?(?:\d{1,3}[.)]\s*)?[[(]?((?:\d{1,2}:)?\d{1,3}:[0-5]\d)\b[\])]?(?:\s*[-–—~]\s*[[(]?(?:\d{1,2}:)?\d{1,3}:[0-5]\d\b[\])]?)?(.*)$/u);
    const tail = !lead && line.match(/^(.*?\p{L}.*?)[\s\-–—|:([]*((?:\d{1,2}:)?\d{1,3}:[0-5]\d)[\])]?$/u);
    if (lead) found.push({ start: toSeconds(lead[1]), title: lead[2] });
    else if (tail) found.push({ start: toSeconds(tail[2]), title: tail[1] });
  }
  const sorted = found.filter(f => !length || f.start < length).sort((a, b) => a.start - b.start)
    .filter((f, i, all) => i === 0 || f.start > all[i - 1].start);
  if (sorted.length < 2) return [];
  if (sorted[0].start > 15) sorted.unshift({ start: 0, title: 'Introduction' });
  else sorted[0].start = 0;
  return sorted.slice(0, 500).map((f, i) => ({ start: f.start, title: tidy(f.title) || `Topic ${i + 1}`, done: false }));
}
export function splitEvenly(length: number, minutes: number): Chapter[] {
  const size = Math.max(60, Math.round(minutes * 60));
  let parts = Math.ceil(length / size);
  if (parts > 1 && length - (parts - 1) * size < 60) parts--;
  return parts < 2 ? [] : Array.from({ length: Math.min(parts, 500) }, (_, i) => ({ start: i * size, title: `Part ${i + 1}`, done: false }));
}
export const chapterEnd = (l: Lesson, i: number) => l.chapters[i + 1]?.start ??
  (l.seconds > l.chapters[i].start ? l.seconds : l.chapters[i].start + 600);
export const chapterAt = (l: Lesson, seconds: number) => l.chapters.findLastIndex(c => c.start <= seconds);
export const keepDone = (next: Chapter[], previous: Chapter[]) =>
  next.map(c => ({ ...c, done: previous.some(p => p.start === c.start && p.done) }));
export const chapterText = (chapters: Chapter[]) => chapters.map(c => `${stamp(c.start)} ${c.title}`).join('\n');

export const progress = (c: Course) => {
  let done = 0, total = 0, remaining = 0;
  for (const l of c.lessons) {
    if (!l.chapters.length) {
      total++;
      if (l.done) done++;
      else remaining += Math.max(0, l.seconds - l.position);
      continue;
    }
    total += l.chapters.length;
    l.chapters.forEach((ch, i) => {
      if (ch.done || l.done) {
        done++;
        return;
      }
      const end = chapterEnd(l, i);
      remaining += Math.max(0, end - (l.position > ch.start && l.position < end ? l.position : ch.start));
    });
  }
  const unit = c.lessons.some(l => l.chapters.length) ? 'topics' : 'lessons';
  return { done, total, percent: total ? Math.round(done * 100 / total) : 0, remaining, unit };
};
export const resume = (c: Course) => c.lessons.find(l => l.id === c.current && !l.done) ??
  c.lessons.find(l => !l.done) ?? c.lessons.at(0);
export const locate = (s: Data, lid: string) => {
  const course = s.courses.find(c => c.lessons.some(l => l.id === lid));
  return { course, lesson: course?.lessons.find(l => l.id === lid) };
};
// A task is waiting to be done, done, or marked not completed. The last two are settled:
// neither is overdue, counted as still to do, or rebuilt by Auto-plan.
export type TaskState = 'todo' | 'done' | 'missed';
export const taskState = (t: Pick<Task, 'done' | 'missed'>): TaskState => t.done ? 'done' : t.missed ? 'missed' : 'todo';
export const waiting = (t: Pick<Task, 'done' | 'missed'>) => taskState(t) === 'todo';
export function setTaskState(t: Pick<Task, 'done' | 'missed'>, state: TaskState) {
  t.done = state === 'done';
  t.missed = state === 'missed';
}
// Watching the lecture behind a block ticks it, also when it was marked not completed earlier the same day.
// A mark from an earlier day stays: it records what happened then.
export function completeTask(t: Task, today = dayKey()) {
  if (t.missed && t.date < today) return;
  setTaskState(t, 'done');
}
export function complete(s: Data, lesson: Lesson, done: boolean) {
  lesson.done = done;
  lesson.finished = done ? dayKey() : '';
  lesson.chapters.forEach(c => { c.done = done; });
  if (done) s.tasks.filter(t => t.lesson === lesson.id && t.type === 'Lesson').forEach(t => completeTask(t));
}
export function completeChapter(s: Data, lesson: Lesson, index: number, done: boolean) {
  const chapter = lesson.chapters[index];
  if (!chapter) return;
  chapter.done = done;
  if (!done && lesson.done) {
    lesson.done = false;
    lesson.finished = '';
  }
  if (done && lesson.chapters.every(c => c.done)) return complete(s, lesson, true);
  if (done) s.tasks.forEach(t => {
    const covered = lesson.chapters.every((c, i) => c.done || chapterEnd(lesson, i) <= t.start || c.start >= t.end);
    if (t.lesson === lesson.id && t.type === 'Lesson' && t.end > 0 && covered) completeTask(t);
  });
}
export function detach(s: Data, lessonIds: Set<string>) {
  for (const item of [...s.tasks, ...s.problems, ...s.notes]) {
    if (lessonIds.has(item.lesson)) item.lesson = '';
  }
}
// A course's study plan: its auto-planned blocks that are still to do. Blocks that are done or marked not completed stay as history.
function inPlan(t: Task, course: Course, lessons: Set<string>) {
  if (!t.generated || !waiting(t) || t.subject) return false;
  if (t.lesson) return lessons.has(t.lesson);
  return t.type === 'Revision' && t.title.startsWith('Revise ') && t.title.slice(7).split(', ').includes(course.name);
}
export function plans(s: Data) {
  return s.courses.flatMap(course => {
    const lessons = new Set(course.lessons.map(l => l.id));
    const blocks = s.tasks.filter(t => inPlan(t, course, lessons));
    if (!blocks.length) return [];
    const dates = blocks.map(t => t.date).sort();
    return [{ course, blocks: blocks.length, minutes: blocks.reduce((n, t) => n + t.minutes, 0), from: dates[0], through: dates[dates.length - 1] }];
  });
}
export function removePlan(s: Data, courseId: string) {
  const course = s.courses.find(c => c.id === courseId);
  if (!course) return 0;
  const lessons = new Set(course.lessons.map(l => l.id));
  const before = s.tasks.length;
  s.tasks = s.tasks.filter(t => !inPlan(t, course, lessons));
  return before - s.tasks.length;
}
// Deleting a course also removes its unfinished plan. Notes, problems and completed blocks are kept, unlinked.
export function removeCourse(s: Data, courseId: string) {
  const course = s.courses.find(c => c.id === courseId);
  if (!course) return;
  removePlan(s, courseId);
  detach(s, new Set(course.lessons.map(l => l.id)));
  s.links.forEach(l => { if (l.course === courseId) l.course = ''; });
  s.courses = s.courses.filter(c => c.id !== courseId);
}
// Puts the given courses (e.g. one category) in a new order; other courses keep their places.
export function arrange(s: Data, ids: string[]) {
  const slots = s.courses.flatMap((c, i) => ids.includes(c.id) ? [i] : []);
  const picked = ids.flatMap(key => s.courses.filter(c => c.id === key));
  if (picked.length !== slots.length) return;
  slots.forEach((slot, i) => { s.courses[slot] = picked[i]; });
}
export function move<T>(items: T[], from: number, to: number) {
  if (from < 0 || to < 0 || from >= items.length || to >= items.length || from === to) return;
  const [item] = items.splice(from, 1);
  items.splice(to, 0, item);
}
export const pathFor = (categories: Category[], key: string) => {
  const labels: string[] = [];
  const visited = new Set<string>();
  while (key && !visited.has(key)) {
    visited.add(key);
    const category = categories.find(c => c.id === key);
    if (!category) break;
    labels.unshift(category.name);
    key = category.parent;
  }
  return labels.join(' / ');
};
export function descendants(categories: Category[], parent: string) {
  const result = new Set([parent]);
  for (const key of result) categories.filter(c => c.parent === key).forEach(c => result.add(c.id));
  return result;
}
export function track(s: Data, seconds: number, kind: 'watch' | 'focus' | 'practice', duringFocus = false, course = '') {
  const x = s.log[dayKey()] ??= { watch: 0, focus: 0, study: 0, courses: {}, practice: 0 };
  x[kind] += seconds;
  if (!duringFocus) x.study += seconds;
  if (kind === 'watch' && course) x.courses[course] = (x.courses[course] || 0) + seconds;
}
export const studied = (s: Data, day: string) => s.log[day]?.study || 0;
// A day counts as active after a minute of study or any completed task, lecture or problem.
// `extra` carries days from outside the workspace document, such as DSA attempts and reviews.
export function activeDays(s: Data, extra: Iterable<string> = []) {
  return new Set([
    ...Object.keys(s.log).filter(d => studied(s, d) >= 60),
    ...s.tasks.filter(t => t.done).map(t => t.date),
    ...s.courses.flatMap(c => c.lessons.map(l => l.finished)),
    ...s.problems.map(p => p.solved),
    ...extra,
  ].filter(Boolean));
}
export const streak = (s: Data, today: string, extra: Iterable<string> = []) => {
  const dates = activeDays(s, extra);
  let d = dates.has(today) ? today : shift(today, -1);
  let n = 0;
  while (dates.has(d)) {
    n++;
    d = shift(d, -1);
  }
  return n;
};
export function longestStreak(dates: Set<string>) {
  let best = 0;
  for (const d of dates) {
    if (dates.has(shift(d, -1))) continue;
    let length = 1;
    while (dates.has(shift(d, length))) length++;
    best = Math.max(best, length);
  }
  return best;
}
export function rootCategory(categories: Category[], key: string) {
  const visited = new Set<string>();
  let current = categories.find(c => c.id === key);
  while (current?.parent && !visited.has(current.id)) {
    visited.add(current.id);
    const parent = categories.find(c => c.id === current!.parent);
    if (!parent) break;
    current = parent;
  }
  return current;
}
export type Segment = { key: string; name: string; color: string; seconds: number };
// Splits learning time into top-level course categories, other videos, and focus time spent away from videos.
export function breakdown(s: Data, days: string[]) {
  const groups = new Map<string, Segment>();
  let watched = 0, attributed = 0, study = 0, practice = 0;
  const add = (key: string, name: string, color: string, seconds: number) => {
    const group = groups.get(key) ?? { key, name, color, seconds: 0 };
    group.seconds += seconds;
    groups.set(key, group);
  };
  for (const day of days) {
    const entry = s.log[day];
    if (!entry) continue;
    study += entry.study;
    watched += entry.watch;
    practice += entry.practice || 0;
    for (const [courseId, seconds] of Object.entries(entry.courses || {})) {
      const course = s.courses.find(c => c.id === courseId);
      const root = rootCategory(s.categories, course?.category || '');
      attributed += seconds;
      if (root) add(root.id, root.name, root.color, seconds);
      else add('other-courses', 'Other courses', '#78716c', seconds);
    }
  }
  if (watched > attributed) add('videos', 'Other videos', '#a8a29e', watched - attributed);
  // Time away from videos is DSA practice first; what remains is plain focus time.
  const practised = Math.min(practice, Math.max(0, study - watched));
  if (practised) add('practice', 'DSA practice', '#5a55a6', practised);
  if (study - watched > practised) add('focus', 'Focus sessions', 'var(--ink)', study - watched - practised);
  const segments = [...groups.values()].filter(g => g.seconds >= 30).sort((a, b) => b.seconds - a.seconds);
  return { segments, total: segments.reduce((n, g) => n + g.seconds, 0) };
}
export function parseYouTube(input: string) {
  const raw = input.trim();
  const empty = { video: '', playlist: '' };
  try {
    const link = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
    const host = link.hostname.toLowerCase().replace(/^(www\.|m\.|music\.)/, '');
    const [path, part] = link.pathname.split('/').filter(Boolean);
    if (!['youtube.com', 'youtube-nocookie.com', 'youtu.be'].includes(host)) return empty;
    const video = host === 'youtu.be' ? path : ['live', 'shorts', 'embed'].includes(path) ? part : link.searchParams.get('v');
    const playlist = link.searchParams.get('list') || '';
    return { video: video && videoID.safeParse(video).success ? video : '',
      playlist: /^[a-zA-Z0-9_-]{10,100}$/.test(playlist) ? playlist : '' };
  } catch {
    return empty;
  }
}

export type Plan = {
  courses: string[]; from: string; through: string; minutes: number; weekdays: number[];
  start: string; speed: number; revision: number; spread?: boolean;
};
export const planSuggestion = z.object({
  minutes: z.number().int().min(10).max(720), weekdays: z.array(z.number().int().min(0).max(6)).min(1).max(7),
  revision: z.number().int().min(0).max(365), days: z.number().int().min(1).max(365),
  reason: z.string().max(800),
});

// Pack unfinished segments around existing work. Inputs and previous tasks stay intact until confirmed.
// With `spread`, the smallest daily lecture cap that still finishes by the deadline is chosen.
export function schedule(data: Data, plan: Plan) {
  const days = differenceInCalendarDays(parseISO(plan.through), parseISO(plan.from)) + 1;
  const active = plan.courses.flatMap(cid => data.courses.find(c => c.id === cid)?.lessons ?? []);
  const pending = active.filter(l => !l.done);
  const pendingIds = new Set(pending.map(l => l.id));
  const names = plan.courses.map(cid => data.courses.find(c => c.id === cid)?.name).filter(Boolean);
  const reviewTitle = `Revise ${names.join(', ')}`.slice(0, 300);
  // Pending auto-planned blocks for these lectures, including overdue ones, are rebuilt. Manual tasks are kept,
  // and so are blocks marked not completed: their lectures are simply planned again.
  const replacing = data.tasks.filter(t => t.generated && waiting(t) && !t.subject && (pendingIds.has(t.lesson) ||
    (!t.lesson && t.title === reviewTitle && t.date >= plan.from))).map(t => t.id);
  const keep = data.tasks.filter(t => !replacing.includes(t.id));
  // Work units: unfinished topics of split videos, otherwise whole lectures, resumed where you left off.
  const initial = pending.flatMap(l => {
    const finished = Math.max(0, ...keep.filter(t => t.done && t.lesson === l.id).map(t => t.end));
    const played = Math.max(l.position, finished);
    if (!l.chapters.length) {
      const end = l.seconds || 1800;
      return [{ lesson: l, title: l.title, start: played < end ? played : 0, end, split: false }];
    }
    return l.chapters.flatMap((c, i) => {
      const end = chapterEnd(l, i);
      if (c.done || end <= finished) return [];
      return [{ lesson: l, title: c.title, start: played > c.start && played < end ? played : c.start, end, split: false }];
    });
  });
  const unknown = pending.filter(l => !l.seconds).length;
  const slots = Number.isInteger(days) && days > 0 && days <= 366 && plan.speed > 0 && plan.minutes > 0 && plan.start ?
    Array.from({ length: days }, (_, i) => shift(plan.from, i)).filter(d => plan.weekdays.includes(parseISO(d).getDay())) : [];
  const total = initial.reduce((s, q) => s + (q.end - q.start) / plan.speed, 0);
  const lectureDays = Math.max(1, slots.length - plan.revision);
  const daily = Math.max(1, Math.ceil(total / 60 / lectureDays));
  const budget = Math.floor(plan.minutes);

  function pack(cap: number) {
    const queue = initial.map(q => ({ ...q }));
    const tasks: Task[] = [];
    const merged = new Map<string, { title: string; count: number }>();
    for (const [i, date] of slots.entries()) {
      // A block marked not completed took no time, so it holds no room in the day's budget or on its clock.
      const existing = keep.filter(t => t.date === date && !t.missed);
      const review = i >= slots.length - plan.revision;
      const used = existing.reduce((n, t) => n + t.minutes, 0);
      let left = Math.min(budget - used, review ? budget : cap);
      let minute = toMinutes(plan.start);
      const reserved = existing.filter(t => t.time).map(t => ({ from: toMinutes(t.time), to: toMinutes(t.time) + t.minutes }))
        .sort((a, b) => a.from - b.from);
      while (left > 0 && minute < 1440 && (review || queue.length)) {
        const busy = reserved.find(r => r.to > minute);
        if (busy && busy.from <= minute) {
          minute = busy.to;
          continue;
        }
        const free = Math.min(left, (busy?.from ?? 1440) - minute);
        const part = queue[0];
        const minutes = review ? free : Math.min(free, Math.ceil((part.end - part.start) / (60 * plan.speed)));
        const end = review ? 0 : Math.min(part.end, part.start + Math.floor(minutes * 60 * plan.speed));
        const last = tasks.at(-1);
        const title = review ? reviewTitle : part.split ? `${part.title} (continued)` : part.title;
        // Consecutive topics of one video on the same day become a single block.
        if (!review && last && last.date === date && last.lesson === part.lesson.id && last.end === part.start &&
          toMinutes(last.time) + last.minutes === minute) {
          const group = merged.get(last.id) ?? { title: last.title, count: 1 };
          group.count++;
          merged.set(last.id, group);
          last.title = `${group.title} + ${group.count - 1} more topic${group.count > 2 ? 's' : ''}`.slice(0, 600);
          last.minutes += minutes;
          last.end = end;
        } else {
          tasks.push({ id: id(), date, time: asTime(minute), minutes, done: false, missed: false, generated: true, title,
            type: review ? 'Revision' : 'Lesson', lesson: review ? '' : part.lesson.id,
            start: review ? 0 : part.start, end });
        }
        minute += minutes;
        left -= minutes;
        if (review) break;
        if (end >= part.end) queue.shift();
        else {
          part.start = end;
          part.split = true;
        }
      }
    }
    return { tasks, missing: queue.reduce((s, q) => s + (q.end - q.start) / plan.speed, 0) };
  }

  let cap = budget;
  let packed = pack(cap);
  if (plan.spread && !packed.missing && slots.length) {
    let low = Math.min(daily, budget);
    while (low < cap) {
      const middle = Math.floor((low + cap) / 2);
      if (pack(middle).missing) low = middle + 1;
      else cap = middle;
    }
    packed = pack(cap);
  }
  const finish = packed.tasks.filter(t => t.type === 'Lesson').at(-1)?.date || '';
  return { ...packed, replacing, daily, cap, finish, total, unknown, slots: slots.length };
}
