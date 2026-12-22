'use client';

// The study session: a dialog that proposes the steps for the time you have, a bar that walks through them on the Pomodoro
// clock (so the time is counted once, as focus), and a wrap-up that saves the session as a record.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type CSSProperties, type MouseEvent, type ReactNode } from 'react';
import { ArrowRight, BookOpen, Check, ChevronDown, ChevronUp, CodeXml, Coffee, GraduationCap, Layers, ListTodo, Pause, Play, Plus, RotateCcw, Sparkles, X,
  type LucideIcon } from 'lucide-react';
import { buildSession, type SessionOptions, type Step } from '@/lib/autopilot';
import type { StepKind } from '@/lib/session';
import { duration, id as newId, stamp, taskState, type Task } from '@/lib/study';
import { useDsa } from './dsa/store';
import { useTaskState } from './planner';
import { useTimer } from './timer';
import { Confirm, IconButton, Modal } from './ui';
import { useStudy } from './workspace';
import './autopilot.css';

// A session under way. `spent` is the seconds each step has taken; `done` says which steps were seen through; `small` is set
// while its bar is folded down into the corner.
type Live = { id: string; date: string; started: number; minutes: number; steps: Step[]; index: number; spent: number[]; done: boolean[]; ended: boolean;
  small?: boolean };
// `over` is true while the step under way has used up its time and waits to be left or given more.
type Api = { live: Live | null; over: boolean; begin: (steps: Step[], minutes: number) => void; next: () => void; more: () => void; stop: () => void;
  fold: (small: boolean) => void; clear: () => void };
const Context = createContext<Api | null>(null);
export function useAutopilot() {
  const api = useContext(Context);
  if (!api) throw new Error('No study session');
  return api;
}
const icons: Record<StepKind, LucideIcon> = { reviews: RotateCcw, cards: Layers, task: ListTodo, course: BookOpen, subject: GraduationCap, practice: CodeXml,
  free: Sparkles, break: Coffee };
const usable = (saved: Live | null): saved is Live => !!saved && Array.isArray(saved.steps) && saved.steps.length > 0 && Number.isInteger(saved.index) &&
  !!saved.steps[saved.index] && Array.isArray(saved.spent) && Array.isArray(saved.done) && Date.now() - saved.started < 12 * 3600000;
const phaseOf = (step: Step) => step.kind === 'break' ? 'short' as const : 'focus' as const;
// The seconds that went into study: a break is part of the session, not of the studying.
const studied = (steps: Step[], spent: number[]) => steps.reduce((n, step, i) => n + (step.kind === 'break' ? 0 : spent[i] || 0), 0);
// Less time than this in a step is a glance at it.
const glance = 10;
// Under a minute a span is told in seconds, so a step that was barely begun does not read as 0m.
const took = (seconds: number) => seconds < 60 ? `${seconds}s` : duration(seconds);

export function AutopilotProvider({ children }: { children: ReactNode }) {
  const { today, go, notify, space, userId } = useStudy();
  const timer = useTimer();
  const slot = `studyos.session.${userId || space}`;
  const [live, setLive] = useState<Live | null>(null);
  const [loaded, setLoaded] = useState(false);
  // The clock calls back from its own tick, so what it reaches must be the latest of both.
  const now = useRef({ live, timer });
  now.current = { live, timer };

  const enter = useCallback((step: Step) => {
    now.current.timer.run(phaseOf(step), step.minutes * 60);
    if (step.route) go(step.route);
  }, [go]);
  // Leaves the current step, adding the time its clock ran to what it has taken, then starts the next one or ends the session.
  const leave = useCallback((seen: boolean, end = false) => {
    const { live: run, timer: clock } = now.current;
    if (!run || run.ended) return;
    const used = Math.max(0, Math.round(clock.total - clock.remaining));
    const spent = run.spent.map((seconds, i) => i === run.index ? seconds + used : seconds);
    // A step left within ten seconds was skipped, not done.
    const done = run.done.map((flag, i) => i === run.index ? seen && spent[i] >= glance : flag);
    const following = run.steps[run.index + 1];
    if (following && !end) {
      setLive({ ...run, spent, done, index: run.index + 1 });
      enter(following);
      return notify(`${following.title} · ${following.minutes} min`);
    }
    clock.own(null);
    clock.choose('focus');
    // A session that ends before a minute of study leaves nothing worth keeping.
    if (studied(run.steps, spent) < 60) {
      setLive(null);
      return notify('Session ended. Under a minute of study, so nothing was saved.');
    }
    setLive({ ...run, spent, done, ended: true });
  }, [enter, notify]);
  // A step whose time runs out waits there. The chime has played; when to move on is left to you, so nothing you are
  // in the middle of is taken away, and no time is counted while you are not back from a break.
  const ranOut = useCallback(() => {
    const { live: run, timer: clock } = now.current;
    if (!run || run.ended) return;
    const following = run.steps[run.index + 1];
    clock.announce(`${run.steps[run.index].kind === 'break' ? 'Break over.' : 'Time’s up.'} ${following ? `Next: ${following.title}.` : 'That was the last step.'}`);
  }, []);

  useEffect(() => {
    let saved: Live | null = null;
    try {
      saved = JSON.parse(localStorage.getItem(slot) || 'null');
    } catch {}
    setLive(usable(saved) ? saved : null);
    if (usable(saved) && !saved.ended) now.current.timer.own(ranOut);
    setLoaded(true);
    return () => now.current.timer.own(null);
  }, [slot, ranOut]);
  useEffect(() => {
    if (!loaded) return;
    if (live) localStorage.setItem(slot, JSON.stringify(live));
    else localStorage.removeItem(slot);
  }, [live, loaded, slot]);
  // Saved or discarded in another tab, the session is over in this one too.
  useEffect(() => {
    const follow = (event: StorageEvent) => {
      if (event.key !== slot || event.newValue !== null) return;
      now.current.timer.own(null);
      setLive(null);
    };
    window.addEventListener('storage', follow);
    return () => window.removeEventListener('storage', follow);
  }, [slot]);
  // A session read back whose step is no longer on the clock (the clock was reset in another tab, say) cannot go on.
  useEffect(() => {
    if (!timer.ready || !live || live.ended || timer.custom) return;
    timer.own(null);
    setLive(null);
  }, [timer, live]);

  const over = !!live && !live.ended && timer.ready && !timer.running && timer.remaining <= 0;
  const api = useMemo<Api>(() => ({
    live, over,
    begin: (steps, minutes) => {
      if (!steps.length) return;
      // Where the window is short or narrow the bar starts folded, so it does not sit on what the step's own screen needs.
      setLive({ id: newId(), date: today, started: Date.now(), minutes, steps, index: 0, spent: steps.map(() => 0), done: steps.map(() => false), ended: false,
        small: window.innerHeight < 820 || window.innerWidth <= 760 });
      now.current.timer.own(ranOut);
      enter(steps[0]);
      notify(`${steps[0].title} · ${steps[0].minutes} min`);
    },
    next: () => leave(true),
    more: () => {
      const { live: run, timer: clock } = now.current;
      if (!run || run.ended) return;
      // Before the time is up, the step simply gets longer.
      if (clock.running || clock.remaining > 0) return clock.adjust(5);
      // After it, what the step has taken is kept and its clock starts again with five minutes.
      setLive({ ...run, spent: run.spent.map((seconds, i) => i === run.index ? seconds + clock.total : seconds) });
      clock.run(phaseOf(run.steps[run.index]), 300);
    },
    // Ended part-way, the step under way counts as seen through only if its time had run out.
    stop: () => leave(!now.current.timer.running && now.current.timer.remaining <= 0, true),
    fold: small => setLive(run => run && { ...run, small }),
    clear: () => setLive(null),
  }), [live, over, today, enter, leave, ranOut, notify]);
  return <Context.Provider value={api}>{children}</Context.Provider>;
}

// The button on the dashboard.
export function StartSession() {
  const { show, go } = useStudy();
  const { live } = useAutopilot();
  if (live && !live.ended) return <button type="button" className="btn primary" onClick={() => {
    const step = live.steps[live.index];
    if (step.route) go(step.route);
  }}><Play />Session running</button>;
  return <button type="button" className="btn primary" onClick={() => show({ kind: 'session' })}><Play />Start studying</button>;
}

const lengths = [25, 50, 90];
const parts: [keyof Pick<SessionOptions, 'reviews' | 'cards' | 'practice'>, StepKind, string][] =
  [['reviews', 'reviews', 'the DSA reviews'], ['cards', 'cards', 'the flashcards'], ['practice', 'practice', 'the practice problem']];
export function SessionStart() {
  const { data, today, show, go } = useStudy();
  const { dsa } = useDsa();
  const { live, begin } = useAutopilot();
  const [options, set] = useState<SessionOptions>({ minutes: 25, focus: '', reviews: true, cards: true, practice: true });
  const [length, setLength] = useState('25');
  // The time of day the dialog opened at: the plan should not shuffle while it is being read.
  const [minute] = useState(() => new Date().getHours() * 60 + new Date().getMinutes());
  const built = useMemo(() => buildSession(data, dsa, today, minute, options), [data, dsa, today, minute, options]);
  const out = parts.filter(([flag]) => !options[flag]);
  // One session at a time.
  if (live) return <Modal title="Study session"><div className="stack"><p className="muted">A session is already under way: {live.steps[live.index].title}.</p>
    <div><button type="button" className="btn primary" onClick={() => {
      show();
      if (!live.ended && live.steps[live.index].route) go(live.steps[live.index].route);
    }}>Back to the session</button></div></div></Modal>;
  return <Modal title="Study session"><form className="stack" onSubmit={event => {
    event.preventDefault();
    begin(built.steps, built.minutes);
    show();
  }}>
    <div className="state-field"><span aria-hidden>How long do you have?</span>
      <div className="auto-lengths"><div className="segmented" role="group" aria-label="Session length">{lengths.map(n => <button key={n} type="button"
        aria-pressed={options.minutes === n} className={options.minutes === n ? 'selected' : ''} onClick={() => {
          set({ ...options, minutes: n });
          setLength(String(n));
        }}>{n} min</button>)}</div>
        <label className="auto-length">or<input type="number" inputMode="numeric" aria-label="Minutes" min={10} max={240} value={length} onChange={event => {
          setLength(event.target.value);
          const n = Number(event.target.value);
          if (Number.isInteger(n) && n >= 10 && n <= 240) set({ ...options, minutes: n });
        }} onBlur={() => setLength(String(options.minutes))} />min</label></div></div>
    <label>Main work<select value={built.chosen} onChange={event => set({ ...options, focus: event.target.value })}>
      {built.choices.map(choice => <option key={choice.key} value={choice.key}>{choice.title}{choice.detail && ` · ${choice.detail}`}</option>)}</select></label>
    <div><small className="eyebrow">The session · {duration(built.steps.reduce((n, step) => n + step.minutes, 0) * 60)}</small>
      <ol className="auto-plan">{built.steps.map((step, i) => {
        const Icon = icons[step.kind];
        const part = parts.find(([, kind]) => kind === step.kind);
        return <li key={i} data-kind={step.kind}><span className="auto-icon"><Icon /></span>
          <div className="grow min-w-0"><b className="cut block">{step.title}</b><small className="muted cut block">{step.detail}</small></div>
          <small className="auto-minutes">{step.minutes} min</small>
          {part ? <IconButton label={`Leave out ${part[2]}`} icon={X} onClick={() => set({ ...options, [part[0]]: false })} /> : <span className="auto-gap" />}</li>;
      })}</ol>
      {out.length > 0 && <small className="muted auto-out">Left out: {out.map(([, , name]) => name).join(', ')}.
        <button type="button" className="text-link" onClick={() => set({ ...options, reviews: true, cards: true, practice: true })}>Put back</button></small>}
    </div>
    <small className="muted">The session runs on the Pomodoro clock, so its time counts toward your goals. When a step’s time is up it waits for you; you can also
      pause, move on early, or end the session at any step.</small>
    <footer className="form-foot"><span className="grow" /><button type="button" className="btn" onClick={() => show()}>Cancel</button>
      <button type="submit" className="btn primary"><Play />Start session</button></footer>
  </form></Modal>;
}

// At the end: whether a planned task got done is asked once, here, where it is fresh.
function Outcome({ task }: { task: Task }) {
  const set = useTaskState(task);
  const state = taskState(task);
  return <div className="auto-outcome"><b className="cut grow">{task.title}</b>
    <div className="segmented small" role="group" aria-label={`How ${task.title} went`}>
      {([['done', 'Done'], ['missed', 'Not completed'], ['todo', 'Still to do']] as const).map(([key, name]) =>
        <button key={key} type="button" aria-pressed={state === key} className={state === key ? 'selected' : ''} onClick={() => set(key)}>{name}</button>)}</div></div>;
}
function WrapUp({ live }: { live: Live }) {
  const { data, notify } = useStudy();
  const records = useDsa();
  const { clear } = useAutopilot();
  const [note, setNote] = useState('');
  const seconds = studied(live.steps, live.spent);
  // Only the planned work the session got to: a task whose step was never reached has nothing to report.
  const tasks = [...new Set(live.steps.filter((step, i) => live.spent[i] >= glance).map(step => step.task))].flatMap(key => data.tasks.filter(task => task.id === key));
  const save = () => {
    if (!records.change(d => {
      d.sessions[live.id] = { id: live.id, date: live.date, started: live.started, minutes: live.minutes, seconds, note: note.trim(),
        steps: live.steps.map((step, i) => ({ kind: step.kind, title: step.title.slice(0, 300), minutes: step.minutes, seconds: live.spent[i], done: live.done[i] })) };
    })) return;
    clear();
    notify('Session saved');
  };
  // Closing the dialog keeps the session, as saving does; only Discard drops it.
  return <Modal title="Session done" onClose={save}><form className="stack" onSubmit={event => {
    event.preventDefault();
    save();
  }}>
    <p className="auto-total"><strong>{took(seconds)}</strong> of study in a session planned for {duration(live.minutes * 60)}</p>
    <ol className="auto-plan brief">{live.steps.map((step, i) => {
      const Icon = icons[step.kind];
      return <li key={i} data-kind={step.kind} data-done={live.done[i]}><span className="auto-icon">{live.done[i] ? <Check /> : <Icon />}</span>
        <b className="cut grow">{step.title}</b>
        <small className="auto-minutes">{live.done[i] ? 'Done' : live.spent[i] >= glance ? 'Cut short' : i <= live.index ? 'Skipped' : 'Not reached'}
          {live.spent[i] >= glance && ` · ${took(live.spent[i])}`}</small></li>;
    })}</ol>
    {tasks.length > 0 && <div className="state-field"><span aria-hidden>How did the planned work go?</span>{tasks.map(task => <Outcome key={task.id} task={task} />)}</div>}
    <label>One line about this session · optional<input maxLength={1000} value={note} onChange={event => setNote(event.target.value)} placeholder="What you got done, or what got in the way" /></label>
    <footer className="form-foot"><button type="button" className="btn ghost danger" onClick={clear}>Discard</button><span className="grow" />
      <button type="submit" className="btn primary" autoFocus><Check />Save session</button></footer>
  </form></Modal>;
}

// While a session runs, its bar takes the place of the floating Pomodoro; when it ends, the wrap-up shows.
export function SessionBar({ idle }: { idle: ReactNode }) {
  const { live, over, next, more, stop, fold } = useAutopilot();
  const { go } = useStudy();
  const timer = useTimer();
  const [asking, setAsking] = useState(false);
  const running = !!live && !live.ended;
  useEffect(() => {
    if (!running) setAsking(false);
  }, [running]);
  if (!live) return <>{idle}</>;
  if (live.ended) return <WrapUp live={live} />;
  const step = live.steps[live.index];
  const following = live.steps[live.index + 1];
  const ahead = live.steps.length - live.index - 1;
  // Ending cannot be taken back, so it is asked about once there is something to lose: a minute of study or more.
  const worth = studied(live.steps, live.spent) + (step.kind === 'break' ? 0 : timer.total - timer.remaining) >= 60;
  // When the time is up, the line under the count says so and names what Next leads to.
  const state = over ? `${step.kind === 'break' ? 'Break over' : 'Time’s up'} · ${following ? `Next: ${following.title}` : 'That was the last step'}` : step.detail;
  // A click on the bar must not leave the keyboard on it: the screens under it use Space and the number keys themselves,
  // and Space on a button that kept the focus would press it again.
  const release = (event: MouseEvent<HTMLElement>) => {
    const held = document.activeElement;
    if (held instanceof HTMLElement && event.currentTarget.contains(held)) held.blur();
  };
  // Folded, the bar is the clock and the way on, in the corner and out of the way of the page. It opens by itself when the time is up.
  if (live.small && !over) return <div className="auto-bar small" role="region" aria-label="Study session" data-kind={step.kind} onClick={release}>
    <button type="button" className="auto-open" title="Show the session bar" onClick={() => fold(false)}
      aria-label={`Step ${live.index + 1} of ${live.steps.length}: ${step.title}. ${stamp(timer.remaining)} left${timer.running ? '' : ', paused'}. Show the session bar`}>
      {!timer.running && <Pause />}<span className="auto-clock" role="timer">{stamp(timer.remaining)}</span><ChevronUp /></button>
    <button type="button" className="btn small primary" onClick={next}>{following ? 'Next' : 'Finish'}<ArrowRight /></button>
  </div>;
  return <div className="auto-bar" role="region" aria-label="Study session" data-kind={step.kind} data-over={over} onClick={release}>
    <div className="auto-dots" aria-hidden style={{ '--rows': Math.min(6, live.steps.length) } as CSSProperties}>
      {live.steps.map((each, i) => <i key={i} data-state={i < live.index ? 'done' : i === live.index ? 'now' : 'next'} />)}</div>
    <button className="auto-step" disabled={!step.route} title={step.route ? 'Go to this step' : undefined} onClick={() => go(step.route)}>
      <small>Step {live.index + 1} of {live.steps.length}{state && <> · <span className="auto-state">{state}</span></>}</small>
      <b className="cut block">{step.title}</b></button>
    <span className="auto-clock" role="timer" aria-label={over ? 'The time for this step is up' : `${stamp(timer.remaining)} left in this step`}>{stamp(timer.remaining)}</span>
    {!over && <IconButton label={timer.running ? 'Pause the session' : 'Resume the session'} icon={timer.running ? Pause : Play} className="auto-pause"
      onClick={timer.running ? timer.pause : timer.start} />}
    <button type="button" className="btn small auto-more" aria-label="Add five minutes to this step" title="Add five minutes to this step" onClick={more}>
      <Plus />5<span> min</span></button>
    <button type="button" className="btn small primary" onClick={next}>{following ? 'Next' : 'Finish'}<ArrowRight /></button>
    {!over && <IconButton label="Fold the bar down to the clock" icon={ChevronDown} className="auto-fold" onClick={() => fold(true)} />}
    <IconButton label="End the session" icon={X} className="auto-end" onClick={() => worth ? setAsking(true) : stop()} />
    {asking && <Confirm title="End the session here?" action="End session" cancel="Keep going"
      detail={`${ahead ? `${ahead} ${ahead === 1 ? 'step is' : 'steps are'} still ahead. ` : ''}The time you have put in is kept, and the session cannot be picked up again.`}
      onCancel={() => setAsking(false)} onConfirm={() => {
        setAsking(false);
        stop();
      }} />}
  </div>;
}
