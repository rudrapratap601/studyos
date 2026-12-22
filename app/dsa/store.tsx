'use client';

// Loads and saves the records kept one row each: the DSA system's, and college subjects.
// A change writes only the records it touched.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { get, update } from 'idb-keyval';
import { produce } from 'immer';
import { CloudAlert } from 'lucide-react';
import {
  activeDsaDays, check, diff, dueCards, dueProblems, editSettings, emptyDsa, exportDsa, fromRows, importLegacy, settingsOf, syncPlanner,
  type Dsa, type Row, type RowKey,
} from '@/lib/dsa';
import { backup, useStudy } from '../workspace';
import { StopwatchProvider } from './stopwatch';

// missing: the signed-in member's database does not have the records table yet.
type Phase = 'loading' | 'ready' | 'missing' | 'error';
type Sync = 'Local' | 'Synced' | 'Saving' | 'Retry';
type Store = { load: () => Promise<Row[]>; push: (upserts: Row[], deletes: RowKey[]) => Promise<void>; probe?: () => Promise<string> };
type DsaApi = {
  dsa: Dsa; phase: Phase; sync: Sync; fault: string; skipped: number;
  change: (recipe: (d: Dsa) => void) => boolean; replace: (next: Dsa) => boolean; reload: () => void;
};
class MissingTable extends Error {}
const table = 'study_records';
const pageSize = 1000;

function cloudStore(db: SupabaseClient, user: string): Store {
  return {
    async load() {
      const rows: Row[] = [];
      for (let from = 0; ; from += pageSize) {
        const page = await db.from(table).select('kind,id,data').eq('user_id', user).order('kind').order('id').range(from, from + pageSize - 1);
        if (page.error) {
          if (page.error.code === 'PGRST205' || page.error.code === '42P01') throw new MissingTable();
          throw new Error('Cannot load your records. Check your connection and the Supabase project status.');
        }
        rows.push(...page.data as Row[]);
        if (page.data.length < pageSize) return rows;
      }
    },
    async push(upserts, deletes) {
      // Batches stay well under the request size limit even when records carry long code or notes.
      let batch: Row[] = [], size = 0;
      const send = async () => {
        if (!batch.length) return;
        const { error } = await db.from(table).upsert(batch.map(row => ({ user_id: user, kind: row.kind, id: row.id, data: row.data })),
          { onConflict: 'user_id,kind,id' });
        if (error) throw error;
        batch = [];
        size = 0;
      };
      for (const row of upserts) {
        const length = JSON.stringify(row.data).length;
        if (batch.length >= 200 || size + length > 1_500_000) await send();
        batch.push(row);
        size += length;
      }
      await send();
      const kinds = new Map<string, string[]>();
      for (const row of deletes) kinds.set(row.kind, [...(kinds.get(row.kind) ?? []), row.id]);
      for (const [kind, ids] of kinds) for (let i = 0; i < ids.length; i += 100) {
        const { error } = await db.from(table).delete().eq('user_id', user).eq('kind', kind).in('id', ids.slice(i, i + 100));
        if (error) throw error;
      }
    },
    // A cheap fingerprint of the stored records: how many there are and when one last changed.
    async probe() {
      const latest = await db.from(table).select('updated_at', { count: 'exact' }).eq('user_id', user).order('updated_at', { ascending: false }).limit(1);
      if (latest.error) throw latest.error;
      return `${latest.count}:${latest.data[0]?.updated_at ?? ''}`;
    },
  };
}
function localStore(name: string): Store {
  const slot = (row: RowKey) => `${row.kind}/${row.id}`;
  return {
    load: async () => (await get<Row[]>(name)) ?? [],
    push: (upserts, deletes) => update<Row[]>(name, old => {
      const rows = new Map((old ?? []).map(row => [slot(row), row]));
      deletes.forEach(row => rows.delete(slot(row)));
      upserts.forEach(row => rows.set(slot(row), row));
      return [...rows.values()];
    }),
  };
}

const Context = createContext<DsaApi | null>(null);
export function useDsa() {
  const api = useContext(Context);
  if (!api) throw new Error('No DSA store');
  return api;
}
// What the dashboard and the streak need. Until the new store is available they come from the old tracker's list.
export function useDsaSummary() {
  const { data, today } = useStudy();
  const { dsa, phase } = useDsa();
  return useMemo(() => {
    if (phase !== 'ready') {
      return { days: new Set<string>(), solved: data.problems.map(p => p.solved).filter(Boolean), cards: 0,
        due: data.problems.filter(p => p.review && p.review <= today && p.status !== 'Solved').map(p => ({ id: p.id, title: p.title, difficulty: p.difficulty })) };
    }
    return { days: activeDsaDays(dsa), solved: Object.values(dsa.problems).map(p => p.solved).filter(Boolean), cards: dueCards(dsa, today).length,
      due: dueProblems(dsa, today).map(p => ({ id: p.id, title: p.title, difficulty: p.difficulty })) };
  }, [dsa, phase, data.problems, today]);
}

export function DsaProvider({ children }: { children: ReactNode }) {
  const { db, userId, space, data, change: changeWorkspace, today, notify, guard, pull } = useStudy();
  const store = useMemo(() => db && userId ? cloudStore(db, userId) : localStore(`studyos.dsa.v1.${space}`), [db, userId, space]);
  const idle: Sync = db ? 'Synced' : 'Local';
  const first = useMemo(emptyDsa, []);
  const [dsa, setDsa] = useState(first);
  const [phase, setPhase] = useState<Phase>('loading');
  const [sync, setSync] = useState<Sync>(idle);
  const [fault, setFault] = useState('');
  const [skipped, setSkipped] = useState(0);
  const [woken, wake] = useState(0);
  // `missed`: the tab was looked at again while a change of its own was still on its way out, so the look for changes made elsewhere
  // was put off. Until that look has happened the records may be behind, and nothing is derived from them for the planner.
  // `checking`: a look for such changes is under way.
  const box = useRef({ current: first, saved: first, phase: 'loading' as Phase, saving: false, loading: false, closed: false, failures: 0, signature: '', timer: 0,
    missed: false, checking: false });
  const behind = () => box.current.missed || box.current.loading || box.current.checking;
  const catchUp = useRef(() => {});
  const latest = useRef({ legacy: data.problems, today, tasks: data.tasks });
  latest.current = { legacy: data.problems, today, tasks: data.tasks };

  const flush = useCallback(async function save() {
    const b = box.current;
    window.clearTimeout(b.timer);
    if (b.saving || b.closed || b.phase !== 'ready' || b.saved === b.current) return;
    b.saving = true;
    setSync('Saving');
    const target = b.current;
    try {
      const { upserts, deletes } = diff(b.saved, target);
      await store.push(upserts, deletes);
      b.saved = target;
      b.failures = 0;
      if (b.current === target) setSync(idle);
      // The fingerprint is taken afresh, unless a look for other devices' changes was put off: that look takes its own.
      if (!b.missed && store.probe) b.signature = await store.probe().catch(() => '');
    } catch {
      b.failures++;
      setSync('Retry');
    } finally {
      b.saving = false;
      // Changes made while saving go out next; after a failure the wait grows up to a minute.
      if (!b.closed && b.current !== b.saved) b.timer = window.setTimeout(save, b.failures ? Math.min(60000, 4000 * 2 ** (b.failures - 1)) : 300);
      // With everything written, the look that was put off happens now.
      else if (!b.closed && b.missed) catchUp.current();
    }
  }, [store, idle]);

  const commit = useCallback((next: Dsa) => {
    const b = box.current;
    b.current = next;
    setDsa(next);
    setSync('Saving');
    window.clearTimeout(b.timer);
    b.timer = window.setTimeout(flush, db ? 800 : 5);
  }, [flush, db]);
  const accept = useCallback((next: Dsa) => {
    const b = box.current;
    if (b.phase !== 'ready') {
      notify('Your records are not available yet.');
      return false;
    }
    if (next === b.current) return true;
    // Every stored record must stay loadable, so an invalid edit is rejected before it is applied.
    const checked = check(b.current, next);
    if (checked.error !== undefined) {
      notify(`Not saved: ${checked.error}.`);
      return false;
    }
    commit(checked.dsa);
    return true;
  }, [commit, notify]);
  const change = useCallback((recipe: (d: Dsa) => void) => accept(produce(box.current.current, recipe)), [accept]);

  const load = useCallback(async (initial: boolean) => {
    const b = box.current;
    const busy = () => !initial && (b.saving || b.current !== b.saved);
    if (b.loading) return;
    // A change of this tab's own is on its way out: what was read could not be merged with it, so the look happens again once it is written.
    if (busy()) return void (b.missed = true);
    b.loading = true;
    try {
      const rows = await store.load();
      if (b.closed) return;
      if (busy()) return void (b.missed = true);
      const loaded = fromRows(rows);
      let next = loaded.dsa;
      let lost = 0;
      // First time in this workspace: bring over the old tracker's problems (or fill the demo), and remember that it was done.
      if (!settingsOf(next).legacy) {
        const now = Date.now();
        // The demo workspace gets example content; it is fetched only there.
        const demo = !db && space === 'example' && !rows.length ? (await import('@/lib/dsa-sample')).demoDsa : null;
        const prepared = demo ? demo(latest.current.legacy, latest.current.today) : produce(next, d => {
          lost = importLegacy(d, latest.current.legacy, now).failed;
          editSettings(d).legacy = now;
        });
        const checked = check(next, prepared);
        if (checked.error === undefined) next = checked.dsa;
        else lost = latest.current.legacy.length;
      }
      b.saved = loaded.dsa;
      b.current = next;
      b.phase = 'ready';
      setDsa(next);
      setSkipped(loaded.skipped);
      setPhase('ready');
      setFault(lost ? `${lost} problem${lost === 1 ? '' : 's'} from the old tracker could not be brought over. They are still in your backup export.` : '');
      if (store.probe) b.signature = await store.probe().catch(() => '');
      if (next !== loaded.dsa) void flush();
      else setSync(idle);
      // The planner blocks are worked out again now that the look is over.
      wake(n => n + 1);
    } catch (error) {
      // A failed background refresh keeps the records already on screen.
      if (b.closed || (!initial && b.phase === 'ready')) return;
      b.phase = error instanceof MissingTable ? 'missing' : 'error';
      setPhase(b.phase);
      setFault(error instanceof MissingTable ? '' : (error as Error).message || 'Cannot load your records.');
    } finally {
      b.loading = false;
    }
  }, [store, db, space, flush, idle]);
  catchUp.current = () => {
    box.current.missed = false;
    void load(false);
  };

  useEffect(() => {
    const b = box.current;
    b.closed = false;
    void load(true);
    const refresh = () => {
      if (document.hidden) return void flush();
      wake(n => n + 1);
      if (b.phase === 'error') return void load(true);
      if (b.phase !== 'ready' || !store.probe || b.loading || b.checking) return;
      if (b.saving || b.current !== b.saved) return void (b.missed = true);
      // Another device or tab may have written since the last look.
      b.checking = true;
      store.probe().then(signature => signature !== b.signature ? load(false) : undefined).catch(() => {}).finally(() => {
        b.checking = false;
        wake(n => n + 1);
      });
    };
    const protect = (event: BeforeUnloadEvent) => {
      if (b.current === b.saved) return;
      void flush();
      event.preventDefault();
      event.returnValue = true;
    };
    const interval = window.setInterval(refresh, 60000);
    document.addEventListener('visibilitychange', refresh);
    window.addEventListener('online', refresh);
    window.addEventListener('beforeunload', protect);
    const release = guard(async () => {
      await flush();
      return b.current === b.saved;
    });
    return () => {
      b.closed = true;
      window.clearInterval(interval);
      window.clearTimeout(b.timer);
      document.removeEventListener('visibilitychange', refresh);
      window.removeEventListener('online', refresh);
      window.removeEventListener('beforeunload', protect);
      release();
    };
  }, [load, flush, store, guard]);

  // Reviews show in the study planner as one block per day. Only the tab being looked at writes them, and it first
  // picks up the latest saved workspace: another tab or device may have written the same blocks already.
  const settings = settingsOf(dsa);
  useEffect(() => {
    // While a look for other devices' changes is under way or owed, the records may be behind: nothing is written from them.
    if (phase !== 'ready' || document.hidden || behind()) return;
    const problems = Object.values(dsa.problems);
    if (!syncPlanner(data.tasks, problems, today, settings)) return;
    let stale = false;
    void pull().then(() => {
      if (stale || behind()) return;
      const tasks = syncPlanner(latest.current.tasks, problems, today, settings);
      if (tasks) changeWorkspace(d => { d.tasks = tasks; });
    });
    return () => { stale = true; };
  }, [phase, dsa.problems, data.tasks, today, settings.planner, settings.reviewMinutes, changeWorkspace, pull, woken]);

  const api = useMemo<DsaApi>(() => ({ dsa, phase, sync, fault, skipped, change, replace: accept, reload: () => {
    box.current.phase = 'loading';
    setPhase('loading');
    void load(true);
  } }), [dsa, phase, sync, fault, skipped, change, accept, load]);
  return <Context.Provider value={api}>
    <StopwatchProvider>{children}</StopwatchProvider>
    {sync === 'Retry' && <div className="sync-alert second" role="alert"><CloudAlert />
      <span>Some changes are not saved yet. Keep this tab open.</span>
      <button className="btn" onClick={() => void flush()}>Retry</button>
      <button className="btn" onClick={() => backup({ ...data, dsa: exportDsa(box.current.current) })}>Export</button>
    </div>}
  </Context.Provider>;
}
