'use client';

// The practice stopwatch: one clock, tied to the problem being solved. It runs on wall-clock time,
// so it keeps counting through page changes, a refresh, or while the problem is open in another tab.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Pause, Play } from 'lucide-react';
import { stamp, track } from '@/lib/study';
import { useStudy } from '../workspace';
import { IconButton } from '../ui';

export type Watch = { problem: string; title: string; began: number; banked: number };
type WatchApi = { watch: Watch | null; start: (problem: string, title: string) => void; pause: () => void; clear: () => void };
// A forgotten stopwatch stops itself here, so a night away never becomes ten hours of practice.
const limit = 3 * 3600;
const WatchContext = createContext<WatchApi | null>(null);
export function useStopwatch() {
  const api = useContext(WatchContext);
  if (!api) throw new Error('No stopwatch');
  return api;
}
export const elapsed = (watch: Watch | null, now = Date.now()) => !watch ? 0 :
  watch.banked + (watch.began ? Math.min(limit, Math.max(0, Math.floor((now - watch.began) / 1000))) : 0);
// Seconds on the clock, re-rendering once a second while it runs.
export function useElapsed(watch: Watch | null) {
  const [, tick] = useState(0);
  const running = !!watch?.began;
  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => tick(n => n + 1), 1000);
    return () => window.clearInterval(timer);
  }, [running]);
  return elapsed(watch);
}

export function StopwatchProvider({ children }: { children: ReactNode }) {
  const { space, change, focusing, notify } = useStudy();
  const key = `studyos.dsa.watch.${space}`;
  const [watch, setWatch] = useState<Watch | null>(null);
  const checkpoint = useRef(0);
  const live = useRef({ watch, focusing });
  live.current = { watch, focusing };

  const store = useCallback((next: Watch | null) => {
    live.current.watch = next;
    setWatch(next);
    try {
      if (next) localStorage.setItem(key, JSON.stringify(next));
      else localStorage.removeItem(key);
    } catch {}
  }, [key]);
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(key) || 'null');
      if (saved && typeof saved.problem === 'string' && typeof saved.title === 'string' && [saved.began, saved.banked].every(Number.isFinite)) {
        checkpoint.current = Date.now();
        live.current.watch = saved;
        setWatch(saved);
      }
    } catch {}
  }, [key]);

  // Practice time joins the day's study time in small steps, like the focus timer. Time during a focus session is not counted twice.
  const log = useCallback((all = false) => {
    const { watch: current, focusing: duringFocus } = live.current;
    if (!current?.began) return;
    const now = Date.now();
    const gap = Math.floor((now - checkpoint.current) / 1000);
    if (gap <= 0 || (!all && gap < 60)) return;
    checkpoint.current = now;
    // A long gap means the computer slept; only a few minutes of it count.
    change(d => { track(d, Math.min(gap, 300), 'practice', duringFocus); });
  }, [change]);
  const running = !!watch?.began;
  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => {
      const current = live.current.watch;
      log();
      if (current?.began && Date.now() - current.began >= limit * 1000) {
        store({ ...current, banked: elapsed(current), began: 0 });
        notify('Stopwatch paused after 3 hours.');
      }
    }, 10000);
    return () => window.clearInterval(timer);
  }, [running, log, store, notify]);
  useEffect(() => {
    const save = () => log(true);
    window.addEventListener('pagehide', save);
    return () => window.removeEventListener('pagehide', save);
  }, [log]);

  const api = useMemo<WatchApi>(() => ({
    watch,
    start: (problem, title) => {
      const current = live.current.watch;
      if (current?.began && current.problem === problem) return;
      log(true);
      checkpoint.current = Date.now();
      store(current?.problem === problem ? { ...current, title, began: Date.now() } : { problem, title, began: Date.now(), banked: 0 });
    },
    pause: () => {
      const current = live.current.watch;
      if (!current?.began) return;
      log(true);
      store({ ...current, banked: elapsed(current), began: 0 });
    },
    clear: () => {
      log(true);
      store(null);
    },
  }), [watch, log, store]);
  return <WatchContext.Provider value={api}>{children}</WatchContext.Provider>;
}

// Follows you around StudyOS while a problem is on the clock.
export function WatchFloat() {
  const { route, go } = useStudy();
  const { watch, pause, start } = useStopwatch();
  const time = useElapsed(watch);
  if (!watch || (!watch.began && !watch.banked)) return null;
  // Where the stopwatch card itself is on screen, the floating copy stays away.
  const visible = route[0] === 'dsa' && ((route[1] === 'problems' && route[2] === watch.problem) || (route[1] === 'revision' && route[2] === 'session') ||
    route[1] === 'practice');
  if (visible) return null;
  return <div className="watch-float" role="timer" aria-label={`Stopwatch for ${watch.title}: ${stamp(time)}`} data-running={!!watch.began}>
    <button className="float-clock" title="Open this problem" onClick={() => go(`dsa/problems/${watch.problem}`)}>
      <small className="cut">{watch.title}</small><b>{stamp(time)}</b></button>
    <IconButton label={watch.began ? 'Pause stopwatch' : 'Resume stopwatch'} icon={watch.began ? Pause : Play}
      onClick={() => watch.began ? pause() : start(watch.problem, watch.title)} />
  </div>;
}
