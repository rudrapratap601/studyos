'use client';

// The DSA section. Loaded on demand, so the rest of StudyOS does not carry its code.
import { useEffect, useState, type ReactNode } from 'react';
import { format } from 'date-fns';
import { Check, CirclePlay, CloudAlert, CodeXml, Copy, Database, ExternalLink, NotebookPen, Plus, RotateCcw, Settings2, TriangleAlert, type LucideIcon } from 'lucide-react';
import { defaultIntervals, dueProblems, editSettings, settingsOf, type Settings } from '@/lib/dsa';
import { recordsSql } from '@/lib/dsa-sql';
import { Spinner, useStudy } from '../workspace';
import { Empty, Header } from '../ui';
import { LanguageSelect } from './code';
import { DialogHost, ProblemDialog, type DsaDialog } from './forms';
import { plural } from './kit';
import { Mistakes, openMistakes } from './mistakes';
import { NewNote, Notebook, type BookState } from './notebook';
import { ProblemPage } from './problem';
import { ProblemList, firstList, type ListState } from './problems';
import { RevisionQueue, RevisionSession } from './revision';
import { useDsa } from './store';
import './dsa.css';

const tabs: { key: string; name: string; icon: LucideIcon; title: string; about: string }[] = [
  { key: 'problems', name: 'Problems', icon: CodeXml, title: 'DSA tracker', about: 'Every problem with its solutions, attempts and review dates.' },
  { key: 'revision', name: 'Revision', icon: RotateCcw, title: 'Revision', about: 'Solved problems come back on a schedule, so they stay solved.' },
  { key: 'notebook', name: 'Notebook', icon: NotebookPen, title: 'DSA notebook', about: 'Concepts, patterns and write-ups, linked to your problems.' },
  { key: 'mistakes', name: 'Mistakes', icon: TriangleAlert, title: 'Mistake notebook', about: 'What went wrong, the right idea, and how to catch it next time.' },
  { key: 'settings', name: 'Settings', icon: Settings2, title: 'DSA settings', about: 'How revision is scheduled and where it shows up.' },
];

// Shown to a signed-in member whose database predates the DSA system.
function Setup({ tried, check }: { tried: boolean; check: () => void }) {
  const { config } = useStudy();
  const [copied, setCopied] = useState(false);
  const project = config.url.match(/^https:\/\/([a-z0-9]+)\.supabase\.co/)?.[1];
  return <div className="page"><Header title="DSA tracker" subtitle="One quick database update, and the new tracker is ready." />
    <section className="card pad stack setup-card">
      <div className="row"><span className="badge-icon"><Database /></span><div><h2>Add one table to your Supabase project</h2>
        <small className="muted">About a minute. Nothing you have saved is changed.</small></div></div>
      <p className="muted">The new tracker keeps every problem, attempt and note as its own record, so saving one never re-uploads the rest.
        That needs one new table. Your existing problems are safe and will show up here as soon as it exists.</p>
      <ol className="setup-steps">
        <li><span><b>Copy the SQL</b><small className="muted">It only adds a table called study_records, private to you like the rest of your workspace.</small></span>
          <button className="btn" onClick={async () => {
            try {
              await navigator.clipboard.writeText(recordsSql);
              setCopied(true);
              window.setTimeout(() => setCopied(false), 2500);
            } catch {}
          }}>{copied ? <><Check />Copied</> : <><Copy />Copy SQL</>}</button></li>
        <li><span><b>Paste it into the SQL editor and press Run</b><small className="muted">Supabase should answer “Success. No rows returned”.</small></span>
          <a className="btn" target="_blank" rel="noreferrer" href={project ? `https://supabase.com/dashboard/project/${project}/sql/new` : 'https://supabase.com/dashboard'}>
            Open SQL editor<ExternalLink /></a></li>
        <li><span><b>Come back here</b><small className="muted">Your old problems move over on their own, with their solutions and review dates.</small></span>
          <button className="btn primary" onClick={check}>Check again</button></li>
      </ol>
      {tried && <p className="error" role="alert">The table is not there yet. Check that the SQL ran without an error, wait a few seconds, then check again.</p>}
      <details><summary>Show the SQL</summary><pre className="setup-sql">{recordsSql}</pre></details>
    </section></div>;
}

function Toggle({ on, set, children }: { on: boolean; set: (on: boolean) => void; children: ReactNode }) {
  return <label className="check"><input type="checkbox" checked={on} onChange={e => set(e.target.checked)} />{children}</label>;
}
function DsaSettings() {
  const { dsa, change, sync, skipped } = useDsa();
  const { config, notify } = useStudy();
  const s = settingsOf(dsa);
  const [gaps, setGaps] = useState(s.intervals.join(', '));
  const set = (patch: Partial<Settings>) => change(d => { Object.assign(editSettings(d), patch); });
  const parsed = gaps.split(/[,\s]+/).filter(Boolean).map(Number);
  const valid = parsed.length >= 2 && parsed.length <= 12 && parsed.every((n, i) => Number.isInteger(n) && n >= 1 && n <= 365 && (!i || n > parsed[i - 1]));
  const counts: [string, number][] = [['Problems', Object.keys(dsa.problems).length], ['Attempts', Object.keys(dsa.attempts).length],
    ['Notes', Object.keys(dsa.notes).length], ['Mistakes', Object.keys(dsa.mistakes).length]];
  return <div className="pair settings"><div className="stack">
    <section className="card pad stack"><h2>Revision</h2>
      <Toggle on={s.autoRevise} set={autoRevise => set({ autoRevise })}>Add a problem to revision when I solve it</Toggle>
      <form className="stack" onSubmit={e => {
        e.preventDefault();
        if (valid && set({ intervals: parsed })) notify('Review gaps saved');
      }}><label>Days between reviews<input value={gaps} inputMode="numeric" maxLength={80} aria-invalid={!valid} onChange={e => setGaps(e.target.value)} /></label>
        <small className={valid ? 'muted' : 'error'}>{valid ? 'Good moves a problem one step on, Easy two, Hard repeats the step sooner, Forgot starts over. Reviews already scheduled keep their dates.' :
          'Enter 2 to 12 whole numbers from 1 to 365, each larger than the one before.'}</small>
        <div className="row"><button className="btn primary" disabled={!valid || parsed.join() === s.intervals.join()}>Save gaps</button>
          <button type="button" className="btn ghost" disabled={s.intervals.join() === defaultIntervals.join()} onClick={() => {
            setGaps(defaultIntervals.join(', '));
            set({ intervals: [...defaultIntervals] });
          }}>Back to 1, 3, 7, 14, 30, 60</button></div></form>
    </section>
    <section className="card pad stack"><h2>Study planner</h2>
      <Toggle on={s.planner} set={planner => set({ planner })}>Show each day’s reviews as one block in the study planner</Toggle>
      <label>Minutes to allow for each review<input type="number" min={1} max={120} disabled={!s.planner} value={s.reviewMinutes}
        onChange={e => {
          const minutes = Math.round(+e.target.value);
          if (minutes >= 1 && minutes <= 120) set({ reviewMinutes: minutes });
        }} /></label>
      <small className="muted">A day with four reviews due becomes one {s.reviewMinutes * 4}-minute block. Finishing the reviews ticks it off.</small>
    </section>
  </div><div className="stack">
    <section className="card pad stack"><h2>Defaults for new entries</h2>
      <div className="pair"><label>Language<LanguageSelect value={s.language} onChange={language => set({ language })} /></label>
        <label>Platform<input maxLength={90} value={s.platform} onChange={e => set({ platform: e.target.value })} /></label></div>
    </section>
    <section className="card pad stack"><h2 className="row"><Database />Your records</h2>
      <dl className="numbers">{counts.map(([name, n]) => <div key={name}><dt>{name}</dt><dd>{n}</dd></div>)}</dl>
      <p className="muted">{config.cloud ? `Each one is saved as its own record in your private cloud · ${sync}.` : 'Each one is saved as its own record in this browser.'}
        {' '}Export backup in Settings includes all of them.</p>
      {s.legacy > 0 && Object.values(dsa.problems).some(p => p.legacy) && <small className="muted">
        {plural(Object.values(dsa.problems).filter(p => p.legacy).length, 'problem')} came from the old tracker on {format(s.legacy, 'MMM d, yyyy')}. Their earlier history is unknown, so none was invented.</small>}
      {skipped > 0 && <p className="notice">{plural(skipped, 'record')} could not be read and {skipped === 1 ? 'was' : 'were'} left untouched.</p>}
    </section>
  </div></div>;
}

export default function DsaSection() {
  const { route, go, today } = useStudy();
  const { dsa, phase, fault, reload } = useDsa();
  const [dialog, setDialog] = useState<DsaDialog>();
  const [list, setList] = useState<ListState>();
  const [book, setBook] = useState<BookState>({ scope: 'all', q: '' });
  const [checks, setChecks] = useState(0);
  const path = route.join('/');
  useEffect(() => {
    setDialog(undefined);
  }, [path]);
  if (phase === 'missing') return <Setup tried={checks > 0} check={() => {
    setChecks(checks + 1);
    reload();
  }} />;
  if (phase !== 'ready') return <div className="page"><Header title="DSA tracker" subtitle={tabs[0].about} />
    {phase === 'loading' ? <div className="card dsa-wait" role="status"><Spinner />Loading your DSA records…</div> :
      <section className="card"><Empty icon={CloudAlert} title="Your DSA records could not be loaded" text={fault}>
        <button className="btn" onClick={reload}>Try again</button></Empty></section>}</div>;

  const tab = tabs.find(t => t.key === route[1]) ?? tabs[0];
  const due = dueProblems(dsa, today).length;
  const badge: Record<string, number> = { problems: Object.keys(dsa.problems).length, revision: due,
    notebook: Object.values(dsa.notes).filter(n => !n.trashed).length, mistakes: openMistakes(dsa.mistakes) };
  const close = () => setDialog(undefined);
  const host = <DialogHost dialog={dialog} close={close} />;
  // A single problem and a review session are focused pages without the section tabs.
  if (tab.key === 'problems' && route[2] && route[2] !== 'new') return <div className="page dsa"><ProblemPage key={route[2]} id={route[2]} open={setDialog} />{host}</div>;
  if (tab.key === 'revision' && route[2] === 'session') return <div className="page dsa"><RevisionSession key={route[3] ?? 'due'} only={route[3]} open={setDialog} />{host}</div>;

  const actions: Record<string, ReactNode> = {
    problems: <button className="btn primary" onClick={() => setDialog({ kind: 'problem' })}><Plus />Add problem</button>,
    revision: due > 0 && <a className="btn primary" href="#dsa/revision/session"><CirclePlay />Start review · {due}</a>,
    notebook: <NewNote state={book} setState={setBook} />,
    mistakes: <button className="btn primary" onClick={() => setDialog({ kind: 'mistake' })}><Plus />Add mistake</button>,
  };
  return <div className="page dsa">
    <Header title={tab.title} subtitle={tab.about} actions={actions[tab.key] || undefined} />
    <nav className="dsa-tabs" aria-label="DSA sections">
      {tabs.map(({ key, name, icon: Icon }) => <a key={key} href={`#dsa/${key}`} className={key === tab.key ? 'selected' : ''} aria-current={key === tab.key ? 'page' : undefined}
        title={name} data-tab={key}><Icon /><span>{name}</span>{badge[key] > 0 && <small data-alert={key === 'revision'}>{badge[key]}</small>}</a>)}
    </nav>
    {fault && <p className="notice mb-5" role="status">{fault}</p>}
    {tab.key === 'problems' && <ProblemList state={list ?? firstList(dsa)} setState={setList} open={setDialog} />}
    {tab.key === 'revision' && <RevisionQueue />}
    {tab.key === 'notebook' && <Notebook state={book} setState={setBook} selected={route[2]} />}
    {tab.key === 'mistakes' && <Mistakes open={setDialog} />}
    {tab.key === 'settings' && <DsaSettings />}
    {tab.key === 'problems' && route[2] === 'new' && !dialog ? <ProblemDialog close={() => go('dsa/problems')} /> : host}
  </div>;
}
