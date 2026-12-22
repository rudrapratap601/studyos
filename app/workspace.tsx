'use client';

import { createContext, useCallback, useContext, useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js';
import { get, update } from 'idb-keyval';
import { produce } from 'immer';
import { ArrowRight, CloudAlert } from 'lucide-react';
import { blank, dayKey, isSignature, schema, type Config, type Data } from '@/lib/study';
import { sample } from '@/lib/sample';

export type Popup = { kind: 'course' | 'category' | 'task' | 'resource' | 'plan' | 'quiz' | 'attempt' | 'search' | 'timer' | 'note' | 'chapters' | 'order' |
  'subject' | 'examplan' | 'session';
  id?: string; date?: string; lesson?: string; at?: number; course?: string; category?: string; subject?: string };
type Status = 'Local' | 'Synced' | 'Saving' | 'Retry' | 'Conflict';
type Modify = (recipe: (data: Data) => void | Data) => boolean;
// Asked before signing out or switching workspace; resolves false while something is still unsaved.
type Guard = () => Promise<boolean>;
type WorkspaceApi = {
  data: Data; change: Modify; today: string; config: Config; status: Status; route: string[];
  show: (popup?: Popup) => void; popup?: Popup; go: (dest: string) => void; notify: (msg: string) => void;
  call: <T>(params: object) => Promise<T>; email?: string; leave: () => void;
  focusing: boolean; setFocusing: (value: boolean) => void;
  // For stores that live beside the workspace document, such as the DSA records.
  db: SupabaseClient | null; userId?: string; space: string; guard: (check: Guard) => () => void;
  // Picks up a newer saved copy of the workspace, if there is one and nothing here is waiting to be saved.
  pull: () => Promise<void>;
};
const Context = createContext<WorkspaceApi | null>(null);
export function useStudy() {
  const api = useContext(Context);
  if (!api) throw new Error('No workspace');
  return api;
}
export function backup(data: object) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
  const a = document.createElement('a');
  a.download = `StudyOS-${dayKey()}.json`;
  a.href = url;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}
// The StudyOS mark: an "S" whose lower bowl closes into a terracotta progress ring (Study + OS).
export function Mark({ size = 34 }: { size?: number }) {
  const uid = useId().replaceAll(':', '');
  return <svg className="mark" width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden>
    <defs>
      <linearGradient id={`tile${uid}`} x1="0" y1="0" x2="0" y2="64" gradientUnits="userSpaceOnUse"><stop stopColor="#2e2926" /><stop offset="1" stopColor="#161311" /></linearGradient>
      <linearGradient id={`ring${uid}`} x1="22" y1="30" x2="42" y2="52" gradientUnits="userSpaceOnUse"><stop stopColor="#ec9a68" /><stop offset="1" stopColor="#b4532a" /></linearGradient>
      <linearGradient id={`sheen${uid}`} x1="0" y1="0" x2="0" y2="34" gradientUnits="userSpaceOnUse"><stop stopColor="#fff" stopOpacity=".17" /><stop offset="1" stopColor="#fff" stopOpacity="0" /></linearGradient>
    </defs>
    <rect width="64" height="64" rx="18" fill={`url(#tile${uid})`} />
    <rect width="64" height="34" rx="18" fill={`url(#sheen${uid})`} />
    <rect x=".75" y=".75" width="62.5" height="62.5" rx="17.25" stroke="#fff" strokeOpacity=".1" strokeWidth="1.5" />
    <path d="M32 31.8A9.6 9.6 0 1 1 23.86 36.31" stroke={`url(#ring${uid})`} strokeWidth="6.6" strokeLinecap="round" />
    <path d="M40.65 16.19A10.2 10.2 0 1 0 32 31.8" stroke="#faf8f5" strokeWidth="6.6" strokeLinecap="round" />
  </svg>;
}
export function Logo() {
  return <span className="logo"><Mark /><span className="wordmark">Study<b>OS</b></span></span>;
}
// Full-screen loading state: the mark's terracotta ring fills and flows like a progress ring while a sheen sweeps the tile.
export function LogoLoader({ label = 'Opening your workspace' }: { label?: string }) {
  const uid = useId().replaceAll(':', '');
  return <div className="logo-loader" role="status" aria-live="polite">
    <svg className="loader-mark" width="78" height="78" viewBox="0 0 64 64" fill="none" aria-hidden>
      <defs>
        <linearGradient id={`ltile${uid}`} x1="0" y1="0" x2="0" y2="64" gradientUnits="userSpaceOnUse"><stop stopColor="#2e2926" /><stop offset="1" stopColor="#161311" /></linearGradient>
        <linearGradient id={`lring${uid}`} x1="22" y1="30" x2="42" y2="52" gradientUnits="userSpaceOnUse"><stop stopColor="#ec9a68" /><stop offset="1" stopColor="#b4532a" /></linearGradient>
        <linearGradient id={`lsheen${uid}`} x1="0" y1="0" x2="0" y2="34" gradientUnits="userSpaceOnUse"><stop stopColor="#fff" stopOpacity=".17" /><stop offset="1" stopColor="#fff" stopOpacity="0" /></linearGradient>
        <linearGradient id={`lshine${uid}`} x1="0" y1="0" x2="1" y2="0"><stop stopColor="#fff" stopOpacity="0" /><stop offset=".5" stopColor="#fff" stopOpacity=".2" /><stop offset="1" stopColor="#fff" stopOpacity="0" /></linearGradient>
        <clipPath id={`lclip${uid}`}><rect width="64" height="64" rx="18" /></clipPath>
      </defs>
      <rect width="64" height="64" rx="18" fill={`url(#ltile${uid})`} />
      <rect width="64" height="34" rx="18" fill={`url(#lsheen${uid})`} />
      <g clipPath={`url(#lclip${uid})`}><g transform="rotate(18 32 32)"><rect className="loader-shine" x="-46" y="-16" width="26" height="96" fill={`url(#lshine${uid})`} /></g></g>
      <rect x=".75" y=".75" width="62.5" height="62.5" rx="17.25" stroke="#fff" strokeOpacity=".1" strokeWidth="1.5" />
      <path d="M32 31.8A9.6 9.6 0 1 1 23.86 36.31" stroke="#faf8f5" strokeOpacity=".12" strokeWidth="6.6" strokeLinecap="round" />
      <path className="loader-ring" d="M32 31.8A9.6 9.6 0 1 1 23.86 36.31" pathLength={100} stroke={`url(#lring${uid})`} strokeWidth="6.6" strokeLinecap="round" />
      <path d="M40.65 16.19A10.2 10.2 0 1 0 32 31.8" stroke="#faf8f5" strokeWidth="6.6" strokeLinecap="round" />
    </svg>
    <span className="wordmark">Study<b>OS</b></span>
    <small className="loader-label">{label}</small>
  </div>;
}
// Small inline spinner in the same terracotta as the logo's ring, for buttons.
export function Spinner() {
  return <svg className="ring-spinner" width="16" height="16" viewBox="0 0 24 24" aria-hidden>
    <circle cx="12" cy="12" r="8.5" className="track" /><circle cx="12" cy="12" r="8.5" className="arc" pathLength={100} />
  </svg>;
}
function Waiting({ error, reset, label = 'Try again', raw }: { error?: string; reset?: () => void; label?: string; raw?: unknown }) {
  return <main className="welcome"><div className="stack center-all">{error ? <><Logo />
    <p className="error">{error}</p><div className="row wrap center-all"><button className="btn" onClick={reset}>{label}</button>
      {raw !== undefined && <button className="btn" onClick={() => backup(raw as Data)}>Download stored data</button>}</div>
  </> : <LogoLoader />}</div></main>;
}
function Login({ db }: { db: SupabaseClient }) {
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  return <main className="welcome"><form className="card stack login" onSubmit={async e => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setBusy(true);
    try {
      const { error } = await db.auth.signInWithPassword({ email: String(form.get('email')).trim(), password: String(form.get('password')) });
      if (error?.code === 'invalid_credentials') setMessage('Wrong email or password. Check the user in Supabase under Authentication → Users.');
      else if (error?.code === 'email_not_confirmed') setMessage('This email is not confirmed yet. Confirm the user in Supabase, then try again.');
      else if (error) setMessage(`Could not sign in: ${error.message}`);
    } catch { setMessage('Connection failed. Please try again.'); }
    finally { setBusy(false); }
  }}>
    <Logo /><div><h1>Welcome back</h1><p className="muted">Sign in to your private study space.</p></div>
    <label>Email<input type="email" autoComplete="email" name="email" required /></label>
    <label>Password<input type="password" autoComplete="current-password" name="password" required /></label>
    {message && <p className="error" role="alert">{message}</p>}
    <button className="btn primary" disabled={busy}>{busy ? 'Connecting…' : 'Sign in'} <ArrowRight /></button>
    <small className="muted">Invite only · Ask the workspace owner for access. <a className="text-link" href="/">About StudyOS</a></small>
  </form></main>;
}

export default function Workspace({ config, children }: { config: Config; children: ReactNode }) {
  const db = useMemo(() => config.cloud ? createClient(config.url, config.publishable) : null, [config]);
  const [user, setUser] = useState<User | null | undefined>(undefined);
  const [space, setSpace] = useState('');
  useEffect(() => {
    if (!db) {
      setSpace(localStorage.getItem('studyos.mode') === 'mine' ? 'mine' : 'example');
      return;
    }
    const { data } = db.auth.onAuthStateChange((_evt, session) => setUser(session?.user || null));
    return () => data.subscription.unsubscribe();
  }, [db]);
  if (db && user === null) return <Login db={db} />;
  if (!space && !user) return <Waiting />;
  return <Session key={user?.id || space} db={db} config={config} user={user || undefined} space={space} exit={async () => {
    if (db) {
      await db.auth.signOut({ scope: 'local' });
    } else {
      const next = space === 'example' ? 'mine' : 'example';
      localStorage.setItem('studyos.mode', next);
      setSpace(next);
    }
    location.hash = 'dashboard';
  }}>{children}</Session>;
}

type Snapshot = { version: number; data: Data };
type SessionProps = { db: SupabaseClient | null; config: Config; user?: User; space: string; exit: () => void; children: ReactNode };
function Session({ db, config, user, space, exit, children }: SessionProps) {
  const [data, setData] = useState<Data>();
  const [error, setError] = useState('');
  const [status, setStatus] = useState<Status>(db ? 'Synced' : 'Local');
  const [route, setRoute] = useState(['dashboard']);
  const [popup, show] = useState<Popup>();
  const [today, setToday] = useState(dayKey());
  const [focusing, setFocusing] = useState(false);
  const [message, setMessage] = useState('');
  const toastTimeout = useRef(0);
  const notify = useCallback((text: string) => {
    window.clearTimeout(toastTimeout.current);
    setMessage(text);
    toastTimeout.current = window.setTimeout(() => setMessage(''), 3500);
  }, []);
  const localKey = 'studyos.v1.' + space;
  const state = useRef<{ current?: Data; saved?: Data; version: number; conflict: boolean; saving: boolean }>({ version: 0, conflict: false, saving: false });
  const timer = useRef(0);
  const closed = useRef(false);
  const raw = useRef<unknown>(undefined);
  const guards = useRef(new Set<Guard>());
  const guard = useCallback((check: Guard) => {
    guards.current.add(check);
    return () => { guards.current.delete(check); };
  }, []);

  const read = useCallback(async (initial: boolean) => {
    const copy = state.current;
    if (!initial && (copy.saving || copy.current !== copy.saved || !copy.current)) return;
    const before = copy.version;
    let record: Snapshot | undefined;
    if (db && user) {
      if (initial) {
        const member = await db.from('study_members').select('user_id').eq('user_id', user.id).maybeSingle();
        if (member.error || !member.data) throw new Error('Membership required. Check your connection, database setup and invitation.');
      }
      const r = await db.from('study_workspaces').select('data,version').eq('user_id', user.id).gt('version', before).maybeSingle();
      if (r.error) throw new Error('Cannot load cloud data. Check the Supabase project status.');
      if (r.data) record = r.data as Snapshot;
      else if (initial) record = { version: 0, data: blank(user.email?.split('@')[0] || 'Learner') };
    } else {
      if (initial) await update(localKey, old => old ?? { version: 1, data: space === 'example' ? sample() : blank() });
      record = await get<Snapshot>(localKey);
    }
    if (closed.current || copy.version !== before || copy.saved !== copy.current || copy.saving) return;
    if (record && (initial || record.version > before)) {
      const parsed = schema.safeParse(record.data);
      if (!parsed.success) {
        raw.current = record.data;
        throw new Error('Stored workspace data failed validation. It was not overwritten. Download it before making changes.');
      }
      copy.current = copy.saved = parsed.data;
      copy.version = record.version;
      setData(parsed.data);
    }
    setStatus(db ? 'Synced' : 'Local');
  }, [db, user?.id, localKey, space]);

  const flush = useCallback(async function save() {
    const copy = state.current;
    if (copy.saving || copy.conflict || !copy.current || copy.saved === copy.current || closed.current) return;
    copy.saving = true;
    setStatus('Saving');
    const next = { data: copy.current, version: copy.version + 1 };
    let clash = false;
    try {
      if (db && user) {
        const table = db.from('study_workspaces');
        const write = copy.version ? table.update(next).eq('user_id', user.id).eq('version', copy.version)
          : table.insert({ ...next, user_id: user.id });
        const result = await write.select('version').maybeSingle();
        if (result.error && result.error.code !== '23505') throw result.error;
        clash = !result.data;
      } else {
        await update<Snapshot>(localKey, old => {
          if (old && old.version !== copy.version) { clash = true; return old; }
          return next;
        });
      }
      if (clash) {
        copy.conflict = true;
        setStatus('Conflict');
        return;
      }
      copy.version = next.version;
      copy.saved = next.data;
      setStatus(db ? 'Synced' : 'Local');
      if (copy.current !== copy.saved) timer.current = window.setTimeout(save, db ? 400 : 5);
    } catch { setStatus('Retry'); }
    finally { copy.saving = false; }
  }, [db, localKey, user?.id]);

  const change = useCallback<Modify>((recipe) => {
    const copy = state.current;
    if (!copy.current) return false;
    const next = produce(copy.current, recipe);
    if (next === copy.current) return true;
    // Every persisted snapshot must remain loadable, so an invalid edit is rejected before it is applied.
    const checked = schema.safeParse(next);
    if (!checked.success) {
      const issue = checked.error.issues[0];
      notify(`Not saved: check ${issue.path.filter(p => typeof p === 'string').at(-1) || 'this value'} (${issue.message.toLowerCase()}).`);
      return false;
    }
    copy.current = next;
    setData(next);
    if (copy.conflict) return true;
    setStatus('Saving');
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(flush, db ? 1200 : 5);
    return true;
  }, [flush, db, notify]);

  useEffect(() => {
    closed.current = false;
    const navigate = () => {
      show(undefined);
      setRoute((location.hash.slice(1) || 'dashboard').split('/'));
      window.scrollTo(0, 0);
    };
    navigate();
    void read(true).catch(e => setError(e?.message || 'Unable to open this workspace.'));
    const refresh = () => {
      setToday(dayKey());
      if (document.hidden) void flush();
      else void read(false).catch(() => setStatus('Retry'));
    };
    const protect = (e: BeforeUnloadEvent) => {
      if (state.current.current === state.current.saved) return;
      void flush();
      e.preventDefault();
      e.returnValue = true;
    };
    const interval = window.setInterval(refresh, 45000);
    window.addEventListener('hashchange', navigate);
    window.addEventListener('beforeunload', protect);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      closed.current = true;
      window.removeEventListener('hashchange', navigate);
      window.removeEventListener('beforeunload', protect);
      document.removeEventListener('visibilitychange', refresh);
      window.clearInterval(interval);
      window.clearTimeout(timer.current);
      window.clearTimeout(toastTimeout.current);
    };
  }, [read, flush]);

  const theme = data?.theme;
  const accent = data?.accent;
  useEffect(() => {
    if (!theme) return;
    const q = window.matchMedia('(prefers-color-scheme: dark)');
    const root = document.documentElement;
    const paint = () => {
      root.dataset.theme = theme === 'system' ? (q.matches ? 'dark' : 'light') : theme;
      const custom = accent && !isSignature(accent) ? accent : '';
      if (custom) {
        root.dataset.accent = 'custom';
        root.style.setProperty('--accent-custom', custom);
      } else {
        delete root.dataset.accent;
        root.style.removeProperty('--accent-custom');
      }
      try {
        localStorage.setItem('studyos.theme', theme);
        localStorage.setItem('studyos.accent', custom);
      } catch {}
    };
    paint();
    q.addEventListener('change', paint);
    return () => q.removeEventListener('change', paint);
  }, [theme, accent]);

  const go = useCallback((dest: string) => { show(undefined); location.hash = dest; }, []);
  const pull = useCallback(() => read(false).catch(() => {}), [read]);
  const call = useCallback(async <T,>(params: object): Promise<T> => {
    const token = db ? (await db.auth.getSession()).data.session?.access_token : undefined;
    const res = await fetch('/api/study', {
      method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify(params),
    });
    const result = await res.json();
    if (!res.ok) throw new Error(result.message || 'Connection failed.');
    return result;
  }, [db]);
  if (!data) return <Waiting error={error} raw={raw.current} label={db ? 'Sign out' : 'Reload'} reset={() => db ? exit() : location.reload()} />;
  const leave = async () => {
    await flush();
    const clear = await Promise.all([...guards.current].map(check => check().catch(() => false)));
    if (state.current.current !== state.current.saved || clear.includes(false)) return notify('Wait for your changes to save or export a backup first.');
    exit();
  };
  return <Context.Provider value={{ data, change, today, route, config, show, popup, go, notify, call, leave,
    status, focusing, setFocusing, email: user?.email, db, userId: user?.id, space, guard, pull }}>
    {children}
    {message && <div className="toast" role="status">{message}</div>}
    {(status === 'Retry' || status === 'Conflict') && <div className="sync-alert" role="alert"><CloudAlert />
      {status === 'Retry' ? <><span>Sync failed. Keep this tab open.</span><button className="btn" onClick={() => {
        if (state.current.current !== state.current.saved) void flush();
        else void read(false).catch(() => setStatus('Retry'));
      }}>Retry</button></> : <><span>Updated elsewhere. Export your edits before loading the saved version.</span>
      <button className="btn" onClick={() => {
        if (confirm('Discard edits in this tab and reload the saved version?')) {
          state.current.current = state.current.saved;
          location.reload();
        }
      }}>Reload</button></>}
      <button className="btn" onClick={() => backup(data)}>Export</button>
    </div>}
  </Context.Provider>;
}
