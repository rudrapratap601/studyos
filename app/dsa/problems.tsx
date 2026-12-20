'use client';

// The problem list: saved views, filters, sortable columns you choose, and actions on several problems at once.
import { useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import { ArrowDown, ArrowUp, CodeXml, Columns3, ExternalLink, ListFilter, Plus, RotateCcw, Save, Star, Timer, X } from 'lucide-react';
import {
  attemptsByProblem, columnKeys, dsaStatuses, editSettings, emptyFilter, filterCount, isDue, matches, removeProblem, settingsOf, setStatus,
  sortKeys, sortRows, startRevision, statsFor, tally, topicIdeas,
  type ColumnKey, type Dsa, type Filter, type Listed, type Sort, type SortKey, type Status,
} from '@/lib/dsa';
import { dayKey, difficulties, id as newId } from '@/lib/study';
import { useStudy } from '../workspace';
import { DeleteButton, Empty, Filter as Search, IconButton, Meter } from '../ui';
import type { DsaDialog } from './forms';
import { Popover, StatusPill, dueLabel, fmtDay, plural, spent } from './kit';
import { useDsa } from './store';

export type ListState = { filter: Filter; sort: Sort; columns: ColumnKey[]; view: string; panel: boolean; shown: number };
export const firstList = (d: Dsa): ListState => ({ filter: emptyFilter(), sort: settingsOf(d).sort, columns: settingsOf(d).columns, view: 'all', panel: false, shown: 50 });

const presets: { id: string; name: string; filter: Partial<Filter> }[] = [
  { id: 'all', name: 'All', filter: {} }, { id: 'todo', name: 'To solve', filter: { status: ['Unattempted', 'Attempting', 'Stuck'] } },
  { id: 'revise', name: 'Needs revision', filter: { status: ['Needs Revision'] } }, { id: 'done', name: 'Solved', filter: { status: ['Solved', 'Mastered'] } },
  { id: 'due', name: 'Due for review', filter: { due: true } }, { id: 'starred', name: 'Favorites', filter: { favorite: true } },
];
const columnNames: Record<ColumnKey, string> = {
  difficulty: 'Difficulty', status: 'Status', topics: 'Topics', patterns: 'Patterns', platform: 'Platform', attempts: 'Attempts',
  time: 'Time spent', last: 'Last attempt', review: 'Next review', confidence: 'Confidence', method: 'Solve method', added: 'Added',
};
const sortNames: Record<SortKey, string> = {
  updated: 'Recently updated', added: 'Date added', title: 'Name', difficulty: 'Difficulty', status: 'Status', last: 'Last attempt',
  review: 'Next review', attempts: 'Attempts', time: 'Time spent', confidence: 'Confidence',
};
const sortOf: Partial<Record<ColumnKey, SortKey>> = {
  difficulty: 'difficulty', status: 'status', attempts: 'attempts', time: 'time', last: 'last', review: 'review', confidence: 'confidence', added: 'added',
};
const widths: Record<ColumnKey, string> = {
  difficulty: '88px', status: '142px', topics: 'minmax(120px, .8fr)', patterns: 'minmax(120px, .7fr)', platform: '112px', attempts: '78px',
  time: '86px', last: '96px', review: '108px', confidence: '92px', method: '128px', added: '92px',
};
const methodNames = { Independent: 'Independent', 'With hints': 'With a hint', 'After solution': 'After solution', Unsolved: 'Not solved', Unknown: 'Before tracking', '': '—' };

function Chips<T extends string>({ label, options, value, toggle, render }: {
  label: string; options: readonly T[]; value: T[]; toggle: (option: T) => void; render?: (option: T) => ReactNode;
}) {
  return <div className="filter-group"><small className="eyebrow">{label}</small><div className="row wrap">
    {options.map(option => <button key={option} type="button" className="pill pick" aria-pressed={value.includes(option)} onClick={() => toggle(option)}>
      {render ? render(option) : option}</button>)}</div></div>;
}

export function ProblemList({ state, setState, open }: { state: ListState; setState: (next: ListState) => void; open: (dialog: DsaDialog) => void }) {
  const { dsa, change } = useDsa();
  const { today, notify } = useStudy();
  const { filter, sort, columns, view, panel, shown } = state;
  const [picked, pick] = useState<Set<string>>(new Set());
  const [name, setName] = useState('');
  const [topic, setTopic] = useState('');
  const settings = settingsOf(dsa);
  const groups = useMemo(() => attemptsByProblem(dsa), [dsa.attempts]);
  const all = useMemo<Listed[]>(() => Object.values(dsa.problems).map(p => ({ p, s: statsFor(p, groups.get(p.id) ?? []) })), [dsa.problems, groups]);
  const rows = useMemo(() => sortRows(all.filter(row => matches(row.p, filter, today, row.s)), sort), [all, filter, sort, today]);
  const problems = useMemo(() => all.map(row => row.p), [all]);
  const topics = useMemo(() => tally(problems, p => p.topics), [problems]);
  const patterns = useMemo(() => tally(problems, p => p.patterns), [problems]);
  const tags = useMemo(() => tally(problems, p => p.tags), [problems]);
  const platforms = useMemo(() => tally(problems, p => [p.platform].filter(Boolean)), [problems]);
  const sheets = useMemo(() => tally(problems, p => [p.sheet].filter(Boolean)), [problems]);
  const counts = useMemo(() => presets.map(v => all.filter(row => matches(row.p, { ...emptyFilter(), ...v.filter }, today, row.s)).length), [all, today]);
  const solved = problems.filter(p => p.status === 'Solved' || p.status === 'Mastered');
  const active = filterCount(filter);
  const chosen = rows.filter(row => picked.has(row.p.id)).map(row => row.p.id);

  const refine = (patch: Partial<Filter>) => setState({ ...state, filter: { ...filter, ...patch }, view: '', shown: 50 });
  const flip = <T extends string>(list: T[], item: T) => list.includes(item) ? list.filter(x => x !== item) : [...list, item];
  const applyView = (id: string) => {
    const preset = presets.find(v => v.id === id);
    const saved = settings.views.find(v => v.id === id);
    if (preset) setState({ ...state, filter: { ...emptyFilter(), q: filter.q, ...preset.filter }, view: id, shown: 50 });
    else if (saved) setState({ ...state, filter: saved.filter, sort: saved.sort, columns: saved.columns, view: id, shown: 50 });
    pick(new Set());
  };
  // The chosen sort and columns are remembered as your defaults.
  const sortBy = (by: SortKey) => {
    const next = { by, desc: sort.by === by ? !sort.desc : by !== 'title' && by !== 'review' };
    setState({ ...state, sort: next });
    change(d => { editSettings(d).sort = next; });
  };
  const show = (next: ColumnKey[]) => {
    const ordered = columnKeys.filter(key => next.includes(key));
    setState({ ...state, columns: ordered });
    change(d => { editSettings(d).columns = ordered; });
  };
  const bulk = (run: (d: Dsa, id: string) => void, message: string) => {
    if (change(d => chosen.forEach(id => run(d, id)))) notify(`${message} · ${plural(chosen.length, 'problem')}`);
  };
  const arrow = (by: SortKey) => sort.by === by ? sort.desc ? <ArrowDown /> : <ArrowUp /> : null;
  const cell = (key: ColumnKey, { p, s }: Listed): ReactNode => {
    if (key === 'difficulty') return <span className={`pill ${p.difficulty.toLowerCase()}`}>{p.difficulty}</span>;
    if (key === 'status') return <StatusPill status={p.status} />;
    if (key === 'topics') return <span className="cut block" title={p.topics.join(', ')}>{p.topics.join(', ') || '—'}</span>;
    if (key === 'patterns') return <span className="cut block" title={p.patterns.join(', ')}>{p.patterns.join(', ') || '—'}</span>;
    if (key === 'platform') return <span className="cut block">{p.platform || '—'}</span>;
    if (key === 'attempts') return s.attempts || '—';
    if (key === 'time') return spent(s.seconds);
    if (key === 'last') return fmtDay(s.last, today);
    if (key === 'review') return p.revision.on && p.revision.due ? <span className={isDue(p, today) ? 'danger' : ''}>{dueLabel(p.revision.due, today)}</span> : '—';
    if (key === 'confidence') return p.confidence ? <span className="conf-dots" role="img" aria-label={`Confidence ${p.confidence} of 5`}>
      {[1, 2, 3, 4, 5].map(n => <i key={n} data-on={n <= p.confidence} />)}</span> : '—';
    if (key === 'method') return methodNames[s.method];
    return fmtDay(dayKey(new Date(p.created)), today);
  };

  return <>
    <div className="card pad problem-stats mb-5">
      {['All problems', ...difficulties].map((label, i) => {
        const total = i ? problems.filter(p => p.difficulty === label).length : problems.length;
        const done = i ? solved.filter(p => p.difficulty === label).length : solved.length;
        return <div key={label}><div className="row spread mb-2"><b>{label}</b><small>{done} / {total} solved</small></div>
          <Meter value={total ? 100 * done / total : 0} color={['var(--ink)', 'var(--good)', 'var(--gold)', 'var(--red)'][i]} /></div>;
      })}
    </div>

    <div className="view-chips" role="tablist" aria-label="Views">
      {presets.map((v, i) => <button key={v.id} role="tab" aria-selected={view === v.id} className={view === v.id ? 'selected' : ''} onClick={() => applyView(v.id)}>
        {v.name}<small>{counts[i]}</small></button>)}
      {settings.views.map(v => <span key={v.id} className={`saved-view ${view === v.id ? 'selected' : ''}`}>
        <button role="tab" aria-selected={view === v.id} onClick={() => applyView(v.id)}>{v.name}</button>
        {view === v.id && <button aria-label={`Delete the view ${v.name}`} title="Delete this view" onClick={() => {
          if (!change(d => { editSettings(d).views = editSettings(d).views.filter(other => other.id !== v.id); })) return;
          setState({ ...state, view: '' });
          notify('View deleted');
        }}><X /></button>}</span>)}
      {!view && (active > 0 || filter.q.trim() !== '') && settings.views.length < 30 && <Popover label="Save this view" button={<><Save />Save view</>} className="save-pop">{close =>
        <form className="stack" onSubmit={e => {
          e.preventDefault();
          if (!name.trim()) return;
          const id = newId();
          if (!change(d => { editSettings(d).views.push({ id, name: name.trim().slice(0, 60), filter, sort, columns }); })) return;
          setState({ ...state, view: id });
          setName('');
          close();
          notify('View saved');
        }}><label>Name this view<input required maxLength={60} placeholder="Graph problems to redo" value={name} onChange={e => setName(e.target.value)} /></label>
          <small className="muted">Keeps these filters, the sort order and the columns.</small>
          <button className="btn primary">Save view</button></form>}</Popover>}
    </div>

    <div className="toolbar">
      <Search value={filter.q} set={q => setState({ ...state, filter: { ...filter, q }, shown: 50 })} placeholder="Search by name, topic, pattern, tag or sheet" />
      <button className={`btn ${panel || active ? 'tinted' : ''}`} aria-expanded={panel} onClick={() => setState({ ...state, panel: !panel })}>
        <ListFilter />Filters{active > 0 && <span className="count-badge">{active}</span>}</button>
      <select aria-label="Sort by" value={sort.by} onChange={e => sortBy(e.target.value as SortKey)}>
        {sortKeys.map(key => <option key={key} value={key}>{sortNames[key]}</option>)}</select>
      <IconButton className="mini-square" label={sort.desc ? 'Sorted high to low. Switch to low to high' : 'Sorted low to high. Switch to high to low'}
        icon={sort.desc ? ArrowDown : ArrowUp} onClick={() => sortBy(sort.by)} />
      <Popover label="Choose columns" align="right" button={<><Columns3 />Columns</>} className="column-pop">
        <div className="stack">{columnKeys.map(key => <label key={key} className="check"><input type="checkbox" checked={columns.includes(key)}
          onChange={e => show(e.target.checked ? [...columns, key] : columns.filter(other => other !== key))} />{columnNames[key]}</label>)}</div>
      </Popover>
    </div>

    {panel && <div className="card pad filter-panel">
      <Chips label="Status" options={dsaStatuses} value={filter.status} toggle={status => refine({ status: flip(filter.status, status) })} />
      <Chips label="Difficulty" options={difficulties} value={filter.difficulty} toggle={level => refine({ difficulty: flip(filter.difficulty, level) })} />
      {topics.length > 0 && <Chips label="Topic" options={topics.slice(0, 24).map(t => t.name)} value={filter.topics}
        toggle={value => refine({ topics: flip(filter.topics, value) })} />}
      {patterns.length > 0 && <Chips label="Pattern" options={patterns.slice(0, 24).map(t => t.name)} value={filter.patterns}
        toggle={value => refine({ patterns: flip(filter.patterns, value) })} />}
      {tags.length > 0 && <Chips label="Tag" options={tags.slice(0, 24).map(t => t.name)} value={filter.tags} toggle={value => refine({ tags: flip(filter.tags, value) })} />}
      <div className="filter-group"><small className="eyebrow">More</small><div className="row wrap">
        {platforms.length > 1 && <select aria-label="Platform" value={filter.platform} onChange={e => refine({ platform: e.target.value })}>
          <option value="">Any platform</option>{platforms.map(t => <option key={t.name}>{t.name}</option>)}</select>}
        {sheets.length > 0 && <select aria-label="Sheet" value={filter.sheet} onChange={e => refine({ sheet: e.target.value })}>
          <option value="">Any sheet</option>{sheets.map(t => <option key={t.name}>{t.name}</option>)}</select>}
        <select aria-label="Solve method" value={filter.method} onChange={e => refine({ method: e.target.value as Filter['method'] })}>
          <option value="">Any solve method</option>{(['Independent', 'With hints', 'After solution', 'Unsolved', 'Unknown'] as const).map(m => <option key={m} value={m}>{methodNames[m]}</option>)}</select>
        <select aria-label="Saved code" value={filter.code} onChange={e => refine({ code: e.target.value as Filter['code'] })}>
          <option value="">With or without code</option><option value="yes">Has solution code</option><option value="no">No solution code</option></select>
        <button className="pill pick" aria-pressed={filter.favorite} onClick={() => refine({ favorite: !filter.favorite })}><Star />Favorites</button>
        <button className="pill pick" aria-pressed={filter.due} onClick={() => refine({ due: !filter.due })}><RotateCcw />Due for review</button>
        {active > 0 && <button className="text-link" onClick={() => applyView('all')}>Clear filters</button>}
      </div></div>
    </div>}

    <div className="card dp-card">
      {rows.length > 0 && <div className="dp-scroll"><div className="dp-table" style={{ '--cols': `24px minmax(230px, 1.6fr) ${columns.map(key => widths[key]).join(' ')} 104px` } as CSSProperties}>
        <div className="dp-row dp-head">
          <input type="checkbox" aria-label="Select every problem in this list" checked={chosen.length === rows.length}
            onChange={e => pick(e.target.checked ? new Set(rows.map(row => row.p.id)) : new Set())} />
          <button className="dp-sort" onClick={() => sortBy('title')}>Problem{arrow('title')}</button>
          {columns.map(key => sortOf[key] ? <button key={key} className="dp-sort" onClick={() => sortBy(sortOf[key]!)}>{columnNames[key]}{arrow(sortOf[key]!)}</button> :
            <span key={key}>{columnNames[key]}</span>)}
          <span />
        </div>
        {rows.slice(0, shown).map(row => {
          const { p } = row;
          return <div className="dp-row" key={p.id} data-picked={picked.has(p.id)}>
            <input type="checkbox" aria-label={`Select ${p.title}`} checked={picked.has(p.id)} onChange={e => {
              const next = new Set(picked);
              if (e.target.checked) next.add(p.id);
              else next.delete(p.id);
              pick(next);
            }} />
            <div className="dp-name">
              <button className="dp-star" aria-label={p.favorite ? `Remove ${p.title} from favorites` : `Add ${p.title} to favorites`} aria-pressed={p.favorite}
                onClick={() => change(d => { d.problems[p.id].favorite = !p.favorite; })}><Star /></button>
              <a className="min-w-0" href={`#dsa/problems/${p.id}`}><b className="cut block">{p.title}</b>
                <small className="muted cut block">{[p.platform && `${p.platform}${p.number ? ` ${p.number}` : ''}`, p.sheet, ...(columns.includes('topics') ? [] : p.topics.slice(0, 3))].filter(Boolean).join(' · ') || 'No details yet'}</small></a>
            </div>
            {columns.map(key => <span key={key} className="dp-cell" data-col={key}>{cell(key, row)}</span>)}
            <div className="row dp-actions">
              {p.url && <a aria-label={`Open ${p.title} on ${p.platform || 'its site'}`} title="Open the problem" className="icon-btn" href={p.url} target="_blank" rel="noreferrer"><ExternalLink /></a>}
              <IconButton label={`Log an attempt for ${p.title}`} icon={Timer} onClick={() => open({ kind: 'attempt', problem: p.id })} />
              <DeleteButton label={`Delete ${p.title}`} title={`Delete “${p.title}”?`} detail="Its attempts are deleted too. Linked mistakes and notes are kept." onConfirm={() => {
                change(d => { removeProblem(d, p.id); });
                notify('Problem deleted');
              }} />
            </div>
          </div>;
        })}
      </div></div>}
      {rows.length > shown && <button className="btn dashed dp-more" onClick={() => setState({ ...state, shown: shown + 50 })}>
        Show 50 more · {rows.length - shown} left</button>}
      {!rows.length && (problems.length ? <Empty title="No problems match" icon={ListFilter} text="Try a different view, or clear the filters.">
        <button className="btn" onClick={() => setState({ ...state, filter: emptyFilter(), view: 'all' })}>Clear filters</button></Empty> :
        <Empty title="Your problem list starts here" icon={CodeXml} text="Add a problem you solved or want to solve. Paste its link and the name fills in.">
          <button className="btn primary" onClick={() => open({ kind: 'problem' })}><Plus />Add problem</button></Empty>)}

      {chosen.length > 0 && <div className="bulk-bar" role="toolbar" aria-label="Actions for the selected problems">
        <b>{chosen.length} selected</b>
        <select aria-label="Set status for the selected problems" value="" onChange={e => bulk((d, id) => setStatus(d, id, e.target.value as Status, today), 'Status updated')}>
          <option value="" disabled>Set status…</option>{dsaStatuses.map(status => <option key={status}>{status}</option>)}</select>
        <form onSubmit={e => {
          e.preventDefault();
          const value = topic.trim().slice(0, 80);
          if (!value) return;
          bulk((d, id) => {
            const p = d.problems[id];
            if (p.topics.length < 40 && !p.topics.some(t => t.toLowerCase() === value.toLowerCase())) p.topics.push(value);
          }, `Topic “${value}” added`);
          setTopic('');
        }}><input aria-label="Add a topic to the selected problems" list="bulk-topics" placeholder="Add topic…" maxLength={80} value={topic} onChange={e => setTopic(e.target.value)} />
          <datalist id="bulk-topics">{[...new Set([...topics.map(t => t.name), ...topicIdeas])].map(t => <option key={t} value={t} />)}</datalist></form>
        <button className="btn small" onClick={() => bulk((d, id) => {
          const p = d.problems[id];
          if (!p.revision.on) startRevision(p, today, settings.intervals);
        }, 'Added to revision')}><RotateCcw />Revise</button>
        <button className="btn small" onClick={() => {
          const on = !chosen.every(id => dsa.problems[id]?.favorite);
          bulk((d, id) => { d.problems[id].favorite = on; }, on ? 'Marked as favorite' : 'Removed from favorites');
        }}><Star />Favorite</button>
        <DeleteButton text="Delete" label="Delete the selected problems" title={`Delete ${plural(chosen.length, 'problem')}?`}
          detail="Their attempts are deleted too. Linked mistakes and notes are kept." onConfirm={() => {
            bulk(removeProblem, 'Deleted');
            pick(new Set());
          }} />
        <button className="btn small ghost" onClick={() => pick(new Set())}>Clear</button>
      </div>}
    </div>
  </>;
}
