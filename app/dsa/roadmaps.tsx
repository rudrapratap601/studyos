'use client';

// Roadmaps and sheets: problem lists to work through in order. A roadmap also says what to learn at each stage.
// Nothing about progress is stored here: every row shows the status its problem has in the tracker.
import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, Bookmark, Check, ChevronDown, CirclePlay, ExternalLink, ListPlus, Map as MapIcon, Pencil, Plus } from 'lucide-react';
import { blankSheet, settingsOf } from '@/lib/dsa';
import { findEntry, library } from '@/lib/dsa-patterns';
import {
  allSheets, finder, follow, isFollowing, looseLists, parseSheet, sheetFromLabel, sheetProgress, sheetText, solveItem, trackItems,
  type Sheet as List, type SheetPick, type SheetRow,
} from '@/lib/dsa-sheets';
import { templateLibrary } from '@/lib/dsa-templates';
import { difficulties } from '@/lib/study';
import { useStudy } from '../workspace';
import { DeleteButton, Empty, Meter } from '../ui';
import { Sheet } from './forms';
import { StatusPill, plural, type Section } from './kit';
import { useDsa } from './store';

const kindName = (list: List) => list.origin === 'own' ? 'Your list' : list.kind === 'roadmap' ? 'Roadmap' : 'Sheet';
const parts = (list: List) => `${plural(list.sections.length, list.kind === 'roadmap' ? 'stage' : 'section')} · ${plural(list.sections.reduce((n, section) => n + section.items.length, 0), 'problem')}`;
const percent = (have: number, total: number) => total ? 100 * have / total : 0;

export function SheetList({ open, browse }: Pick<Section, 'open' | 'browse'>) {
  const { dsa, change } = useDsa();
  const { go, notify } = useStudy();
  const lists = useMemo(() => allSheets(dsa), [dsa.sheets]);
  const find = useMemo(() => finder(Object.values(dsa.problems)), [dsa.problems]);
  const loose = useMemo(() => looseLists(dsa, lists), [dsa.problems, lists]);
  const following = settingsOf(dsa).following;
  return <div className="stack">
    <div className="pattern-grid sheet-grid">{lists.map(list => {
      const progress = sheetProgress(list, find);
      return <a key={list.key} className="card pad pattern-card sheet-card" href={`#dsa/roadmaps/${list.key}`}>
        <div className="row spread"><h2 className="cut">{list.name}</h2>
          <span className="row">{following.includes(list.key) && <span className="pill positive"><Check />Following</span>}<span className="pill">{kindName(list)}</span></span></div>
        <p className="muted">{list.about.trim() || 'A list you made.'}</p>
        <small className="muted">{parts(list)}</small>
        {progress.next && progress.tracked > 0 && <small className="cut sheet-next"><b>Next</b> {progress.next.item.title}</small>}
        <div className="pattern-foot"><span className="meter"><span style={{ width: `${percent(progress.solved, progress.total)}%` }} /></span>
          <small>{progress.solved} / {progress.total} solved</small></div>
      </a>;
    })}
      <button className="card pad sheet-new" onClick={() => open({ kind: 'sheet' })}><span className="badge-icon"><Plus /></span>
        <b>Bring your own list</b><small className="muted">Paste the problems of any sheet, one per line, and track it here.</small></button>
    </div>
    {loose.length > 0 && <section className="card pad stack">
      <div><h2>Sheet names on your problems</h2><small className="muted">You typed these in a problem’s “Sheet or list” field. Turn one into a list to see what is left on it.</small></div>
      <div>{loose.map(group => <div key={group.name} className="rev-row loose-list">
        <span className="grow min-w-0"><b className="cut block">{group.name}</b><small className="muted">{group.solved} of {plural(group.total, 'problem')} solved</small></span>
        <span className="meter"><span style={{ width: `${percent(group.solved, group.total)}%` }} /></span>
        <button className="btn small ghost" onClick={() => browse({ sheet: group.name })}>Show problems</button>
        <button className="btn small" onClick={() => {
          const record = sheetFromLabel(dsa, group.name);
          if (!change(d => { d.sheets[record.id] = record; })) return;
          notify(`${group.name} is now a list. Add the rest of its problems with Edit.`);
          go(`dsa/roadmaps/${record.id}`);
        }}>Make it a list</button>
      </div>)}</div>
    </section>}
  </div>;
}

export function SheetPage({ id, open, browse }: Pick<Section, 'open' | 'browse'> & { id: string }) {
  const { dsa, change } = useDsa();
  const { today, go, notify } = useStudy();
  const lists = useMemo(() => allSheets(dsa), [dsa.sheets]);
  const find = useMemo(() => finder(Object.values(dsa.problems)), [dsa.problems]);
  const patterns = useMemo(() => library(dsa), [dsa.patterns]);
  const templates = useMemo(() => templateLibrary(dsa), [dsa.templates]);
  const list = lists.find(candidate => candidate.key === id);
  const progress = useMemo(() => list && sheetProgress(list, find), [list, find]);
  // A roadmap opens at the stage you are on; a sheet shows every section that still has something left.
  const [opened, setOpened] = useState<Set<number>>(() => new Set(!list || !progress ? [] : list.kind === 'roadmap' ? [Math.max(0, progress.stage)] :
    progress.sections.flatMap((group, i) => group.solved < group.rows.length ? [i] : [])));
  useEffect(() => {
    if (!list) go('dsa/roadmaps');
  }, [list, go]);
  if (!list || !progress) return null;

  const following = isFollowing(dsa, list.key);
  const picks: SheetPick[] = list.sections.flatMap(section => section.items.map(item => ({ section, item })));
  const missing = progress.total - progress.tracked;
  // Problems that carry this list's name, which is what the problem list can filter by.
  const filed = Object.values(dsa.problems).filter(p => p.sheet.trim().toLowerCase() === list.name.trim().toLowerCase()).length;
  const stage = progress.stage >= 0 ? progress.sections[progress.stage] : undefined;
  const add = (some: SheetPick[]) => {
    let added = 0;
    if (change(d => { added = trackItems(d, list, some).added; })) notify(added ? `${plural(added, 'problem')} added to your tracker` : 'They are all in your tracker already');
  };
  // Opens the problem in the tracker, adding it first when it is not there: the stopwatch and the attempt log live on its page.
  const start = (pick: SheetPick) => {
    let problem = '';
    if (change(d => { [problem] = trackItems(d, list, [pick]).ids; })) go(`dsa/problems/${problem}`);
  };
  const solve = (pick: SheetPick) => {
    if (change(d => { solveItem(d, list, pick, today); })) notify(settingsOf(dsa).autoRevise ? 'Marked as solved. It will come back for review.' : 'Marked as solved');
  };
  const line = (section: SheetPick['section'], { item, problem, done }: SheetRow, i: number) => <div className="sheet-row" key={i} data-done={done}>
    <button className="tick" aria-pressed={done} disabled={done} aria-label={`${done ? 'Solved' : 'Mark as solved'}: ${item.title}`}
      title={done ? 'Solved' : 'Mark as solved'} onClick={() => solve({ section, item })}>{done && <Check />}</button>
    {problem ? <a className="sheet-title" href={`#dsa/problems/${problem.id}`}><span className="cut">{item.title}</span></a> :
      <button className="sheet-title" title="Add it to your tracker and open it" onClick={() => start({ section, item })}><span className="cut">{item.title}</span></button>}
    {item.paid && <span className="pill" title="Needs a paid LeetCode account">Premium</span>}
    {item.difficulty && <span className={`pill ${item.difficulty.toLowerCase()}`}>{item.difficulty}</span>}
    <span className="sheet-state">{problem ? <StatusPill status={problem.status} /> : <small className="muted">Not in tracker</small>}</span>
    {item.url ? <a className="icon-btn" href={item.url} target="_blank" rel="noreferrer" aria-label={`Open ${item.title} on its site`} title="Open the problem"><ExternalLink /></a> :
      <span className="icon-gap" />}
  </div>;

  return <div className="dp-page">
    <a className="text-link" href="#dsa/roadmaps"><ArrowLeft />All roadmaps and sheets</a>
    <header className="card pad dp-hero pattern-hero">
      <div className="min-w-0 grow">
        <div className="row wrap dp-badges"><span className="pill pattern">{kindName(list)}</span><small className="muted">{parts(list)}</small></div>
        <h1 className="dp-title">{list.name}</h1>
        {list.about.trim() && <p className="pattern-summary">{list.about}</p>}
        <div className="sheet-meter"><span className="meter"><span style={{ width: `${percent(progress.solved, progress.total)}%` }} /></span>
          <small><b>{progress.solved}</b> of {progress.total} solved</small></div>
      </div>
      <div className="row wrap dp-hero-actions">
        <button className={`btn ${following ? 'complete' : ''}`} aria-pressed={following} title={following ? 'Shown on your DSA overview. Press to stop.' : 'Show this list and its next problem on your DSA overview'}
          onClick={() => change(d => follow(d, list.key, !following))}>{following ? <><Check />Following</> : <><Bookmark />Follow</>}</button>
        {progress.next && <button className="btn primary" onClick={() => start({ section: stage!.section, item: progress.next!.item })}>
          <CirclePlay />{progress.solved ? 'Continue' : 'Start'}</button>}
      </div>
    </header>

    <div className="dp-layout">
      <div className="min-w-0 stack">
        {progress.sections.map((group, i) => {
          const { section } = group;
          const complete = group.rows.length > 0 && group.solved === group.rows.length;
          const loose = group.rows.filter(row => !row.problem).map(row => ({ section, item: row.item }));
          return <details key={i} className="card stage" data-done={complete} data-current={i === progress.stage} open={opened.has(i)}
            onToggle={e => {
              const next = new Set(opened);
              if (e.currentTarget.open) next.add(i);
              else next.delete(i);
              if (next.size !== opened.size) setOpened(next);
            }}>
            <summary><span className="stage-no">{complete ? <Check /> : i + 1}</span>
              <span className="grow min-w-0"><b className="block">{section.name.trim() || (list.sections.length > 1 ? `Part ${i + 1}` : 'Problems')}</b>
                {section.goal && <small className="muted block">{section.goal}</small>}</span>
              <span className="meter"><span style={{ width: `${percent(group.solved, group.rows.length)}%` }} /></span>
              <small className="stage-count">{group.solved} / {group.rows.length}</small><ChevronDown /></summary>
            <div className="stage-body">
              {section.learn && section.learn.length > 0 && <div className="pattern-points stage-learn"><small className="eyebrow">What to learn</small>
                <ul>{section.learn.map(point => <li key={point}>{point}</li>)}</ul></div>}
              {((section.patterns?.length ?? 0) > 0 || (section.templates?.length ?? 0) > 0) && <div className="row wrap stage-links"><small className="eyebrow">Read first</small>
                {section.patterns?.map(name => {
                  const entry = findEntry(patterns, name);
                  return entry ? <a key={name} className="pill pattern" href={`#dsa/patterns/${entry.key}`}>{name}</a> : null;
                })}
                {section.templates?.map(key => {
                  const entry = templates.find(candidate => candidate.key === key);
                  return entry ? <a key={key} className="pill" href={`#dsa/templates/${entry.key}`} title="Code template">{entry.name}</a> : null;
                })}</div>}
              <div className="sheet-rows">{group.rows.map((row, at) => line(section, row, at))}</div>
              {loose.length > 0 && <button className="btn small ghost" onClick={() => add(loose)}><ListPlus />Add {loose.length === group.rows.length ? `all ${loose.length}` : `the other ${loose.length}`} to my tracker</button>}
            </div>
          </details>;
        })}
        {!progress.total && <section className="card"><Empty icon={MapIcon} title="This list has no problems yet" text="Paste the problems, one per line, and they show up here.">
          <button className="btn primary" onClick={() => open({ kind: 'sheet', id: list.key })}>Add problems</button></Empty></section>}
      </div>

      <aside className="stack">
        {progress.next && stage && <section className="card pad stack">
          <div><h2>Up next</h2>{list.sections.length > 1 && <small className="muted">{list.kind === 'roadmap' ? `Stage ${progress.stage + 1} of ${list.sections.length} · ` : ''}{stage.section.name.trim() || `Part ${progress.stage + 1}`}</small>}</div>
          <div className="row spread"><b className="min-w-0 cut">{progress.next.item.title}</b>
            {progress.next.item.difficulty && <span className={`pill ${progress.next.item.difficulty.toLowerCase()}`}>{progress.next.item.difficulty}</span>}</div>
          <button className="btn primary" onClick={() => start({ section: stage.section, item: progress.next!.item })}><CirclePlay />{progress.next.problem ? 'Open it' : 'Start it'}</button>
        </section>}
        {!progress.next && progress.total > 0 && <section className="card pad stack"><h2>Finished</h2>
          <p className="muted">Every problem on this list is solved. Revision will keep bringing them back so they stay solved.</p></section>}
        {progress.total > 0 && <section className="card pad stack"><h2>By difficulty</h2>
          {difficulties.map((level, i) => {
            const rows = progress.sections.flatMap(group => group.rows).filter(row => row.item.difficulty === level);
            return rows.length > 0 && <div key={level}><div className="row spread mb-2"><small>{level}</small><small className="muted">{rows.filter(row => row.done).length} / {rows.length}</small></div>
              <Meter value={percent(rows.filter(row => row.done).length, rows.length)} color={['var(--good)', 'var(--gold)', 'var(--red)'][i]} /></div>;
          })}
        </section>}
        <section className="card pad stack"><h2>In your tracker</h2>
          <p className="muted">{missing ? `${progress.tracked} of ${plural(progress.total, 'problem')} ${progress.tracked === 1 ? 'is' : 'are'} in your tracker. A problem joins it when you open or tick it here.` :
            'Every problem on this list is in your tracker.'}</p>
          <div className="row wrap">
            {missing > 0 && <button className="btn small" onClick={() => add(picks)}><ListPlus />Add {progress.tracked ? `the other ${missing}` : `all ${missing}`}</button>}
            {filed > 0 && <button className="text-link" onClick={() => browse({ sheet: list.name })}>Show the {filed} filed under it<ArrowRight /></button>}
          </div>
        </section>
        {list.origin === 'own' && <section className="card pad stack"><h2>Your list</h2>
          <p className="muted">Rename it, or add and remove problems. Problems already in your tracker stay there.</p>
          <div className="row wrap"><button className="btn small" onClick={() => open({ kind: 'sheet', id: list.key })}><Pencil />Edit</button>
            <DeleteButton text="Delete" label="Delete this list" title={`Delete “${list.name}”?`} detail="The list goes. Its problems stay in your tracker."
              onConfirm={() => {
                if (!change(d => {
                  delete d.sheets[list.key];
                  follow(d, list.key, false);
                })) return;
                notify('List deleted');
                go('dsa/roadmaps');
              }} /></div>
        </section>}
      </aside>
    </div>
  </div>;
}

// Makes a list of your own, or edits one. `from` starts it off with the problems that carry a sheet name.
export function SheetDialog({ id, from, close }: { id?: string; from?: string; close: () => void }) {
  const { dsa, change } = useDsa();
  const { go, notify } = useStudy();
  const existing = id ? dsa.sheets[id] : undefined;
  const [form, setForm] = useState(() => {
    const source = existing ?? (from ? sheetFromLabel(dsa, from) : blankSheet());
    return { name: source.name, about: source.about, text: sheetText(source.sections) };
  });
  const [start] = useState(() => JSON.stringify(form));
  const [error, setError] = useState('');
  const sections = useMemo(() => parseSheet(form.text), [form.text]);
  const count = sections.reduce((n, section) => n + section.items.length, 0);
  const set = (patch: Partial<typeof form>) => {
    setForm({ ...form, ...patch });
    setError('');
  };
  return <Sheet title={existing ? 'Edit list' : 'New list'} dirty={JSON.stringify(form) !== start} close={close}>{leave =>
    <form className="stack" noValidate onSubmit={e => {
      e.preventDefault();
      const name = form.name.trim();
      if (!name) return setError('Give the list a name.');
      if (allSheets(dsa).some(other => other.key !== existing?.id && other.name.trim().toLowerCase() === name.toLowerCase())) return setError(`You already have a list called “${name}”.`);
      if (!count) return setError('Add at least one problem.');
      if (sections.length > 200 || sections.some(section => section.items.length > 1000)) return setError('That is too long for one list: keep it to 200 sections of up to 1,000 problems.');
      const now = Date.now();
      const record = { ...(existing ?? blankSheet()), name, about: form.about.trim(), sections, updated: now };
      const old = existing?.name.trim().toLowerCase();
      if (!change(d => {
        d.sheets[record.id] = record;
        // A new name follows through to the problems filed under the old one.
        if (old && old !== name.toLowerCase()) for (const p of Object.values(d.problems)) if (p.sheet.trim().toLowerCase() === old) p.sheet = name.slice(0, 120);
      })) return;
      notify(existing ? 'List saved' : 'List added');
      close();
      if (!existing) go(`dsa/roadmaps/${record.id}`);
    }}>
      {error && <p className="error" role="alert">{error}</p>}
      <label>List name<input required autoFocus={!existing} maxLength={120} placeholder="Striver SDE Sheet" value={form.name} onChange={e => set({ name: e.target.value })} /></label>
      <label>About it<input maxLength={300} placeholder="Where it is from, or what it is for (optional)" value={form.about} onChange={e => set({ about: e.target.value })} /></label>
      <label>Problems<textarea className="sheet-paste" rows={12} maxLength={400000} spellCheck={false} value={form.text} onChange={e => set({ text: e.target.value })}
        placeholder={'# Arrays\nTwo Sum | https://leetcode.com/problems/two-sum/ | Easy\nhttps://leetcode.com/problems/3sum/\n\n# Graphs\nNumber of Islands'} /></label>
      <small className="muted">One problem per line: a name, a link, or both. End a line with Easy, Medium or Hard to set the difficulty. A line starting with # begins a section.
        Pasted bullet lists, numbered lists and Markdown links are understood.</small>
      <p className="notice" role="status">{count ? `Read as ${plural(count, 'problem')}${sections.length > 1 ? ` in ${sections.length} sections` : ''}: ${sections.flatMap(section => section.items).slice(0, 3).map(item => item.title).join(', ')}${count > 3 ? '…' : ''}` :
        'Nothing to read yet.'}</p>
      <footer className="form-foot">
        <span className="grow" /><button type="button" className="btn" onClick={leave}>Cancel</button>
        <button type="submit" className="btn primary">Save list</button>
      </footer>
    </form>}</Sheet>;
}
