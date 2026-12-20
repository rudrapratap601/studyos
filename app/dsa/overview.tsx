'use client';

// The DSA overview: today's goals, what to do next, topic mastery, recent work and the way into practice.
import { useMemo } from 'react';
import { format, parseISO } from 'date-fns';
import {
  ArrowRight, CalendarPlus, CodeXml, Dumbbell, Flame, Gauge, LifeBuoy, Play, Plus, RotateCcw, Shapes, ShieldCheck, Target, Timer, TrendingUp, TriangleAlert,
  type LucideIcon,
} from 'lucide-react';
import { editSettings, settingsOf, startRevision, type Settings } from '@/lib/dsa';
import { analyse, goalProgress, listed, masteryBy, practiceModes, practicePool, recentActivity, recommend, type Advice } from '@/lib/dsa-insights';
import { useStudy } from '../workspace';
import { Empty, Meter } from '../ui';
import { BucketChart } from './analytics';
import { LevelPill, NumberField, Popover, Ring, agoLabel, plural, share, spent, type Section } from './kit';
import { modeInfo } from './practice';
import { useDsa } from './store';

// Suggestions are keyed by what they are about; the part before the first dash picks the icon.
const adviceIcons: Record<string, LucideIcon> = {
  review: RotateCcw, stuck: LifeBuoy, weak: Dumbbell, unaided: ShieldCheck, mistake: TriangleAlert, schedule: CalendarPlus, shaky: Gauge, step: TrendingUp,
  start: Play, add: Plus,
};
const adviceActions: Record<Advice['action']['kind'], string> = {
  review: 'Start review', problem: 'Open', practice: 'Practise', mistakes: 'Open notebook', schedule: 'Schedule', add: 'Add problem',
};

export function Overview({ open, practise, browse }: Section) {
  const { dsa, change } = useDsa();
  const { today, go, notify } = useStudy();
  const s = settingsOf(dsa);
  const rows = useMemo(() => listed(dsa), [dsa.problems, dsa.attempts]);
  const goals = useMemo(() => goalProgress(dsa, today), [dsa, today]);
  const advice = useMemo(() => recommend(dsa, today).slice(0, 4), [dsa, today]);
  const topics = useMemo(() => masteryBy(rows, p => p.topics, today), [rows, today]);
  const month = useMemo(() => analyse(dsa, today, 'month'), [dsa, today]);
  const events = useMemo(() => recentActivity(dsa, 6), [dsa]);
  const pools = useMemo(() => Object.fromEntries(practiceModes.map(mode => [mode, practicePool(dsa, { mode, difficulty: '', tag: '' }).length])), [dsa]);
  if (!rows.length) return <section className="card"><Empty icon={CodeXml} title="Your DSA tracker starts with one problem"
    text="Add a problem you solved or want to solve. From then on this page shows your goals, what is due and what to work on next.">
    <div className="row wrap"><button className="btn primary" onClick={() => open({ kind: 'problem' })}><Plus />Add your first problem</button>
      <a className="btn" href="#dsa/patterns"><Shapes />Browse the pattern library</a></div></Empty></section>;

  const setGoal = (patch: Partial<Settings['goals']>) => change(d => { Object.assign(editSettings(d).goals, patch); });
  const run = ({ action }: Advice) => {
    if (action.kind === 'review') go('dsa/revision/session');
    else if (action.kind === 'problem') go(`dsa/problems/${action.id}`);
    else if (action.kind === 'practice') practise(action.options);
    else if (action.kind === 'mistakes') go('dsa/mistakes');
    else if (action.kind === 'add') open({ kind: 'problem' });
    else if (change(d => action.ids.forEach(id => d.problems[id] && startRevision(d.problems[id], today, s.intervals)))) {
      notify(`${plural(action.ids.length, 'problem')} scheduled for review`);
    }
  };
  const t = month.totals;
  return <div className="ov-grid">
    <section className="card pad stack ov-today">
      <div className="row spread"><div><h2>Today</h2><small className="muted">{format(parseISO(today), 'EEEE, MMMM d')}</small></div>
        <Popover label="Edit goals" look="icon-btn" align="right" button={<Target />} className="goal-pop"><div className="stack">
          <small className="eyebrow">Your goals</small>
          <NumberField label="Problems to solve a day" value={s.goals.solved} min={0} max={50} save={value => setGoal({ solved: value })} />
          <NumberField label="Minutes to practise a day" value={s.goals.minutes} min={0} max={600} save={value => setGoal({ minutes: value })} />
          <NumberField label="Problems to solve a week" value={s.goals.weekly} min={0} max={300} save={value => setGoal({ weekly: value })} />
          <small className="muted">0 switches a goal off.</small></div></Popover></div>
      <div className="goal-rings">
        <Ring have={goals.solved.have} goal={goals.solved.goal} label="Solved today" />
        <Ring have={goals.minutes.have} goal={goals.minutes.goal} label="Minutes practised" />
        <Ring have={goals.weekly.have} goal={goals.weekly.goal} label="Solved this week" />
      </div>
      <div className="row spread wrap ov-foot">
        <span className="streak row"><Flame />{goals.streak ? `${plural(goals.streak, 'day')} in a row` : 'No streak yet'}</span>
        {goals.reviews.due > 0 ? <a className="text-link" href="#dsa/revision/session">{plural(goals.reviews.due, 'review')} due<ArrowRight /></a> :
          <small className="muted">{goals.reviews.done ? `${plural(goals.reviews.done, 'review')} done today` : 'No reviews due'}</small>}
      </div>
    </section>

    <section className="card pad stack ov-next">
      <div><h2>Do next</h2><small className="muted">Worked out from your own records, most useful first.</small></div>
      <ol className="advice">{advice.map(entry => {
        const Icon = adviceIcons[entry.key.split('-')[0]] ?? ArrowRight;
        return <li key={entry.key}><span className="badge-icon"><Icon /></span>
          <div className="grow min-w-0"><b>{entry.title}</b><small className="muted block">{entry.reason}</small></div>
          <button className="btn small" onClick={() => run(entry)}>{adviceActions[entry.action.kind]}</button></li>;
      })}</ol>
      {!advice.length && <small className="muted">Nothing is waiting. Add a new problem or start a practice session.</small>}
    </section>

    <section className="card pad stack ov-topics">
      <div className="row spread"><div><h2>Topic mastery</h2><small className="muted">How far each topic’s problems are, harder ones counting more.</small></div>
        <a className="text-link" href="#dsa/analytics">All topics<ArrowRight /></a></div>
      {topics.slice(0, 6).map(topic => <button key={topic.name} className="mastery-row" title={`Show the ${plural(topic.total, 'problem')} in ${topic.name}`}
        onClick={() => browse({ topics: [topic.name] })}>
        <span className="row spread"><b className="cut">{topic.name}</b><span className="row"><small className="muted">{topic.solved} / {topic.total} solved</small>
          <LevelPill level={topic.level} thin={topic.thin} /></span></span>
        <span className="meter"><span data-level={topic.level} style={{ width: `${topic.score}%` }} /></span>
      </button>)}
      {!topics.length && <small className="muted">Give your problems topics and each one gets a mastery level here.</small>}
    </section>

    <section className="card pad stack ov-chart">
      <div className="row spread"><div><h2>Last 14 days</h2><small className="muted">Problems solved for the first time, per day.</small></div>
        <a className="text-link" href="#dsa/analytics">Analytics<ArrowRight /></a></div>
      <BucketChart buckets={month.buckets.slice(-14)} unit="day" metric="Solved" tick={key => format(parseISO(key), 'EEEEE')} />
      <div className="ov-month"><small className="eyebrow">Last 30 days</small>
        <dl className="numbers ov-numbers">
          <div><dt>Solved</dt><dd>{t.solved}</dd></div>
          <div><dt>Attempts</dt><dd>{t.attempts}</dd></div>
          <div><dt>Time</dt><dd>{spent(t.seconds)}</dd></div>
          <div><dt>Success</dt><dd>{share(t.rate)}</dd></div>
        </dl></div>
      <div className="ov-levels">{month.difficulty.map((level, i) => <div key={level.name}>
        <div className="row spread"><small>{level.name}</small><small className="muted">{level.solved} / {level.total}</small></div>
        <Meter value={level.total ? 100 * level.solved / level.total : 0} color={['var(--good)', 'var(--gold)', 'var(--red)'][i]} /></div>)}</div>
    </section>

    <section className="card pad stack ov-practice">
      <div><h2>Practise</h2><small className="muted">A short session from your own list. Pick how the problems are chosen.</small></div>
      <div className="mode-list">{practiceModes.map(mode => {
        const { name, about, icon: Icon } = modeInfo[mode];
        return <button key={mode} onClick={() => practise({ mode })}><span className="badge-icon"><Icon /></span>
          <span className="grow min-w-0"><b>{name}</b><small className="muted block">{about}</small></span>
          {mode !== 'tag' && <small className="count">{pools[mode]}</small>}<ArrowRight /></button>;
      })}</div>
    </section>

    <section className="card pad stack ov-recent">
      <div><h2>Recent activity</h2><small className="muted">Your latest attempts and reviews.</small></div>
      {events.map(event => <a key={event.key} className="mistake-line" href={`#dsa/problems/${event.problem}`}>
        <span className="badge-icon">{event.kind === 'review' ? <RotateCcw /> : <Timer />}</span>
        <span className="grow min-w-0"><b className="cut block">{event.title}</b>
          <small className="muted">{[event.kind === 'review' ? 'Review' : 'Attempt', event.seconds > 0 && spent(event.seconds), agoLabel(event.date, today)].filter(Boolean).join(' · ')}</small></span>
        {event.kind === 'review' ? <b data-rating={event.result}>{event.result}</b> : <span className="pill" data-outcome={event.result}>{event.result}</span>}</a>)}
      {!events.length && <small className="muted">Nothing logged yet. Open a problem, start the stopwatch and log how it went.</small>}
    </section>
  </div>;
}
