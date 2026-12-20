'use client';

// DSA analytics: how much you practise, how it goes, and where you are strong or weak. Every number comes from the records.
import { useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import { differenceInCalendarDays, format, parseISO } from 'date-fns';
import { ArrowRight, ChartNoAxesColumn } from 'lucide-react';
import { type Filter } from '@/lib/dsa';
import { analyse, listed, masteryBy, spans, type Analysis, type Bucket, type Group, type Span } from '@/lib/dsa-insights';
import { difficulties } from '@/lib/study';
import { useStudy } from '../workspace';
import { Empty } from '../ui';
import { Choice, LevelPill, StatusPill, plural, share, spent, type Section } from './kit';
import { useDsa } from './store';

export const metrics = ['Solved', 'Attempts', 'Minutes'] as const;
export type Metric = (typeof metrics)[number];
const spanNames: Record<Span, string> = { month: '30 days', quarter: '12 weeks', year: '12 months', all: 'All time' };
const methodNames = { Independent: 'On your own', 'With hints': 'With a hint', 'After solution': 'After the solution', Unknown: 'Before tracking' };
const orders = ['Most problems', 'Weakest first', 'Strongest first'] as const;
const tone = (color: string) => ({ '--tone': color } as CSSProperties);

// One bar per day, week or month. Solved problems are stacked by difficulty; attempts and minutes are plain bars.
export function BucketChart({ buckets, unit, metric, tick }: {
  buckets: Bucket[]; unit: Analysis['unit']; metric: Metric; tick?: (key: string, index: number) => string;
}) {
  const value = (b: Bucket) => metric === 'Solved' ? b.Easy + b.Medium + b.Hard : metric === 'Attempts' ? b.attempts : Math.round(b.seconds / 60);
  const peak = Math.max(1, ...buckets.map(value));
  const date = (key: string) => parseISO(unit === 'month' ? `${key}-01` : key);
  const name = (key: string) => unit === 'day' ? format(date(key), 'EEE, MMM d') : unit === 'week' ? `Week of ${format(date(key), 'MMM d')}` : format(date(key), 'MMMM yyyy');
  const what = (b: Bucket) => metric === 'Solved' ? `${plural(value(b), 'problem')} solved${value(b) ? ` (${difficulties.filter(level => b[level]).map(level => `${b[level]} ${level}`).join(', ')})` : ''}` :
    metric === 'Attempts' ? plural(b.attempts, 'attempt') : `${plural(value(b), 'minute')} practised`;
  // Enough labels to read the axis, few enough that they never collide.
  const every = unit === 'day' ? buckets.length > 16 ? 5 : 1 : unit === 'week' ? 2 : buckets.length > 12 ? 3 : 1;
  const label = tick ?? ((key: string, i: number) => (buckets.length - 1 - i) % every ? '' :
    format(date(key), unit === 'month' ? buckets.length > 12 ? 'MMM yy' : 'MMM' : 'MMM d'));
  return <div className="bars" data-dense={buckets.length > 16} role="img"
    aria-label={`${metric} per ${unit}: ${buckets.map(b => `${name(b.key)} ${value(b)}`).join(', ')}`}>
    {buckets.map((b, i) => <div key={b.key} className="bar" title={`${name(b.key)} · ${what(b)}`} data-now={i === buckets.length - 1}>
      <div className="bar-stack">
        {metric === 'Solved' ? difficulties.map(level => b[level] > 0 && <span key={level} data-level={level} style={{ height: `${100 * b[level] / peak}%` }} />) :
          value(b) > 0 && <span style={{ height: `${100 * value(b) / peak}%` }} />}
        {value(b) > 0 && <b>{value(b)}</b>}
      </div>
      <small>{label(b.key, i)}</small>
    </div>)}
  </div>;
}
// Named counts as horizontal bars. A row with an action is a button.
function Tally({ rows, empty }: { rows: { name: string; count: number; color?: string; run?: () => void; label?: ReactNode }[]; empty: string }) {
  const peak = Math.max(1, ...rows.map(row => row.count));
  if (!rows.some(row => row.count)) return <small className="muted">{empty}</small>;
  return <div className="tally">{rows.map(row => {
    const inner = <><span className="row spread"><span className="cut">{row.label ?? row.name}</span><b>{row.count}</b></span>
      <i style={{ width: `${100 * row.count / peak}%`, ...tone(row.color ?? 'var(--accent)') }} /></>;
    return row.run ? <button key={row.name} className="tally-row" disabled={!row.count} onClick={row.run}>{inner}</button> : <div key={row.name} className="tally-row">{inner}</div>;
  })}</div>;
}

// Mastery for every topic or pattern. A row opens the problems behind it.
export function MasteryTable({ groups, open, limit }: { groups: Group[]; open: (name: string) => void; limit?: number }) {
  return <div className="mastery-table">
    <div className="mastery-line mastery-head"><span>Name</span><span>Level</span><span>Score</span><span>Solved</span>
      <span data-wide>Attempts</span><span data-wide>Success</span><span data-wide>Time</span><span data-wide>Due</span></div>
    {groups.slice(0, limit).map(group => <button key={group.name} className="mastery-line" title={`Show the ${plural(group.total, 'problem')} in ${group.name}`} onClick={() => open(group.name)}>
      <b className="cut">{group.name}</b><span><LevelPill level={group.level} thin={group.thin} /></span>
      <span className="score"><span className="meter"><span data-level={group.level} style={{ width: `${group.score}%` }} /></span><small>{group.score}</small></span>
      <span>{group.solved} / {group.total}</span><span data-wide>{group.attempts || '—'}</span><span data-wide>{share(group.rate)}</span>
      <span data-wide>{spent(group.seconds)}</span><span data-wide className={group.due ? 'danger' : ''}>{group.due || '—'}</span>
    </button>)}
  </div>;
}

export function DsaAnalytics({ browse }: Pick<Section, 'browse'>) {
  const { dsa } = useDsa();
  const { today, go } = useStudy();
  const [span, setSpan] = useState<Span>('month');
  const [metric, setMetric] = useState<Metric>('Solved');
  const [by, setBy] = useState<'Topics' | 'Patterns'>('Topics');
  const [order, setOrder] = useState<(typeof orders)[number]>('Most problems');
  const [all, showAll] = useState(false);
  const a = useMemo(() => analyse(dsa, today, span), [dsa, today, span]);
  const rows = useMemo(() => listed(dsa), [dsa.problems, dsa.attempts]);
  const groups = useMemo(() => {
    const list = masteryBy(rows, p => by === 'Topics' ? p.topics : p.patterns, today);
    // An untouched topic has no score to rank, so it goes last either way.
    const started = (group: Group) => Number(group.level === 'Not started');
    return order === 'Most problems' ? list : [...list].sort((x, y) => started(x) - started(y) ||
      (order === 'Weakest first' ? x.score - y.score : y.score - x.score) || y.total - x.total || x.name.localeCompare(y.name));
  }, [rows, by, order, today]);
  if (!rows.length) return <section className="card"><Empty icon={ChartNoAxesColumn} title="Nothing to analyse yet"
    text="Add problems and log your attempts. This page then shows how much you practise, how often you solve them, and which topics need work.">
    <button className="btn primary" onClick={() => go('dsa/problems/new')}>Add a problem</button></Empty></section>;

  const t = a.totals;
  const length = differenceInCalendarDays(parseISO(today), parseISO(a.from)) + 1;
  const kpis: [string, ReactNode, string][] = [
    ['Solved', t.solved, 'for the first time'],
    ['Attempts', t.attempts, t.attempts ? `${spent(Math.round(t.seconds / t.attempts))} each on average` : 'none in this period'],
    ['Time practised', spent(t.seconds), t.days ? `about ${spent(Math.round(t.seconds / t.days))} on an active day` : 'no active days'],
    ['Success rate', share(t.rate), 'of attempts ended solved'],
    ['Solved unaided', share(t.unaided), 'of solves used no help'],
    ['Average solve', spent(t.solveTime), 'when the time was recorded'],
    ['Reviews', t.reviews, t.retention === null ? 'none in this period' : `${share(t.retention)} remembered`],
    t.timed ? ['Inside the limit', `${t.inTime} / ${t.timed}`, 'timed attempts solved in time'] : ['Active days', t.days, `out of ${length}`],
  ];
  const total = rows.length;
  const filterFor = (name: string): Partial<Filter> => by === 'Topics' ? { topics: [name] } : { patterns: [name] };
  return <div className="stack">
    <div className="row spread wrap"><Choice label="Period" value={span} options={spans} names={spanNames} onChange={setSpan} />
      <small className="muted">{format(parseISO(a.from), 'MMM d, yyyy')} to today</small></div>

    <section className="card kpis">{kpis.map(([label, value, about]) => <div key={label}><small className="eyebrow">{label}</small>
      <strong>{value}</strong><small className="muted">{about}</small></div>)}</section>

    <section className="card pad stack">
      <div className="row spread wrap"><div><h2>Activity</h2>
        <small className="muted">{metric === 'Solved' ? 'Problems solved for the first time' : metric === 'Attempts' ? 'Attempts logged' : 'Minutes spent on attempts'}, per {a.unit}</small></div>
        <Choice label="Show" value={metric} options={metrics} onChange={setMetric} /></div>
      <BucketChart buckets={a.buckets} unit={a.unit} metric={metric} />
      {metric === 'Solved' && <div className="row wrap chart-legend">{difficulties.map(level => <small key={level}><i data-level={level} />{level}</small>)}</div>}
    </section>

    <div className="insight-grid">
      <section className="card pad stack"><div><h2>By difficulty</h2><small className="muted">Attempts and times are for this period.</small></div>
        <div className="level-table">
          <div className="level-line mastery-head"><span>Level</span><span>Solved</span><span>Attempts</span><span>Success</span><span>Avg time</span></div>
          {a.difficulty.map(level => <button key={level.name} className="level-line" disabled={!level.total} onClick={() => browse({ difficulty: [level.name] })}>
            <span><span className={`pill ${level.name.toLowerCase()}`}>{level.name}</span></span><span>{level.solved} / {level.total}</span>
            <span>{level.attempts || '—'}</span><span>{share(level.rate)}</span><span>{spent(level.solveTime)}</span></button>)}
        </div>
      </section>

      <section className="card pad stack"><div><h2>Where your problems stand</h2><small className="muted">{plural(total, 'problem')} right now.</small></div>
        <div className="status-bar" role="img" aria-label={a.statuses.map(status => `${status.name} ${status.count}`).join(', ')}>
          {a.statuses.filter(status => status.count).map(status => <span key={status.name} data-status={status.name} style={{ flexGrow: status.count }} />)}</div>
        <div className="status-list">{a.statuses.map(status => <button key={status.name} disabled={!status.count} onClick={() => browse({ status: [status.name] })}>
          <StatusPill status={status.name} /><b>{status.count}</b><small className="muted">{share(status.count / total)}</small></button>)}</div>
      </section>

      <section className="card pad stack"><div><h2>How you solved them</h2><small className="muted">The best way each solved problem has gone so far.</small></div>
        <Tally empty="Nothing solved yet." rows={a.methods.map((entry, i) => ({ name: entry.name, label: methodNames[entry.name], count: entry.count,
          color: ['var(--good)', 'var(--gold)', 'var(--red)', 'var(--muted)'][i], run: () => browse({ method: entry.name }) }))} />
      </section>

      <section className="card pad stack"><div><h2>Revision recall</h2>
        <small className="muted">{t.reviews ? `${share(t.retention)} of ${plural(t.reviews, 'review')} were Good or Easy.` : 'How well reviews went in this period.'}</small></div>
        <Tally empty="No reviews in this period." rows={a.ratings.map((entry, i) => ({ ...entry, color: ['var(--red)', 'var(--gold)', 'var(--good)', '#5a7fb5'][i] }))} />
      </section>

      <section className="card pad stack"><div className="row spread"><div><h2>Mistakes</h2><small className="muted">Written down in this period, by type.</small></div>
        <a className="text-link" href="#dsa/mistakes">Notebook<ArrowRight /></a></div>
        <Tally empty="None written down in this period." rows={a.mistakes.slice(0, 6).map(entry => ({ ...entry, color: 'var(--gold)' }))} />
      </section>
    </div>

    <section className="card pad stack">
      <div className="row spread wrap"><div className="min-w-0"><h2>Mastery by {by === 'Topics' ? 'topic' : 'pattern'}</h2>
        <small className="muted">A score from 0 to 100: how far the problems are, with harder ones and unaided solves counting more. Under three problems a level stays at Practising.</small></div>
        <div className="row wrap"><Choice label="Group by" value={by} options={['Topics', 'Patterns'] as const} onChange={next => {
          setBy(next);
          showAll(false);
        }} />
          <select aria-label="Order" value={order} onChange={e => setOrder(e.target.value as typeof order)}>{orders.map(name => <option key={name}>{name}</option>)}</select></div></div>
      {groups.length > 0 ? <MasteryTable groups={groups} limit={all ? undefined : 12} open={name => browse(filterFor(name))} /> :
        <small className="muted">No problem has a {by === 'Topics' ? 'topic' : 'pattern'} yet. Add them when you edit a problem.</small>}
      {groups.length > 12 && !all && <button className="btn dashed" onClick={() => showAll(true)}>Show all {groups.length}</button>}
    </section>
  </div>;
}
