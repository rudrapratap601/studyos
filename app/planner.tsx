'use client';

import { useMemo, useState } from 'react';
import { addMonths, format, isMatch, parseISO, startOfMonth } from 'date-fns';
import {
  ArrowDown, ArrowUp, CalendarCheck2, Check, ChevronLeft, ChevronRight, CirclePlay, Clock3,
  CodeXml, GraduationCap, ListTodo, Pencil, Play, Plus, RotateCcw, Sparkles, SquareX, WandSparkles, X,
} from 'lucide-react';
import {
  asTime, chapterAt, chapterEnd, dayKey, duration, id, locate, monday, planSuggestion, prettyTime, progress,
  plans, removePlan, schedule, setTaskState, shift, stamp, taskState, taskTypes, toMinutes, waiting,
  type Lesson, type Plan, type Task, type TaskState,
} from '@/lib/study';
import { isRevisionTask } from '@/lib/dsa';
import { useStudy } from './workspace';
import { useDsa } from './dsa/store';
import { DeleteButton, Empty, FormFoot, Header, IconButton, LessonSelect, Modal, tone } from './ui';

export const kinds = {
  Lesson: { icon: CirclePlay, color: 'var(--accent)' }, Practice: { icon: CodeXml, color: 'var(--good)' },
  Revision: { icon: RotateCcw, color: 'var(--gold)' }, Study: { icon: ListTodo, color: '#6b85a8' },
};
// Sets a task to waiting, done or not completed.
export function useTaskState(t: Task) {
  const { change } = useStudy();
  return (state: TaskState) => change(d => {
    const item = d.tasks.find(x => x.id === t.id);
    if (item) setTaskState(item, state);
  });
}
// The box in front of a task: empty while it waits, ticked when done, crossed when marked not completed.
// A click ticks a waiting task, and takes either mark off again.
export function TaskCheck({ task: t }: { task: Task }) {
  const set = useTaskState(t);
  const state = taskState(t);
  return <button className={`checkbox ${state === 'missed' ? 'crossed' : ''}`} aria-pressed={t.done}
    aria-label={`${state === 'missed' ? 'Reopen' : 'Complete'} ${t.title}`} title={state === 'missed' ? 'Marked not completed · click to reopen' : undefined}
    onClick={() => set(state === 'todo' ? 'done' : 'todo')}>{state === 'done' ? <Check /> : state === 'missed' && <X />}</button>;
}
export function TaskRow({ task: t, compact = false }: { task: Task; compact?: boolean }) {
  const { data, today, change, go, show, notify } = useStudy();
  const { dsa } = useDsa();
  const setState = useTaskState(t);
  const state = taskState(t);
  // Left over from an earlier day: it waits for an answer, so the way to mark it not completed stays in view.
  const late = state === 'todo' && t.date < today;
  const { course, lesson } = locate(data, t.lesson);
  const subject = t.subject ? dsa.subjects[t.subject] : undefined;
  const { icon: Icon, color } = kinds[t.type];
  const edit = () => show({ kind: 'task', id: t.id });
  // A DSA revision block opens the review queue; its title and length follow the reviews that are due.
  const revision = isRevisionTask(t);
  const launch = () => {
    if (revision) return go('dsa/revision');
    if (subject) return go(`subjects/${subject.id}`);
    if (!course || !lesson) return edit();
    const at = t.end ? Math.max(t.start, lesson.position < t.end ? lesson.position : 0) : undefined;
    go(`learn/${course.id}/${lesson.id}${at !== undefined ? `/${at}` : ''}`);
  };
  return <div className={`task-row ${state === 'done' ? 'finished' : state === 'missed' ? 'missed' : late ? 'late' : ''}`} style={tone(color)} draggable={!compact}
    onDragStart={e => e.dataTransfer.setData('text/study-task', t.id)}>
    <TaskCheck task={t} />
    <button className="grow min-w-0 text-left" title={t.title} onClick={compact || revision ? launch : edit}>
      <b className="cut block">{t.title}</b>
      <small className="row">{t.time ? prettyTime(t.time) : 'Anytime'} <span>·</span> {duration(t.minutes * 60)}
        {subject && <span className="cut task-subject"> · {subject.name}</span>}
        {state === 'missed' ? <span className="miss-tag">Not completed</span> :
          !compact && t.end > 0 && <span className="cut"> · {stamp(t.start)} – {stamp(t.end)}</span>}</small>
    </button>
    {!compact && <span className="task-actions">
      {lesson && <IconButton icon={Play} label="Start lecture" onClick={launch} />}
      {!lesson && subject && <IconButton icon={GraduationCap} label="Open subject" className="task-subject" onClick={launch} />}
      <button type="button" className="icon-btn miss-btn" aria-pressed={state === 'missed'} aria-label={`Mark ${t.title} as not completed`}
        title={state === 'missed' ? 'Marked not completed · click to reopen' : 'Mark as not completed'}
        onClick={() => setState(state === 'missed' ? 'todo' : 'missed')}><SquareX /></button>
      {revision ? <span className="icon-gap" aria-hidden /> : <DeleteButton label={`Delete ${t.title}`} title={`Delete “${t.title}”?`}
        detail="It will be removed from your planner." onConfirm={() => {
          change(d => { d.tasks = d.tasks.filter(x => x.id !== t.id); });
          notify('Task deleted');
        }} />}
    </span>}
    <button title="Edit task" aria-label={`Edit ${t.title}`} className="task-icon" onClick={edit}><Icon /></button>
  </div>;
}
// Title and length for a block covering topics a..b of a split video.
function topicRange(lesson: Lesson, a: number, b: number) {
  const start = lesson.chapters[a].start;
  const end = chapterEnd(lesson, b);
  const more = b - a;
  return { start, end, minutes: Math.min(1440, Math.max(1, Math.ceil((end - start) / 60))),
    title: `${lesson.chapters[a].title}${more ? ` + ${more} more topic${more > 1 ? 's' : ''}` : ''}`.slice(0, 300) };
}
export function TaskEditor() {
  const { data, change, show, popup, today, notify } = useStudy();
  const { dsa } = useDsa();
  const initial = data.tasks.find(t => t.id === popup?.id);
  const { lesson } = locate(data, popup?.lesson || '');
  const [t, set] = useState<Task>(() => {
    if (initial) return initial;
    // Opened from a subject's page, the task starts out linked to that subject.
    const from = popup?.subject ? dsa.subjects[popup.subject] : undefined;
    const base: Task = {
      id: id(), title: lesson?.title || from?.name || '', date: popup?.date || today, time: '',
      minutes: lesson?.seconds ? Math.min(1440, Math.ceil(lesson.seconds / 60)) : 30,
      lesson: lesson?.id || '', type: popup?.id === 'review' ? 'Revision' : lesson ? 'Lesson' : 'Study',
      done: false, missed: false, start: 0, end: 0, generated: false, ...(from ? { subject: from.id } : {}),
    };
    // From the classroom, a split video is scheduled at the topic currently playing.
    const at = lesson?.chapters.length && popup?.at !== undefined ? Math.max(0, chapterAt(lesson, popup.at)) : -1;
    return lesson && at >= 0 ? { ...base, ...topicRange(lesson, at, at) } : base;
  });
  const patch = (input: Partial<Task>) => set({ ...t, ...input });
  const linked = locate(data, t.lesson).lesson;
  // A task belongs to a lecture or to a college subject, not both. Archived subjects are offered only where one is already linked.
  const subjects = Object.values(dsa.subjects).filter(s => !s.archived || s.id === t.subject).sort((a, b) => a.name.localeCompare(b.name));
  const subject = t.subject ? dsa.subjects[t.subject] : undefined;
  const topics = linked?.chapters ?? [];
  const from = linked && topics.length && t.end > 0 ? Math.max(0, chapterAt(linked, t.start)) : -1;
  const to = linked && from >= 0 ? Math.max(from, chapterAt(linked, Math.max(t.start, t.end - 1))) : -1;
  const choose = (a: number, b: number) => {
    if (!linked) return;
    const previous = from >= 0 ? topicRange(linked, from, to).title : linked.title;
    const keepTitle = t.title.trim() && t.title !== previous;
    if (a < 0) {
      return patch({ start: 0, end: 0, title: keepTitle ? t.title : linked.title,
        minutes: linked.seconds ? Math.min(1440, Math.ceil(linked.seconds / 60)) : t.minutes });
    }
    const next = topicRange(linked, a, Math.max(a, b));
    patch({ ...next, title: keepTitle ? t.title : next.title });
  };
  return <Modal title={initial ? 'Edit task' : 'Add task'}><form className="stack" onSubmit={e => {
    e.preventDefault();
    if (!t.title.trim() || !isMatch(t.date, 'yyyy-MM-dd')) return;
    const saved = change(s => {
      if (initial) Object.assign(s.tasks.find(x => x.id === initial.id)!, t);
      else s.tasks.push(t);
    });
    if (saved) show();
  }}>
    <label>Task name<input required autoFocus value={t.title} maxLength={300} onChange={e => patch({ title: e.target.value })} placeholder="What will you work on?" /></label>
    <div className="pair"><label>Date<input required type="date" value={t.date} onChange={e => patch({ date: e.target.value })} /></label>
      <label>Time · optional<input type="time" value={t.time} onChange={e => patch({ time: e.target.value })} /></label></div>
    <div className="pair"><label>Type<select value={t.type} onChange={e => patch({ type: e.target.value as Task['type'] })}>
      {taskTypes.map(type => <option key={type}>{type}</option>)}</select></label>
      <label>Minutes<input type="number" required min={1} max={1440} value={t.minutes || ''} onChange={e => patch({ minutes: +e.target.value })} /></label></div>
    <LessonSelect value={t.lesson} set={key => {
      const linked = locate(data, key).lesson;
      patch({ lesson: key, title: t.title || linked?.title || '', type: key ? 'Lesson' : 'Study', start: 0, end: 0,
        minutes: linked?.seconds ? Math.min(1440, Math.ceil(linked.seconds / 60)) : t.minutes, ...(key ? { subject: undefined, unit: undefined } : {}) });
    }} />
    {subjects.length > 0 && <div className="pair">
      <label>Linked subject<select value={t.subject ?? ''} onChange={e => {
        const chosen = dsa.subjects[e.target.value];
        patch(chosen ? { subject: chosen.id, unit: undefined, lesson: '', start: 0, end: 0, title: t.title || chosen.name, type: t.type === 'Lesson' ? 'Study' : t.type } :
          { subject: undefined, unit: undefined });
      }}><option value="">None</option>{subjects.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
      <label>Unit<select value={subject?.units.some(u => u.id === t.unit) ? t.unit : ''} disabled={!subject?.units.length}
        onChange={e => patch({ unit: e.target.value || undefined })}>
        <option value="">{subject ? 'Whole subject' : '—'}</option>{subject?.units.map(u => <option key={u.id} value={u.id}>{u.title}</option>)}</select></label>
    </div>}
    {topics.length > 0 && <div className="pair">
      <label>From topic<select value={from} onChange={e => choose(+e.target.value, Math.max(+e.target.value, to))}>
        <option value={-1}>Whole video</option>{topics.map((c, i) => <option key={i} value={i}>{i + 1}. {c.title}</option>)}</select></label>
      <label>To topic<select value={to} disabled={from < 0} onChange={e => choose(from, +e.target.value)}>
        {from < 0 ? <option value={-1}>—</option> : topics.map((c, i) => i >= from && <option key={i} value={i}>{i + 1}. {c.title}</option>)}</select></label>
    </div>}
    {t.end > 0 && <small className="muted">Lecture segment · {stamp(t.start)} – {stamp(t.end)}</small>}
    <div className="state-field"><span aria-hidden>Status</span>
      <div className="segmented" role="group" aria-label="Status">
        {([['todo', 'To do'], ['done', 'Completed'], ['missed', 'Not completed']] as const).map(([key, name]) =>
          <button key={key} type="button" aria-pressed={taskState(t) === key} className={taskState(t) === key ? 'selected' : ''}
            onClick={() => patch({ done: key === 'done', missed: key === 'missed' })}>{name}</button>)}
      </div></div>
    <FormFoot save={initial ? 'Save changes' : 'Add task'} removeLabel="Delete this task" remove={initial ? () => {
      change(s => { s.tasks = s.tasks.filter(x => x.id !== t.id); });
      notify('Task deleted');
    } : undefined} />
  </form></Modal>;
}

export function Planner() {
  const { data, today, route, show, change, notify } = useStudy();
  const [day, selectDay] = useState(route[1] && isMatch(route[1], 'yyyy-MM-dd') ? route[1] : today);
  const [week, toggle] = useState(false);
  const selected = parseISO(day);
  const begin = week ? monday(day) : monday(dayKey(startOfMonth(selected)));
  const dates = Array.from({ length: week ? 7 : 42 }, (_, i) => shift(begin, i));
  const rows = data.tasks.filter(t => t.date === day).sort((a, b) => (a.time || 'Z').localeCompare(b.time || 'Z'));
  const overdue = data.tasks.filter(t => waiting(t) && t.date < today);
  const missed = rows.filter(t => taskState(t) === 'missed').length;
  const active = plans(data);
  const shiftView = (direction: number) => selectDay(week ? shift(day, direction * 7) : dayKey(addMonths(selected, direction)));
  return <div className="page"><Header title="Study planner" subtitle="Arrange your own study blocks or build a schedule from your courses."
    actions={<><button className="btn" onClick={() => show({ kind: 'plan' })}><WandSparkles />Auto-plan</button>
      <button className="btn primary" onClick={() => show({ kind: 'task', date: day })}><Plus />Add task</button></>} />
    <div className="calendar-layout"><section className="card pad">
      <div className="row spread wrap mb-5"><div className="row"><h2>{format(selected, 'MMMM yyyy')}</h2>
        <IconButton label="Previous" icon={ChevronLeft} onClick={() => shiftView(-1)} />
        <IconButton label="Next" icon={ChevronRight} onClick={() => shiftView(1)} /></div>
        <div className="row"><button className="btn small" onClick={() => selectDay(today)}>Today</button>
          <div className="segmented"><button className={!week ? 'selected' : ''} onClick={() => toggle(false)}>Month</button>
            <button className={week ? 'selected' : ''} onClick={() => toggle(true)}>Week</button></div></div></div>
      <div className="calendar">{['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(label => <small key={label}>{label}</small>)}
        {dates.map(d => {
          const tasks = data.tasks.filter(t => t.date === d);
          return <button key={d} className={`day-cell ${d === day ? 'selected' : ''} ${d === today ? 'today' : ''}`}
            data-outside={!week && d.slice(0, 7) !== day.slice(0, 7)} aria-label={`${d}: ${tasks.length} tasks`}
            onClick={() => selectDay(d)} onDragOver={e => e.preventDefault()} onDrop={e => {
              e.preventDefault();
              const taskId = e.dataTransfer.getData('text/study-task');
              if (!taskId) return;
              // Moving a task marked not completed to today or later plans it again.
              const reopened = d >= today && data.tasks.some(t => t.id === taskId && t.missed);
              change(s => {
                const item = s.tasks.find(t => t.id === taskId);
                if (!item) return;
                item.date = d;
                if (reopened) item.missed = false;
              });
              selectDay(d);
              notify(reopened ? 'Task moved and reopened' : 'Task moved');
            }}>
            <b>{Number(d.slice(-2))}</b><div className="task-dots">{tasks.slice(0, 4).map(t => <i key={t.id} style={{ background: kinds[t.type].color }} />)}</div>
          </button>;
        })}</div>
      <div className="row wrap muted mt-5">{taskTypes.map(type => <small key={type} className="row"><i style={{ background: kinds[type].color }} />{type}</small>)}</div>
      {week && <div className="mt-4">{dates.filter(d => data.tasks.some(t => t.date === d)).map(d => <div key={d} className="week-line">
        <small>{format(parseISO(d), 'EEE d')}</small>{data.tasks.filter(t => t.date === d).map(t => <button key={t.id} className="pill" onClick={() => selectDay(d)}>{t.title}</button>)}</div>)}</div>}
      <p className="muted text-xs mt-6">Drag a task onto a date to move it, or edit its date directly.</p>
    </section>
    <section className="card pad"><h2>{format(selected, 'EEEE, MMM d')}</h2>
      <small className="muted">{rows.filter(t => t.done).length} of {rows.length} complete{missed > 0 && ` · ${missed} not completed`} · {duration(rows.reduce((n, t) => n + t.minutes, 0) * 60)} scheduled</small>
      <div className="mt-4 mb-4">{rows.map(t => <TaskRow key={t.id} task={t} />)}
        {!rows.length && <Empty title="Nothing planned" icon={CalendarCheck2} />}</div>
      <button className="btn dashed w-full" onClick={() => show({ kind: 'task', date: day })}><Plus />Add task</button>
      {!!overdue.length && <details className="mt-6"><summary>Overdue · {overdue.length}</summary>{overdue.map(t => <TaskRow key={t.id} task={t} />)}</details>}
    </section></div>
    {!!active.length && <section className="card pad mt-5 plans-card"><h2>Study plans</h2>
      <small className="muted">Blocks created by Auto-plan, grouped by course. Deleting a plan removes its upcoming and overdue blocks; blocks you completed or marked not completed stay in your history.</small>
      <div className="mt-3">{active.map(p => <div key={p.course.id} className="row line-row plan-row" style={tone(p.course.color)}>
        <span className="plan-dot" aria-hidden />
        <div className="grow min-w-0"><b className="cut block">{p.course.name}</b>
          <small className="muted">{p.blocks} block{p.blocks === 1 ? '' : 's'} · {duration(p.minutes * 60)} · {format(parseISO(p.from), 'MMM d')} – {format(parseISO(p.through), 'MMM d, yyyy')}</small></div>
        <DeleteButton text="Delete plan" label={`Delete the study plan for ${p.course.name}`} title={`Delete the study plan for “${p.course.name}”?`}
          detail={`${p.blocks} upcoming and overdue block${p.blocks === 1 ? '' : 's'} will be removed. Blocks you completed or marked not completed stay in your history, and the course itself is kept.`}
          onConfirm={() => {
          change(d => { removePlan(d, p.course.id); });
          notify(`Plan deleted · ${p.blocks} study block${p.blocks === 1 ? '' : 's'} removed`);
        }} />
      </div>)}</div></section>}
  </div>;
}

export function PlanEditor() {
  const { data, today, config, change, call, show, notify, go } = useStudy();
  const choices = data.courses.filter(c => !c.archived && c.lessons.some(l => !l.done));
  const [plan, set] = useState<Plan>({ courses: choices.slice(0, 1).map(c => c.id), from: today,
    through: shift(today, 29), weekdays: [1, 2, 3, 4, 5], minutes: data.daily, speed: data.speed, revision: 0, start: '09:00', spread: true });
  const patch = (partial: Partial<Plan>) => set(current => ({ ...current, ...partial }));
  const [prompt, enter] = useState('');
  const [feedback, report] = useState('');
  const [busy, spin] = useState(false);
  const valid = plan.from && plan.through && plan.start && plan.through >= plan.from && plan.minutes >= 1 && plan.minutes <= 1440 &&
    plan.revision >= 0 && !!plan.weekdays.length && plan.courses.length > 0;
  const result = useMemo(() => valid ? schedule(data, plan) : null, [data, plan, valid]);
  const suggest = async () => {
    spin(true);
    try {
      const suggestion = planSuggestion.parse(await call({ action: 'plan', text: prompt }));
      patch({ minutes: suggestion.minutes, weekdays: suggestion.weekdays, revision: suggestion.revision, through: shift(plan.from, suggestion.days - 1) });
      report(suggestion.reason);
    } catch (e) { report((e as Error).message); }
    finally { spin(false); }
  };
  function priority(index: number, step: number) {
    const a = [...plan.courses];
    [a[index], a[index + step]] = [a[index + step], a[index]];
    patch({ courses: a });
  }
  return <Modal wide title="Build a study plan">
    {!choices.length ? <Empty title="No unfinished courses" text="Add a course with unfinished lectures before planning." /> :
      <form className="stack" onSubmit={e => {
        e.preventDefault();
        if (!result?.tasks.length || result.missing || busy) return;
        const saved = change(d => {
          const replaced = new Set(result.replacing);
          d.tasks = d.tasks.filter(t => !replaced.has(t.id));
          d.tasks.push(...result.tasks);
        });
        if (!saved) return;
        show();
        go(`planner/${result.tasks[0].date}`);
        notify(`${result.tasks.length} study blocks added`);
      }}>
        {config.ai && <details className="import-pane"><summary>Optional AI schedule suggestions</summary>
          <label className="mt-3">Describe your goal<textarea placeholder="I can study an hour on weekends for six weeks…" value={prompt} maxLength={4000} onChange={e => enter(e.target.value)} /></label>
          <small className="muted">Only this prompt goes to Cloudflare. Review suggestions before applying your plan.</small>
          <div><button type="button" className="btn mt-3" disabled={busy || !plan.from || prompt.trim().length < 5} onClick={suggest}><Sparkles />{busy ? 'Thinking…' : 'Suggest settings'}</button></div>
          {feedback && <p className="notice mt-2">{feedback}</p>}
        </details>}
        <div><h3>Courses · in priority order</h3><div className="scroll-box">
          {[...choices].sort((a, b) => {
            const rank = (k: string) => plan.courses.includes(k) ? plan.courses.indexOf(k) : 10000;
            return rank(a.id) - rank(b.id);
          }).map(c => {
            const index = plan.courses.indexOf(c.id);
            return <div className="row line-row" key={c.id}><label className="check grow"><input type="checkbox" checked={index !== -1}
              onChange={e => patch({ courses: e.target.checked ? [...plan.courses, c.id] : plan.courses.filter(k => k !== c.id) })} />{c.name}</label>
              <small className="muted">{duration(progress(c).remaining)}</small>
              {index !== -1 && <><IconButton icon={ArrowUp} label="Higher priority" disabled={!index} onClick={() => priority(index, -1)} />
                <IconButton icon={ArrowDown} label="Lower priority" disabled={index === plan.courses.length - 1} onClick={() => priority(index, 1)} /></>}
            </div>;
          })}</div></div>
        <div className="pair"><label>Start date<input type="date" required value={plan.from} onChange={e => patch({ from: e.target.value })} /></label>
          <label>Finish by<input type="date" required min={plan.from} value={plan.through} onChange={e => patch({ through: e.target.value })} /></label></div>
        <div className="day-choices">{[1, 2, 3, 4, 5, 6, 0].map(n => <button key={n} type="button" className={`btn small ${plan.weekdays.includes(n) ? 'tinted' : ''}`}
          aria-pressed={plan.weekdays.includes(n)} onClick={() => patch({ weekdays: plan.weekdays.includes(n) ? plan.weekdays.filter(x => x !== n) : [...plan.weekdays, n] })}>
          {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][n]}</button>)}</div>
        <div className="pair"><label>Daily budget · min, incl. planned tasks<input type="number" required min={1} max={1440} value={plan.minutes || ''} onChange={e => patch({ minutes: +e.target.value })} /></label>
          <label>Start time<input type="time" required value={plan.start} onChange={e => patch({ start: e.target.value })} /></label>
          <label>Expected playback speed<select value={plan.speed} onChange={e => patch({ speed: +e.target.value })}>
            {[0.5, 0.75, 1, 1.25, 1.5, 1.75, 2].map(n => <option value={n} key={n}>{n}×</option>)}</select></label>
          <label>Final days for revision<input type="number" min={0} max={365} required value={plan.revision} onChange={e => patch({ revision: +e.target.value })} /></label></div>
        <label className="check"><input type="checkbox" checked={!!plan.spread} onChange={e => patch({ spread: e.target.checked })} />
          Spread lectures evenly until the finish date (otherwise use the full daily budget and finish early)</label>
        {result?.slots && result.slots > plan.revision ? <div className="import-pane stack">
          <b>{result.slots} study days · {duration(result.total)} of video · about {result.cap} min of lectures per day</b>
          {!result.missing && result.finish && <small>Lectures finish on {format(parseISO(result.finish), 'EEE, MMM d')}{plan.revision ? `, followed by ${plan.revision} revision day${plan.revision > 1 ? 's' : ''}` : ''}.</small>}
          {!!result.unknown && <small>Estimated 30 min for {result.unknown} videos without a known duration.</small>}
          {result.missing > 0 && <p className="error">{duration(result.missing)} won’t fit around your current tasks. Increase your budget or move the deadline.</p>}
          <details><summary>Preview {result.tasks.length} blocks</summary><div className="scroll-box">{result.tasks.map(t => <small key={t.id} className="line-row block">
            {format(parseISO(t.date), 'MMM d')} · {t.time}–{asTime(toMinutes(t.time) + t.minutes)} · {t.title} {t.end > 0 && `(${stamp(t.start)}–${stamp(t.end)})`}</small>)}</div></details>
          {!!result.replacing.length && <small>Reschedules {result.replacing.length} pending auto-planned blocks for these courses, including overdue ones. Manual tasks stay unchanged.</small>}
        </div> : <small className="notice">Choose courses and at least one lecture day inside a range of up to 366 days.</small>}
        <FormFoot save="Apply plan" disabled={busy || !result?.tasks.length || result.missing > 0 || result.slots <= plan.revision} />
      </form>}
  </Modal>;
}
