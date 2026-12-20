'use client';

// The mistake notebook: what went wrong, the right idea, and how to catch it next time.
import { useMemo, useState } from 'react';
import { Check, Layers, Pencil, Plus, Repeat2, TriangleAlert } from 'lucide-react';
import { mistakeKinds } from '@/lib/dsa';
import { cardFrom, mistakeCard } from '@/lib/dsa-cards';
import { includes } from '@/lib/study';
import { useStudy } from '../workspace';
import { Empty, Filter, IconButton } from '../ui';
import type { DsaDialog } from './forms';
import { Choice, fmtDay, plural } from './kit';
import { useDsa } from './store';

export function Mistakes({ open }: { open: (dialog: DsaDialog) => void }) {
  const { dsa, change } = useDsa();
  const { today, notify } = useStudy();
  const [q, setQ] = useState('');
  const [kind, setKind] = useState('');
  const [show, setShow] = useState<'Open' | 'Fixed' | 'All'>('Open');
  const all = useMemo(() => Object.values(dsa.mistakes).sort((a, b) => b.date.localeCompare(a.date) || b.created - a.created), [dsa.mistakes]);
  const rows = all.filter(m => (show === 'All' || (show === 'Fixed') === m.resolved) && (!kind || m.kind === kind) &&
    includes(q, m.title, m.what, m.fix, m.avoid, m.kind, ...m.topics, dsa.problems[m.problem]?.title));
  const pending = all.filter(m => !m.resolved);
  // Repeats weigh more: a slip made three times counts three times.
  const weigh = (pick: (m: (typeof all)[number]) => string[]) => {
    const counts = new Map<string, number>();
    for (const m of pending) for (const key of pick(m)) counts.set(key, (counts.get(key) || 0) + m.count);
    return [...counts].sort((a, b) => b[1] - a[1]).slice(0, 6);
  };
  const kinds = weigh(m => [m.kind]);
  const topics = weigh(m => m.topics);
  const peak = Math.max(1, ...kinds.map(([, n]) => n), ...topics.map(([, n]) => n));
  if (!all.length) return <section className="card"><Empty icon={TriangleAlert} title="No mistakes written down yet"
    text="When an attempt goes wrong, note what happened, the right idea and how you would catch it next time. Rereading these before a contest is worth more than ten new problems.">
    <button className="btn primary" onClick={() => open({ kind: 'mistake' })}><Plus />Add a mistake</button></Empty></section>;
  return <div className="mistake-layout">
    <div className="min-w-0">
      <div className="toolbar"><Filter value={q} set={setQ} placeholder="Search mistakes" />
        <select aria-label="Type of mistake" value={kind} onChange={e => setKind(e.target.value)}><option value="">All types</option>
          {mistakeKinds.filter(k => all.some(m => m.kind === k)).map(k => <option key={k}>{k}</option>)}</select>
        <Choice label="Show" value={show} options={['Open', 'Fixed', 'All'] as const} onChange={setShow} /></div>
      <div className="stack">
        {rows.map(m => {
          const p = dsa.problems[m.problem];
          const flashcard = cardFrom(dsa, `mistake:${m.id}`);
          return <article key={m.id} className="card pad mistake-card" data-fixed={m.resolved}>
            <div className="row spread wrap"><div className="row wrap"><span className="pill kind">{m.kind}</span>
              {m.count > 1 && <span className="pill hard">{m.count} times</span>}{m.topics.map(t => <span key={t} className="pill">{t}</span>)}</div>
              <small className="muted">{fmtDay(m.date, today)}</small></div>
            <h2>{m.title}</h2>
            {p && <a className="text-link" href={`#dsa/problems/${p.id}`}>{p.title}</a>}
            {([['What happened', m.what], ['The right idea', m.fix], ['Catch it next time', m.avoid]] as const).map(([label, text]) => text.trim() &&
              <p key={label} className="prose-text"><small className="eyebrow">{label}</small>{text}</p>)}
            <div className="row wrap mistake-actions">
              <button className={`btn small ${m.resolved ? 'complete' : ''}`} aria-pressed={m.resolved} onClick={() => change(d => {
                Object.assign(d.mistakes[m.id], { resolved: !m.resolved, updated: Date.now() });
              })}><Check />{m.resolved ? 'Fixed' : 'Mark as fixed'}</button>
              <button className="btn small" onClick={() => {
                if (change(d => { Object.assign(d.mistakes[m.id], { count: Math.min(999, m.count + 1), date: today, resolved: false, updated: Date.now() }); })) notify('Counted. Worth a closer look.');
              }}><Repeat2 />It happened again</button>
              <button className="btn small" title="A card that asks for the right idea and how to catch this"
                onClick={() => open(flashcard ? { kind: 'card', id: flashcard.id } : { kind: 'card', preset: mistakeCard(m) })}><Layers />{flashcard ? 'Its flashcard' : 'Make a flashcard'}</button>
              <span className="grow" /><IconButton icon={Pencil} label={`Edit ${m.title}`} onClick={() => open({ kind: 'mistake', id: m.id })} />
            </div>
          </article>;
        })}
        {!rows.length && <section className="card"><Empty icon={Check} title={show === 'Open' && !q && !kind ? 'No open mistakes' : 'Nothing matches'}
          text={show === 'Open' && !q && !kind ? 'Everything you wrote down is marked as fixed.' : 'Try another search or type.'} /></section>}
      </div>
    </div>
    <aside className="stack">
      <section className="card pad stack"><div><h2>Where you slip</h2><small className="muted">{plural(pending.length, 'open mistake')} · repeats count more</small></div>
        {kinds.map(([name, n]) => <button key={name} className="slip-bar" aria-pressed={kind === name} onClick={() => setKind(kind === name ? '' : name)}>
          <span className="row spread"><span className="cut">{name}</span><b>{n}</b></span><i style={{ width: `${100 * n / peak}%` }} /></button>)}
        {!kinds.length && <small className="muted">Nothing open. Keep it that way.</small>}
      </section>
      {topics.length > 0 && <section className="card pad stack"><h2>By topic</h2>
        {topics.map(([name, n]) => <button key={name} className="slip-bar" onClick={() => setQ(name)}>
          <span className="row spread"><span className="cut">{name}</span><b>{n}</b></span><i style={{ width: `${100 * n / peak}%` }} /></button>)}
      </section>}
    </aside>
  </div>;
}
// Used by the tab bar.
export const openMistakes = (mistakes: Record<string, { resolved: boolean }>) => Object.values(mistakes).filter(m => !m.resolved).length;
