'use client';

import { memo, useEffect, useId, useMemo, useRef, useState, type CSSProperties, type MouseEvent } from 'react';
import { format, parseISO } from 'date-fns';
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import {
  ArrowRight, ArrowUpRight, BookOpenCheck, CalendarDays, Check, ChevronDown, ChevronLeft, ChevronRight, Circle, CirclePlay, Clock3,
  CodeXml, Flame, ListVideo, Play, Plus, RotateCcw, Target, X, type LucideIcon,
} from 'lucide-react';
import {
  activeDays, breakdown, chapterAt, duration, locate, longestStreak, monday, prettyTime, progress, resume, shift, stamp,
  streak, studied, taskState, toMinutes, waiting, type Course, type Task, type TaskState,
} from '@/lib/study';
import { useStudy } from './workspace';
import { Empty, Header, IconButton, Meter, NewCourse, Popover, tone } from './ui';
import { TaskCheck, kinds, useTaskState } from './planner';
import { PlayPause, phaseNames, useTimer } from './timer';
import { isRevisionTask } from '@/lib/dsa';
import { examLabel, upcomingExams } from '@/lib/subjects';
import { useDsa, useDsaSummary } from './dsa/store';
import { AnalyticsTabs, WeekStrip } from './review';
import { StartSession } from './autopilot';

// A twisted toroidal surface drawn as overlapping slices, independent of screen resolution.
export const Orbit = memo(function Orbit({ variant = 0 }: { variant?: number }) {
  const uid = useId().replaceAll(':', '');
  const rings = Array.from({ length: 108 }, (_, i) => {
    const a = i * Math.PI * 2 / 108;
    const phase = 2 * a + 0.5 + variant * .7;
    const x = 202 + Math.cos(a) * (106 + 14 * Math.sin(phase));
    const y = 150 + Math.sin(a) * 84 + 16 * Math.cos(phase);
    const rx = 60 + 13 * Math.sin(phase);
    const ry = 24 + 16 * Math.cos(a + variant);
    const rot = (a + .9 * Math.sin(phase)) * 180 / Math.PI;
    return <ellipse key={i} cx={x} cy={y} rx={rx} ry={ry} transform={`rotate(${rot},${x},${y})`}
      opacity={.58 + .26 * Math.sin(phase)} />;
  });
  return <svg className="orbit" viewBox="0 0 400 300" fill="none" aria-hidden="true">
    <defs><linearGradient id={uid} gradientUnits="userSpaceOnUse" x1="60" y1="55" x2="359" y2="229">
      <stop stopColor="#ffe3cc" /><stop offset=".24" stopColor="#f2a877" />
      <stop offset=".5" stopColor="#faf8f5" /><stop offset=".76" stopColor="#e08a5a" /><stop offset="1" stopColor="#b4532a" />
    </linearGradient></defs>
    <g transform="rotate(-32 200 150)" stroke={`url(#${uid})`} strokeWidth="1.15">{rings}</g>
    {Array.from({ length: 29 }, (_, i) => <circle key={i} cx={20 + i * 171 % 369} cy={i * 89 % 295} r={i % 3 === 0 ? 1.5 : .8} fill="#faf8f5" opacity={.55} />)}
  </svg>;
});
export function Cover({ course }: { course: Course }) {
  const i = /react|web|javascript/i.test(course.name) ? 2 : /algorithm|data structure|dsa/i.test(course.name) ? 1 : /design|engineering/i.test(course.name) ? 3 : 0;
  return <div className="cover" style={tone(course.color)}>{!i ? <Orbit /> : <svg viewBox="0 0 100 72" fill="none" stroke="currentColor" strokeWidth="1.1" aria-hidden>
    {i === 1 && <g>{Array.from({ length: 8 }, (_, n) => <path key={n} transform={`translate(0 ${n * 4})`} d="M18 22 50 6 82 22 50 38Z" />)}</g>}
    {i === 2 && <g>{[0, 60, 120].map(r => <ellipse key={r} transform={`rotate(${r},50,36)`} cx="50" cy="36" rx="34" ry="13" strokeWidth="2" />)}<circle cx="50" cy="36" r="5" fill="currentColor" /></g>}
    {i === 3 && <g>{Array.from({ length: 12 }, (_, n) => <ellipse key={n} transform={`rotate(${n * 12},50,36)`} cx="50" cy="36" rx="29" ry="12" />)}</g>}
  </svg>}</div>;
}
function Continue({ courses }: { courses: Course[] }) {
  const { go } = useStudy();
  const [index, setIndex] = useState(0);
  const i = index % courses.length;
  const c = courses[i];
  const lesson = c && resume(c);
  const p = c && progress(c);
  const topic = lesson?.chapters.length ? Math.max(0, chapterAt(lesson, lesson.position)) : -1;
  return <section className="hero" style={tone(c?.color || 'var(--accent)')}>
    <div className="dot-grid" /><Orbit variant={i || 0} />
    {courses.length > 1 && <div className="hero-switch row">
      <IconButton label="Previous course" icon={ChevronLeft} onClick={() => setIndex((i + courses.length - 1) % courses.length)} />
      <IconButton label="Next course" icon={ChevronRight} onClick={() => setIndex((i + 1) % courses.length)} />
    </div>}
    <div className="hero-text">
      <div className="hero-label"><CirclePlay />{lesson ? 'Continue learning' : 'Your learning space'}</div>
      <h2 className="cut">{c?.name || 'Start your first course'}</h2>
      {lesson ? <>
        <p className="cut">{topic >= 0 ? <>Topic {topic + 1} of {lesson.chapters.length} <span>·</span> {lesson.chapters[topic].title}</> :
          <>Lesson {c.lessons.indexOf(lesson) + 1} <span>·</span> {lesson.title}</>}</p>
        <div className="hero-progress row"><Meter value={p.percent} /><b>{p.percent}%</b></div>
        <button className="btn resume" onClick={() => go(`learn/${c.id}/${lesson.id}`)}>
          <Play />{lesson.position || p.done ? 'Resume lesson' : 'Start learning'}</button>
      </> : <><p>Add a YouTube playlist or build your own collection.</p><NewCourse /></>}
    </div>
  </section>;
}

function useClock(every = 30000) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), every);
    return () => window.clearInterval(timer);
  }, [every]);
  return now;
}
const byTime = (a: Task, b: Task) => (a.time || 'Z').localeCompare(b.time || 'Z');
function useOpenTask() {
  const { data, go, show } = useStudy();
  const { dsa } = useDsa();
  return (t: Task) => {
    if (isRevisionTask(t)) return go('dsa/revision');
    if (t.subject && dsa.subjects[t.subject]) return go(`subjects/${t.subject}`);
    const { course, lesson } = locate(data, t.lesson);
    if (!course || !lesson) return show({ kind: 'task', id: t.id });
    const at = t.end ? Math.max(t.start, lesson.position < t.end ? lesson.position : 0) : undefined;
    go(`learn/${course.id}/${lesson.id}${at !== undefined ? `/${at}` : ''}`);
  };
}

// Today's tasks as a compact table with live status.
function status(t: Task, minute: number, next?: string) {
  if (t.done) return { label: 'Done', kind: 'done' };
  if (t.missed) return { label: 'Not done', kind: 'missed' };
  if (!t.time) return { label: 'Anytime', kind: 'idle' };
  const start = toMinutes(t.time);
  if (minute >= start && minute < start + t.minutes) return { label: 'Now', kind: 'now' };
  if (minute >= start + t.minutes) return { label: 'Overdue', kind: 'late' };
  return t.id === next ? { label: 'Up next', kind: 'next' } : { label: 'Later', kind: 'idle' };
}
// The status is also where it is changed: it opens a short menu of the three states a task can be in.
const states: [TaskState, string, LucideIcon][] = [['todo', 'To do', Circle], ['done', 'Done', Check], ['missed', 'Not done', X]];
function StatusMenu({ task: t, state }: { task: Task; state: ReturnType<typeof status> }) {
  const set = useTaskState(t);
  const current = taskState(t);
  return <Popover look={`status ${state.kind}`} align="right" className="state-pop" label={`Status of ${t.title}: ${state.label}`}
    button={<><span><i />{state.label}<ChevronDown /></span>{t.time && <small>{prettyTime(t.time)}</small>}</>}>
    {close => <div className="state-menu" role="group" aria-label={`Status of ${t.title}`}>
      {states.map(([key, name, Icon]) => <button key={key} type="button" aria-pressed={key === current} data-state={key}
        onClick={() => {
          set(key);
          close();
        }}><Icon />{name}</button>)}
    </div>}
  </Popover>;
}
function TodayCard() {
  const { data, today, go, show } = useStudy();
  const dsa = useDsaSummary();
  const { subjects } = useDsa().dsa;
  // Exams in the next 30 days, the two nearest.
  const exams = upcomingExams(Object.values(subjects), today).slice(0, 2);
  const open = useOpenTask();
  const now = useClock();
  const minute = now.getHours() * 60 + now.getMinutes();
  const tasks = data.tasks.filter(t => t.date === today).sort(byTime);
  const next = tasks.find(t => waiting(t) && t.time && toMinutes(t.time) > minute)?.id;
  const done = tasks.filter(t => t.done).length;
  const missed = tasks.filter(t => taskState(t) === 'missed').length;
  // DSA problems whose review date has arrived, flashcards that are due, then lectures flagged for revision.
  const reviews = [
    ...dsa.due.map(p => ({
      key: p.id, title: p.title, meta: `DSA review · ${p.difficulty}`, color: 'var(--gold)', open: () => go(`dsa/revision/session/${p.id}`) })),
    ...(dsa.cards ? [{ key: 'dsa-cards', title: `${dsa.cards} flashcard${dsa.cards === 1 ? '' : 's'}`, meta: 'DSA flashcards · a few minutes', color: 'var(--gold)',
      open: () => go('dsa/cards/review') }] : []),
    ...data.courses.flatMap(c => c.lessons.filter(l => l.revise).map(l => ({
      key: l.id, title: l.title, meta: `Revise · ${c.name}`, color: 'var(--accent)', open: () => go(`learn/${c.id}/${l.id}`) }))),
  ].slice(0, 3);
  return <section className="card pad today-card">
    <div className="row spread"><div><h2>Today</h2><small className="muted">{done} of {tasks.length} done{missed > 0 && ` · ${missed} not done`} · {duration(tasks.reduce((n, t) => n + t.minutes, 0) * 60)} planned</small></div>
      <IconButton label="Open planner" icon={ArrowUpRight} className="mini-square" onClick={() => go(`planner/${today}`)} /></div>
    <Meter value={tasks.length ? 100 * done / tasks.length : 0} />
    {!!tasks.length && <div className="today-head"><span>Task</span><span>Type</span><span>Status</span></div>}
    <div className="today-rows">{tasks.map(t => {
      const state = status(t, minute, next);
      const course = locate(data, t.lesson).course;
      return <div key={t.id} className={`today-row ${t.done ? 'finished' : t.missed ? 'missed' : ''}`} style={tone(kinds[t.type].color)}>
        <TaskCheck task={t} />
        <button className="today-title" title={t.title} onClick={() => open(t)}><b className="cut block">{t.title}</b>
          <small className="cut block">{course?.name || (t.subject && subjects[t.subject]?.name) || 'Personal task'} · {duration(t.minutes * 60)}</small></button>
        <span className="type-chip">{t.type}</span>
        <StatusMenu task={t} state={state} />
      </div>;
    })}
      {!tasks.length && <Empty icon={CalendarDays} title="A free day" text="Plan a study block, or enjoy the break." />}</div>
    {!!exams.length && <div className="reviews"><small className="eyebrow">Exams</small>
      {exams.map(s => <button key={s.id} className="review-row exam-row" onClick={() => go(`subjects/${s.id}`)}><span className="review-dot" style={tone(s.color)} />
        <span className="grow min-w-0"><b className="cut block">{s.name}</b><small className="muted">{examLabel(s.exam, today)} · {format(parseISO(s.exam), 'EEE, MMM d')}</small></span>
        <ChevronRight /></button>)}</div>}
    {!!reviews.length && <div className="reviews"><small className="eyebrow">Due for review</small>
      {reviews.map(r => <button key={r.key} className="review-row" onClick={r.open}><span className="review-dot" style={tone(r.color)} />
        <span className="grow min-w-0"><b className="cut block">{r.title}</b><small className="muted">{r.meta}</small></span><ChevronRight /></button>)}</div>}
    <button className="btn dashed" onClick={() => show({ kind: 'task', date: today })}><Plus />Add task</button>
  </section>;
}

// Where the week's learning time went, as a segmented bar.
export function TimeAnalytics() {
  const { data, today } = useStudy();
  const dsa = useDsaSummary();
  const days = Array.from({ length: 7 }, (_, i) => shift(today, i - 6));
  const { segments, total } = breakdown(data, days);
  const lessons = data.courses.flatMap(c => c.lessons).filter(l => l.finished && l.finished >= days[0]).length;
  const solved = dsa.solved.filter(day => day >= days[0]).length;
  const week = Array.from({ length: 7 }, (_, i) => shift(monday(today), i)).reduce((n, d) => n + studied(data, d), 0);
  return <section className="card pad analytics-card">
    <div className="analytics-top">
      <div><small className="eyebrow">Learning time · last 7 days</small><strong className="big-number">{duration(total)}</strong></div>
      <div className="stat-chips row wrap"><span><BookOpenCheck />{lessons} lessons done</span><span><CodeXml />{solved} solved</span>
        <span><Flame />{streak(data, today, dsa.days)} day streak</span></div>
      <div className="goal-inline"><div className="row spread"><small>Weekly goal</small><b>{duration(week)} / {data.weekly}h</b></div>
        <Meter value={100 * week / (data.weekly * 3600)} /></div>
    </div>
    {total > 0 ? <>
      <div className="segments">{segments.map((s, i) => {
        const share = Math.round(100 * s.seconds / total);
        return <div key={s.key} className="segment" data-key={s.key} title={`${s.name}: ${duration(s.seconds)}`}
          style={{ flexGrow: s.seconds, animationDelay: `${i * 70}ms`, ...tone(s.color) }}>
          <small className="cut">{s.name}</small><span className="bar">{share >= 9 && `${share}%`}</span></div>;
      })}</div>
      <div className="segment-legend">{segments.map(s => <span key={s.key} style={tone(s.color)}><i />{s.name}<b>{duration(s.seconds)}</b></span>)}</div>
    </> : <p className="muted">Watch a lecture or run a focus session to see where your time goes.</p>}
  </section>;
}

// Today's timed tasks as a compact Gantt chart: one row per block across the whole day.
function Timeline() {
  const { data, today, go, show } = useStudy();
  const open = useOpenTask();
  const now = useClock();
  const minute = now.getHours() * 60 + now.getMinutes();
  const timed = data.tasks.filter(t => t.date === today && t.time).sort(byTime);
  const loose = data.tasks.filter(t => t.date === today && !t.time);
  const first = Math.floor(Math.min(8 * 60, ...timed.map(t => toMinutes(t.time))) / 60);
  const last = Math.min(24, Math.max(first + 8, ...timed.map(t => Math.ceil((toMinutes(t.time) + t.minutes) / 60))));
  const span = (last - first) * 60;
  const step = last - first > 10 ? 3 : 2;
  const ticks = Array.from({ length: Math.floor((last - first) / step) + 1 }, (_, i) => first + i * step);
  const at = (m: number) => 100 * (m - first * 60) / span;
  const shown = timed.slice(0, 6);
  return <section className="card pad timeline-card">
    <div className="row spread"><div><h2>Schedule</h2><small className="muted">Today’s study blocks on the clock</small></div>
      <div className="row"><span className="key-tag">{timed.length} block{timed.length === 1 ? '' : 's'}</span>
        <IconButton label="Open planner" icon={ArrowUpRight} className="mini-square" onClick={() => go(`planner/${today}`)} /></div></div>
    {timed.length ? <div className="gantt">
      <div className="gantt-axis">{ticks.map(h => <span key={h} style={{ left: `${at(h * 60)}%` }}>{String(h).padStart(2, '0')}:00</span>)}</div>
      <div className="gantt-rows">
        <div className="gantt-layer" aria-hidden>{ticks.map(h => <i key={h} style={{ left: `${at(h * 60)}%` }} />)}
          {minute >= first * 60 && minute <= last * 60 && <div className="now-line" style={{ left: `${at(minute)}%` }} />}</div>
        {shown.map(t => {
          const left = at(toMinutes(t.time));
          const width = Math.max(100 * t.minutes / span, 3);
          const inside = width >= 26;
          const flip = !inside && left + width > 62;
          const mark = t.done ? 'done' : t.missed ? 'missed' : '';
          const label = <><b className="cut">{t.title}</b><small className="cut">{prettyTime(t.time)} · {duration(t.minutes * 60)}</small></>;
          return <div key={t.id} className="gantt-row">
            <button className={`slot ${t.type.toLowerCase()} ${mark}`} title={t.title} aria-label={t.title}
              style={{ left: `${left}%`, width: `${width}%` }} onClick={() => open(t)}>{inside && label}</button>
            {!inside && <button className={`slot-label ${flip ? 'flip' : ''} ${mark}`} onClick={() => open(t)}
              style={flip ? { right: `${100 - left}%` } : { left: `${left + width}%` }}>{label}</button>}
          </div>;
        })}
      </div>
      {timed.length > shown.length && <button className="text-link" onClick={() => go(`planner/${today}`)}>+{timed.length - shown.length} more in the planner</button>}
    </div> : <Empty icon={Clock3} title="No timed blocks today" text="Give a task a start time to see it on the clock."><button className="btn" onClick={() => show({ kind: 'task', date: today })}><Plus />Plan a block</button></Empty>}
    {loose.length > 0 && <div className="row wrap loose"><small className="muted">Anytime</small>{loose.map(t => <button key={t.id} className="pill" onClick={() => open(t)}>{t.title}</button>)}</div>}
  </section>;
}

// The two most recent courses on a signature-coloured card.
function InProgress({ courses }: { courses: Course[] }) {
  const { go, show } = useStudy();
  const left = courses.reduce((n, c) => n + progress(c).remaining, 0);
  return <section className="progress-card">
    <div className="row spread"><div><h2>In progress</h2><small>Pick up where you left off</small></div>
      <IconButton label="All courses" icon={ArrowUpRight} className="glass-btn" onClick={() => go('courses')} /></div>
    {courses.slice(0, 3).map(c => {
      const p = progress(c);
      const lesson = resume(c);
      const topic = lesson?.chapters.length ? Math.max(0, chapterAt(lesson, lesson.position)) : -1;
      return <button key={c.id} className="glass-item" onClick={() => go(`learn/${c.id}`)}>
        <b className="cut block">{c.name}</b>
        <small className="cut block">Next · {topic >= 0 ? lesson!.chapters[topic].title : lesson?.title || 'Review'}</small>
        <span className="row"><span className="chip light">{p.done}/{p.total} {p.unit}</span><span className="chip dark">{p.percent}%</span>
          <span className="grow" /><small>{duration(p.remaining)} left</small></span>
      </button>;
    })}
    {!courses.length && <button className="glass-item" onClick={() => show({ kind: 'course' })}><b>Add your first course</b>
      <small>Paste a YouTube playlist or a long video; it will appear here.</small></button>}
    {!!courses.length && <div className="progress-foot row spread"><small>{courses.length} active course{courses.length === 1 ? '' : 's'}</small>
      <b>{duration(left)} to go</b></div>}
  </section>;
}

// The Pomodoro timer as a large dial.
function FocusDial() {
  const { data, today, show } = useStudy();
  const t = useTimer();
  const value = Math.min(1, Math.max(0, 1 - t.remaining / t.total));
  const week = Array.from({ length: 7 }, (_, i) => shift(monday(today), i)).reduce((n, d) => n + (data.log[d]?.focus || 0), 0);
  const radius = 84;
  const length = 2 * Math.PI * radius;
  return <section className="card pad dial-card" data-phase={t.phase}>
    <div className="row spread"><div><h2>Focus timer</h2><small className="muted">Today {duration(data.log[today]?.focus || 0)} · Week {duration(week)}</small></div>
      <button className="pill" onClick={() => show({ kind: 'timer' })}>{phaseNames[t.phase]} · {t.settings[t.phase]}m</button></div>
    <div className="dial">
      <svg viewBox="0 0 220 220" aria-hidden>
        {Array.from({ length: 60 }, (_, i) => {
          const angle = (i / 60) * 2 * Math.PI - Math.PI / 2;
          const inner = i % 5 === 0 ? 96 : 99;
          return <line key={i} className={`tick ${i % 5 === 0 ? 'major' : ''} ${i / 60 < value ? 'lit' : ''}`}
            x1={110 + inner * Math.cos(angle)} y1={110 + inner * Math.sin(angle)} x2={110 + 104 * Math.cos(angle)} y2={110 + 104 * Math.sin(angle)} />;
        })}
        <circle cx="110" cy="110" r={radius} className="track" />
        <circle cx="110" cy="110" r={radius} className="arc" strokeDasharray={length} strokeDashoffset={length * (1 - value)} transform="rotate(-90 110 110)" />
      </svg>
      <div className="dial-center"><b>{stamp(t.remaining)}</b>
        <small>{t.phase === 'focus' ? `Session ${Math.min(t.round % t.settings.every + 1, t.settings.every)} of ${t.settings.every}` : phaseNames[t.phase]}</small></div>
    </div>
    <div className="dial-controls">
      <IconButton label="Reset timer" icon={RotateCcw} onClick={t.reset} />
      <button className="dial-play" aria-label={t.running ? 'Pause timer' : 'Start timer'} onClick={t.running ? t.pause : t.start}><PlayPause running={t.running} /></button>
      <IconButton label="Add five minutes" icon={Plus} onClick={() => t.adjust(5)} />
    </div>
  </section>;
}

// GitHub/LeetCode-style contribution calendar of study activity.
export function ActivityCalendar() {
  const { data, today, go } = useStudy();
  const dsa = useDsaSummary();
  const [weeks, setWeeks] = useState<30 | 52>(52);
  const [tip, setTip] = useState<{ x: number; y: number; text: string } | null>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const active = useMemo(() => activeDays(data, dsa.days), [data, dsa.days]);
  const start = shift(monday(today), -(weeks - 1) * 7);
  const columns = Array.from({ length: weeks }, (_, w) => Array.from({ length: 7 }, (_, d) => shift(start, w * 7 + d)));
  const count = columns.flat().filter(d => d <= today && active.has(d)).length;
  const level = (d: string) => {
    const ratio = studied(data, d) / (data.daily * 60);
    if (!active.has(d) && !ratio) return 0;
    return ratio >= 1 ? 4 : ratio >= .5 ? 3 : ratio >= .25 ? 2 : 1;
  };
  const hover = (event: MouseEvent<HTMLButtonElement> | React.FocusEvent<HTMLButtonElement>, d: string) => {
    const cell = event.currentTarget.getBoundingClientRect();
    const box = wrap.current!.getBoundingClientRect();
    const seconds = studied(data, d);
    setTip({ x: Math.min(Math.max(cell.left - box.left + cell.width / 2, 96), box.width - 96), y: cell.top - box.top,
      text: `${seconds ? duration(seconds) + ' studied' : active.has(d) ? 'Active' : 'No activity'} · ${format(parseISO(d), 'EEE, MMM d')}` });
  };
  useEffect(() => {
    const box = scroller.current;
    if (box) box.scrollLeft = box.scrollWidth;
  }, [weeks]);
  return <section className="card pad activity-card" style={{ '--cell': weeks === 52 ? '15px' : '21px' } as CSSProperties}>
    <div className="row spread wrap"><div><h2>Activity</h2><small className="muted">{count} active day{count === 1 ? '' : 's'} in the last {weeks === 52 ? '12 months' : '30 weeks'}</small></div>
      <div className="row wrap streak-stats"><span>Current streak <b>{streak(data, today, dsa.days)} days</b></span><span>Longest streak <b>{longestStreak(active)} days</b></span>
        <div className="segmented small">{([[30, '30 weeks'], [52, 'Year']] as const).map(([n, label]) =>
          <button key={n} className={weeks === n ? 'selected' : ''} onClick={() => setWeeks(n)}>{label}</button>)}</div></div></div>
    <div className="calendar-wrap" ref={wrap} onMouseLeave={() => setTip(null)}>
      <div className="weekdays" aria-hidden><span />{['Mon', '', 'Wed', '', 'Fri', '', ''].map((d, i) => <span key={i}>{d}</span>)}</div>
      <div className="calendar-scroll" ref={scroller} onScroll={() => setTip(null)}><div className="heat">
        {columns.map((week, w) => {
          const first = week.find(d => d.endsWith('-01'));
          // The first column is labelled only when the next month label is far enough away not to overlap.
          const opening = w === 0 && !columns.slice(1, 3).some(c => c.some(d => d.endsWith('-01')));
          return <div className="heat-week" key={week[0]}>
            <span className="month">{first || opening ? format(parseISO(first || week[0]), 'MMM') : ''}</span>
            {week.map(d => <button key={d} className="heat-cell" data-level={level(d)} data-today={d === today} disabled={d > today}
              aria-label={`${format(parseISO(d), 'MMM d')}: ${duration(studied(data, d))}`}
              onMouseEnter={e => hover(e, d)} onFocus={e => hover(e, d)} onBlur={() => setTip(null)} onClick={() => go(`planner/${d}`)} />)}
          </div>;
        })}
      </div></div>
      {tip && <div className="heat-tip" style={{ left: tip.x, top: tip.y }}>{tip.text}</div>}
    </div>
    <div className="row spread wrap heat-foot"><small className="muted">Click a day to open it in the planner.</small>
      <div className="row legend">Less{[0, 1, 2, 3, 4].map(n => <span key={n} className="heat-cell" data-level={n} />)}More</div></div>
  </section>;
}

function Metric({ icon: Icon, value, title, color, values }: {
  icon: LucideIcon; value: string | number; title: string; color: string; values: number[];
}) {
  const max = Math.max(1, ...values);
  const path = values.map((v, i) => `${i === 0 ? 'M' : 'L'}${i * 10},${26 - v * 22 / max}`).join(' ');
  const uid = useId().replaceAll(':', '');
  return <div className="metric" style={tone(color)}><div className="row"><Icon />{title}</div><div className="row spread"><strong>{value}</strong>
    <svg viewBox="0 0 60 30" fill="none" aria-hidden="true">
      <defs><linearGradient id={uid} x1="0" y1="0" x2="0" y2="1"><stop stopColor="currentColor" stopOpacity=".23" />
        <stop offset="1" stopColor="currentColor" stopOpacity="0" /></linearGradient></defs>
      <path d={path + ' L60 30 H0Z'} fill={`url(#${uid})`} /><path d={path} stroke="currentColor" strokeWidth="1.9" strokeLinejoin="round" />
    </svg></div></div>;
}
function Metrics() {
  const { today, data, go } = useStudy();
  const dsa = useDsaSummary();
  const dates = Array.from({ length: 7 }, (_, i) => shift(today, i - 6));
  const times = dates.map(d => studied(data, d));
  const lessons = data.courses.flatMap(c => c.lessons);
  const arr = dates.map(d => lessons.filter(l => l.finished === d).length);
  const probs = dates.map(d => dsa.solved.filter(day => day === d).length);
  const sum = (v: number[]) => v.reduce((a, b) => a + b, 0);
  return <button className="card metrics" title="Last 7 days · Open analytics" onClick={() => go('analytics')}>
    <Metric title="Study time" value={duration(sum(times))} icon={Clock3} color="var(--accent)" values={times} />
    <Metric title="Lessons done" value={sum(arr)} icon={BookOpenCheck} color="var(--good)" values={arr} />
    <Metric title="DSA solved" value={sum(probs)} icon={CodeXml} color="var(--ink)" values={probs} />
  </button>;
}
function Goals() {
  const { today, data, go } = useStudy();
  const week = Array.from({ length: 7 }, (_, i) => shift(monday(today), i));
  const seconds = week.reduce((n, d) => n + studied(data, d), 0);
  const bars = week.map(d => studied(data, d));
  const daily = data.daily * 60;
  const max = Math.max(daily * 1.3, ...bars);
  return <section className="card pad goals"><div className="row spread"><h2>Weekly goal</h2>
    <IconButton label="Edit goals" icon={Target} onClick={() => go('settings')} /></div>
    <p><strong>{duration(seconds)}</strong> / {data.weekly}h</p>
    <div className="goal-bars"><div className="goal-line" style={{ bottom: `${100 * daily / max}%` }} />
      {week.map((d, i) => <div key={d} title={`${d} · ${duration(bars[i])}`}><span data-today={d === today} style={{ height: `${100 * bars[i] / max}%` }} />
        <small>{format(parseISO(d), 'EEEEE')}</small></div>)}
    </div><small className="muted">{seconds >= data.weekly * 3600 ? 'Weekly goal reached!' : `${duration(data.weekly * 3600 - seconds)} left to reach your goal`}</small>
  </section>;
}

export function Dashboard() {
  const { data, today, leave, show } = useStudy();
  const courses = data.courses.filter(c => !c.archived && c.lessons.length).sort((a, b) => b.touched - a.touched);
  const pending = courses.filter(c => c.lessons.some(l => !l.done));
  const hour = new Date().getHours();
  const week = Array.from({ length: 7 }, (_, i) => shift(monday(today), i)).reduce((n, d) => n + studied(data, d), 0);
  const left = data.weekly * 3600 - week;
  return <div className="page dashboard">
    <div className="aurora" aria-hidden />
    <Header title={<>Good {hour < 12 ? 'morning' : hour < 18 ? 'afternoon' : 'evening'}, {data.name.split(' ')[0]}</>}
      subtitle={<>{format(parseISO(today), 'EEEE, MMMM d')} <span className="dot-sep">·</span> {left > 0 ? `${duration(left)} to this week’s goal` : 'Weekly goal reached'}
        {data.sample && <button className="demo" title="Open an empty personal workspace" onClick={leave}>Demo · Start fresh <ArrowRight /></button>}</>}
      actions={<><button type="button" className="btn" onClick={() => show({ kind: 'course' })}><Plus />Add course</button><StartSession /></>} />
    <WeekStrip />
    <div className="bento">
      <div className="b-hero"><Continue courses={pending.length ? pending : courses} /></div>
      <div className="b-today"><TodayCard /></div>
      <div className="b-analytics"><TimeAnalytics /></div>
      <div className="b-timeline"><Timeline /></div>
      <div className="b-progress"><InProgress courses={pending.length ? pending : courses} /></div>
      <div className="b-dial"><FocusDial /></div>
      <div className="b-activity"><ActivityCalendar /></div>
    </div>
  </div>;
}
export function Analytics() {
  const { data, today } = useStudy();
  const dsa = useDsaSummary();
  const [range, select] = useState(14);
  const points = Array.from({ length: range }, (_, i) => {
    const date = shift(today, i + 1 - range);
    return { date: format(parseISO(date), 'MMM d'), Study: Math.round(studied(data, date) / 60),
      Focus: Math.round((data.log[date]?.focus || 0) / 60), Video: Math.round((data.log[date]?.watch || 0) / 60) };
  });
  const total = Object.values(data.log).reduce((acc, x) => acc + x.study, 0);
  return <div className="page"><Header title="Analytics" subtitle="Study time, consistency and course progress." actions={<AnalyticsTabs active="overview" />} />
    <div className="stack"><Metrics />
      <section className="card pad stack"><div className="row spread wrap"><h2>Study minutes</h2>
        <select aria-label="Time range" value={range} onChange={e => select(+e.target.value)}>{[7, 14, 30, 90].map(n => <option value={n} key={n}>Last {n} days</option>)}</select></div>
        <div className="chart"><ResponsiveContainer width="100%" height="100%"><AreaChart data={points}>
          <CartesianGrid vertical={false} stroke="var(--line)" /><XAxis dataKey="date" axisLine={false} tickLine={false} fontSize={12} minTickGap={20} />
          <YAxis width={32} axisLine={false} tickLine={false} fontSize={12} />
          <Tooltip contentStyle={{ background: 'var(--card)', borderRadius: 10, borderColor: 'var(--line)' }} />
          {['Study', 'Focus', 'Video'].map((key, i) => <Area key={key} type="monotone" dataKey={key} stroke={['var(--accent)', 'var(--good)', 'var(--muted)'][i]}
            fill={i ? 'none' : 'var(--wash)'} strokeWidth={2} strokeDasharray={i === 2 ? '4 4' : undefined} />)}
        </AreaChart></ResponsiveContainer></div>
        <div className="row wrap muted"><span className="streak"><Flame />{streak(data, today, dsa.days)} day streak</span> · {duration(total)} total study time · {data.tasks.filter(t => t.done).length} tasks completed</div>
      </section>
      <TimeAnalytics />
      <ActivityCalendar />
      <div className="analytics-split"><section className="card pad stack"><h2>Course progress</h2>
        {data.courses.map(c => {
          const p = progress(c);
          return <div key={c.id}><div className="row spread mb-2"><b>{c.name}</b><small className="muted">{duration(p.remaining)} left · {p.percent}%</small></div>
            <Meter value={p.percent} /></div>;
        })}{!data.courses.length && <Empty title="No courses yet" />}</section><Goals /></div>
    </div>
  </div>;
}
