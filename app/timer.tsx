'use client';

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { Bell, Coffee, Maximize2, Minus, Pause, Play, Plus, RotateCcw, SkipForward, Timer as TimerIcon, Volume2 } from 'lucide-react';
import { duration, stamp, track, type TimerSettings } from '@/lib/study';
import { Spinner, useStudy } from './workspace';
import { IconButton, Modal } from './ui';

export type Phase = 'focus' | 'short' | 'long';
export const phaseNames: Record<Phase, string> = { focus: 'Focus', short: 'Short break', long: 'Long break' };
type Clock = { phase: Phase; left: number; until: number; round: number; started: boolean };
const storageKey = 'studyos.timer';
const presets: [string, Pick<TimerSettings, 'focus' | 'short' | 'long'>][] = [
  ['Classic 25/5', { focus: 25, short: 5, long: 15 }], ['Deep work 50/10', { focus: 50, short: 10, long: 20 }],
  ['Long focus 90/20', { focus: 90, short: 20, long: 30 }], ['Sprint 15/3', { focus: 15, short: 3, long: 10 }],
];

type TimerApi = {
  phase: Phase; remaining: number; total: number; running: boolean; started: boolean; round: number; settings: TimerSettings;
  start: () => void; pause: () => void; reset: () => void; skip: () => void; choose: (phase: Phase) => void;
  adjust: (minutes: number) => void; configure: (patch: Partial<TimerSettings>) => void;
};
const TimerContext = createContext<TimerApi | null>(null);
export function useTimer() {
  const api = useContext(TimerContext);
  if (!api) throw new Error('No timer');
  return api;
}

function restore(): Clock | null {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) || 'null');
    if (saved && ['focus', 'short', 'long'].includes(saved.phase) && [saved.left, saved.until, saved.round].every(Number.isFinite)) {
      return { ...saved, started: !!saved.started || saved.until > 0 };
    }
  } catch {}
  return null;
}

// Holds the ticking state in its own provider so only timer widgets re-render every second.
export function TimerProvider({ title, children }: { title: string; children: ReactNode }) {
  const { data, change, notify, setFocusing } = useStudy();
  const settings = data.timer;
  const [clock, setClock] = useState<Clock>({ phase: 'focus', left: settings.focus * 60, until: 0, round: 0, started: false });
  const [now, setNow] = useState(() => Date.now());
  const checkpoint = useRef(0);
  const audio = useRef<AudioContext | null>(null);
  // Nothing is written back until the saved clock has been read, so a development double-mount cannot overwrite it.
  const [loaded, setLoaded] = useState(false);
  const running = clock.until > 0;
  const total = settings[clock.phase] * 60;
  const remaining = running ? Math.max(0, Math.ceil((clock.until - now) / 1000)) : clock.left;

  useEffect(() => {
    const saved = restore();
    if (saved) {
      checkpoint.current = Date.now();
      setClock(saved);
    }
    setLoaded(true);
  }, []);
  useEffect(() => {
    if (loaded) localStorage.setItem(storageKey, JSON.stringify(clock));
  }, [clock, loaded]);

  // Focus time is logged in small increments so a closed tab loses at most half a minute.
  const log = useCallback((state: Clock, end: number) => {
    if (state.phase !== 'focus' || !state.until) return;
    const seconds = Math.floor((Math.min(end, state.until) - checkpoint.current) / 1000);
    if (seconds <= 0) return;
    checkpoint.current += seconds * 1000;
    change(d => { track(d, seconds, 'focus'); });
  }, [change]);

  const chime = useCallback(() => {
    if (!settings.sound) return;
    try {
      const context = audio.current ??= new AudioContext();
      [660, 880, 1046].forEach((frequency, i) => {
        const at = context.currentTime + i * 0.2;
        const tone = context.createOscillator();
        const gain = context.createGain();
        tone.frequency.value = frequency;
        gain.gain.setValueAtTime(0.0001, at);
        gain.gain.exponentialRampToValueAtTime(0.22, at + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.5);
        tone.connect(gain).connect(context.destination);
        tone.start(at);
        tone.stop(at + 0.55);
      });
    } catch {}
  }, [settings.sound]);

  const advance = useCallback((state: Clock, finished: boolean): Clock => {
    const round = finished && state.phase === 'focus' ? state.round + 1 : state.round;
    const phase: Phase = state.phase !== 'focus' ? 'focus' : round > 0 && round % settings.every === 0 && finished ? 'long' : 'short';
    const until = finished && settings.auto ? Date.now() + settings[phase] * 1000 * 60 : 0;
    if (until) checkpoint.current = Date.now();
    return { phase, round: state.phase === 'long' ? 0 : round, left: settings[phase] * 60, until, started: until > 0 };
  }, [settings]);

  const finish = useCallback((state: Clock) => {
    log(state, state.until);
    const next = advance(state, true);
    setClock(next);
    chime();
    const message = state.phase === 'focus' ? `Focus session done! ${phaseNames[next.phase]} ${next.until ? 'started' : 'is next'}.` :
      `Break over. ${next.until ? 'Focus started.' : 'Ready to focus?'}`;
    notify(message);
    if (settings.notify && document.hidden && 'Notification' in window && Notification.permission === 'granted') {
      new Notification('StudyOS', { body: message, icon: '/icon.svg' });
    }
  }, [advance, chime, log, notify, settings.notify]);

  const latest = useRef({ clock, finish, log });
  latest.current = { clock, finish, log };
  useEffect(() => {
    if (!running) return;
    const tick = window.setInterval(() => {
      const { clock: state, finish: complete, log: record } = latest.current;
      const time = Date.now();
      setNow(time);
      if (time >= state.until) complete(state);
      else if (time - checkpoint.current >= 30000) record(state, time);
    }, 400);
    return () => window.clearInterval(tick);
  }, [running]);

  useEffect(() => { setFocusing(running && clock.phase === 'focus'); }, [running, clock.phase, setFocusing]);
  useEffect(() => {
    document.title = running ? `${stamp(remaining)} · ${phaseNames[clock.phase]} · StudyOS` : `${title} · StudyOS`;
  }, [running, remaining, clock.phase, title]);
  useEffect(() => {
    const save = () => latest.current.log(latest.current.clock, Date.now());
    window.addEventListener('pagehide', save);
    return () => window.removeEventListener('pagehide', save);
  }, []);

  const stop = (state: Clock) => {
    log(state, Date.now());
    return { ...state, left: running ? remaining : state.left, until: 0 };
  };
  const api: TimerApi = {
    phase: clock.phase, remaining, total, running, started: clock.started || running, round: clock.round, settings,
    start: () => {
      try {
        audio.current ??= new AudioContext();
        void audio.current.resume();
      } catch {}
      checkpoint.current = Date.now();
      setNow(Date.now());
      setClock(c => ({ ...c, until: Date.now() + Math.max(1, c.left) * 1000, started: true }));
    },
    pause: () => setClock(stop(clock)),
    reset: () => setClock({ ...stop(clock), left: total, started: false }),
    skip: () => setClock(advance(stop(clock), false)),
    choose: phase => setClock({ ...stop(clock), phase, left: settings[phase] * 60, started: false }),
    adjust: minutes => {
      const shift = minutes * 60;
      if (running) setClock(c => ({ ...c, until: Math.max(Date.now() + 60000, c.until + shift * 1000) }));
      else setClock(c => ({ ...c, left: Math.min(240 * 60, Math.max(60, c.left + shift)) }));
    },
    configure: patch => {
      if (!change(d => { Object.assign(d.timer, patch); })) return;
      const length = patch[clock.phase];
      if (length && !running && !clock.started) setClock(c => ({ ...c, left: length * 60 }));
    },
  };
  return <TimerContext.Provider value={api}>{children}</TimerContext.Provider>;
}

function Ring({ value, size = 220 }: { value: number; size?: number }) {
  const radius = size / 2 - 8;
  const length = 2 * Math.PI * radius;
  return <svg className="timer-ring" width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden>
    <circle cx={size / 2} cy={size / 2} r={radius} className="track" />
    <circle cx={size / 2} cy={size / 2} r={radius} className="value" strokeDasharray={length}
      strokeDashoffset={length * (1 - Math.min(1, Math.max(0, value)))} transform={`rotate(-90 ${size / 2} ${size / 2})`} />
  </svg>;
}
// Icon for the timer's start buttons: while the clock runs, the logo's ring spins around the pause bars.
export function PlayPause({ running }: { running: boolean }) {
  return running ? <span className="running-glyph"><Spinner /><Pause /></span> : <Play />;
}
export function TimerMini({ expanded }: { expanded: boolean }) {
  const { show } = useStudy();
  const t = useTimer();
  const label = t.running ? 'Pause' : 'Start timer';
  return <div className="focus-mini" data-phase={t.phase}>
    <button className="row grow" onClick={() => show({ kind: 'timer' })} title="Pomodoro timer" aria-label="Focus timer">
      {t.phase === 'focus' ? <TimerIcon /> : <Coffee />}{expanded && <span>{t.started ? phaseNames[t.phase] : 'Pomodoro'}</span>}</button>
    {expanded && <div className="row spread"><button className="clock" onClick={() => show({ kind: 'timer' })}>{stamp(t.remaining)}</button>
      <button type="button" className="icon-btn play-circle" title={label} aria-label={label} onClick={t.running ? t.pause : t.start}>
        <PlayPause running={t.running} /></button></div>}
  </div>;
}
export function TimerFloat() {
  const { show, popup } = useStudy();
  const t = useTimer();
  if (popup?.kind === 'timer' || !t.started) return null;
  return <div className="timer-float" data-phase={t.phase} role="timer" aria-label={`${phaseNames[t.phase]} ${stamp(t.remaining)}`}>
    <span className="float-ring"><Ring value={1 - t.remaining / t.total} size={38} />{t.phase === 'focus' ? <TimerIcon /> : <Coffee />}</span>
    <button className="float-clock" onClick={() => show({ kind: 'timer' })}><small>{phaseNames[t.phase]}</small><b>{stamp(t.remaining)}</b></button>
    <IconButton label={t.running ? 'Pause' : 'Resume'} icon={t.running ? Pause : Play} onClick={t.running ? t.pause : t.start} />
    <IconButton label="Open timer" icon={Maximize2} onClick={() => show({ kind: 'timer' })} />
  </div>;
}
function Minutes({ label, value, min, max, set }: { label: string; value: number; min: number; max: number; set: (n: number) => void }) {
  const [text, setText] = useState(String(value));
  useEffect(() => setText(String(value)), [value]);
  return <label>{label}<input type="number" inputMode="numeric" min={min} max={max} value={text} onChange={e => {
    setText(e.target.value);
    const n = Number(e.target.value);
    if (Number.isInteger(n) && n >= min && n <= max) set(n);
  }} onBlur={() => setText(String(value))} /></label>;
}
export function TimerDialog() {
  const { data, today, notify } = useStudy();
  const t = useTimer();
  const s = t.settings;
  const cycle = t.round % s.every || (t.round && t.phase === 'long' ? s.every : 0);
  return <Modal title="Pomodoro timer" className="timer-dialog"><div className="stack center-all">
    <div className="segmented">{(['focus', 'short', 'long'] as Phase[]).map(p => <button key={p} className={p === t.phase ? 'selected' : ''}
      onClick={() => t.choose(p)}>{phaseNames[p]}</button>)}</div>
    <div className="ring-wrap" data-phase={t.phase}><Ring value={1 - t.remaining / t.total} />
      <div><div className="big-clock">{stamp(t.remaining)}</div>
        <small className="muted">{t.phase === 'focus' ? `Session ${Math.min(t.round % s.every + 1, s.every)} of ${s.every}` : 'Time to recharge'}</small></div></div>
    <div className="row"><button className="btn" title="Remove 5 minutes" aria-label="Remove 5 minutes" onClick={() => t.adjust(-5)}><Minus />5</button>
      <button className="btn primary start-btn" data-phase={t.phase} onClick={t.running ? t.pause : t.start}>
        <PlayPause running={t.running} />{t.running ? 'Pause' : t.started ? 'Resume' : 'Start'}</button>
      <button className="btn" title="Add 5 minutes" aria-label="Add 5 minutes" onClick={() => t.adjust(5)}><Plus />5</button></div>
    <div className="row"><button className="btn small ghost" onClick={t.reset}><RotateCcw />Reset</button>
      <button className="btn small ghost" onClick={t.skip}><SkipForward />Skip to {t.phase === 'focus' ? 'break' : 'focus'}</button></div>
    <div className="session-dots" aria-label={`${cycle} of ${s.every} sessions before a long break`}>
      {Array.from({ length: s.every }, (_, i) => <i key={i} data-on={i < cycle} />)}</div>
    <small className="muted">Today: {duration(data.log[today]?.focus || 0)} focused · long break after {s.every} sessions</small>
    <details className="timer-settings"><summary>Customize timer</summary>
      <div className="row wrap preset-row">{presets.map(([name, values]) => <button key={name} type="button"
        className={`pill ${values.focus === s.focus && values.short === s.short && values.long === s.long ? 'selected' : ''}`}
        onClick={() => t.configure(values)}>{name}</button>)}</div>
      <div className="pair"><Minutes label="Focus · min" value={s.focus} min={1} max={240} set={focus => t.configure({ focus })} />
        <Minutes label="Short break · min" value={s.short} min={1} max={60} set={short => t.configure({ short })} />
        <Minutes label="Long break · min" value={s.long} min={1} max={120} set={long => t.configure({ long })} />
        <Minutes label="Long break after · sessions" value={s.every} min={2} max={12} set={every => t.configure({ every })} /></div>
      <label className="check"><input type="checkbox" checked={s.auto} onChange={e => t.configure({ auto: e.target.checked })} />Start the next session or break automatically</label>
      <label className="check"><input type="checkbox" checked={s.sound} onChange={e => t.configure({ sound: e.target.checked })} /><Volume2 />Play a chime when time is up</label>
      <label className="check"><input type="checkbox" checked={s.notify} onChange={async e => {
        const on = e.target.checked;
        if (on && 'Notification' in window && Notification.permission !== 'granted' && await Notification.requestPermission() !== 'granted') {
          return notify('Notifications are blocked for this site in your browser settings.');
        }
        t.configure({ notify: on });
      }} /><Bell />Desktop notification when StudyOS is in the background</label>
    </details>
    <small className="muted">The timer keeps running while you move around StudyOS, even after a refresh.</small>
  </div></Modal>;
}
