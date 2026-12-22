'use client';

// The weekly review: a guided look back at one week, with what was left unfinished and what matters in the week ahead.
import { useMemo, useState } from 'react';
import { format, parseISO } from 'date-fns';
import { ArrowRight, ArrowUpRight, BookOpenCheck, CalendarCheck2, Check, ChevronLeft, ChevronRight, CircleAlert, CircleCheck, CodeXml, Layers, Lightbulb, Play, RotateCcw, Target } from 'lucide-react';
import { duration, monday, prettyTime, shift } from '@/lib/study';
import { carryOver, insights, reviewDue, weekReview } from '@/lib/review';
import { useDsa } from './dsa/store';
import { kinds } from './planner';
import { DeleteButton, Header, IconButton, Meter, tone } from './ui';
import { Spinner, useStudy } from './workspace';
import './review.css';

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
const span = (start: string) => {
  const a = parseISO(start), b = parseISO(shift(start, 6));
  return `${format(a, 'MMM d')} – ${format(b, a.getMonth() === b.getMonth() ? 'd, yyyy' : 'MMM d, yyyy')}`;
};
const marks = { good: CircleCheck, care: CircleAlert, note: Lightbulb };

// The two faces of the analytics page.
export function AnalyticsTabs({ active }: { active: 'overview' | 'review' }) {
  const { go } = useStudy();
  return <div className="segmented" role="group" aria-label="Analytics">
    <button className={active === 'overview' ? 'selected' : ''} aria-pressed={active === 'overview'} onClick={() => go('analytics')}>Overview</button>
    <button className={active === 'review' ? 'selected' : ''} aria-pressed={active === 'review'} onClick={() => go('analytics/review')}>Weekly review</button>
  </div>;
}

function ReviewOf({ start }: { start: string }) {
  const { data, today, go, change, notify } = useStudy();
  const records = useDsa();
  const reviews = records.dsa.reviews;
  const current = monday(today);
  const saved = reviews[start];
  const week = useMemo(() => weekReview(data, records.dsa, start, today), [data, records.dsa, start, today]);
  const before = useMemo(() => weekReview(data, records.dsa, shift(start, -7), today), [data, records.dsa, start, today]);
  const said = useMemo(() => insights(data, records.dsa, week, before, today), [data, records.dsa, week, before, today]);
  const [well, setWell] = useState(saved?.well ?? '');
  const [next, setNext] = useState(saved?.change ?? '');
  const [priorities, setPriorities] = useState(() => [0, 1, 2].map(i => saved?.priorities[i] ?? ''));
  const open = week.left.filter(task => !task.carried);
  const carry = (ids: string[]) => {
    let moved = 0;
    if (change(d => { moved = carryOver(d, ids, today); }) && moved) notify(`${plural(moved, 'task')} planned again for the coming week`);
  };
  const daily = data.daily * 60;
  const top = Math.max(daily * 1.3, ...week.perDay);
  const past = Object.values(reviews).sort((a, b) => b.id.localeCompare(a.id)).slice(0, 12);
  const state = saved ? `Reviewed ${format(new Date(saved.saved), 'EEE, MMM d')}` : start === reviewDue(data, reviews, today) ? 'Review waiting' : week.over ? 'Not reviewed' : 'In progress';
  return <div className="page"><Header title="Weekly review" subtitle="How the week went, what was left, and what matters next." actions={<AnalyticsTabs active="review" />} />
    <div className="row wrap review-bar">
      <IconButton label="Previous week" icon={ChevronLeft} className="mini-square" onClick={() => go(`analytics/review/${shift(start, -7)}`)} />
      <IconButton label="Next week" icon={ChevronRight} className="mini-square" disabled={start >= current} onClick={() => go(`analytics/review/${shift(start, 7)}`)} />
      <b>{span(start)}</b><span className={`pill ${saved ? 'positive' : ''}`}>{state}</span><span className="grow" />
      {start !== current && <button className="btn small" onClick={() => go(`analytics/review/${current}`)}>This week</button>}
    </div>
    <section className="card stat-strip">
      <div><small className="eyebrow">Tasks done</small><strong>{week.done}<span> of {week.planned}</span></strong>
        <small className="muted">{week.planned ? `${week.rate}% of what was planned` : 'Nothing was planned'}{before.planned > 0 && ` · ${before.rate}% the week before`}</small></div>
      <div><small className="eyebrow">Not completed</small><strong>{week.missed}</strong>
        <small className="muted">{week.waiting ? `${week.waiting} still waiting` : 'Nothing left waiting'}</small></div>
      <div><small className="eyebrow">Study time</small><strong>{duration(week.seconds)}</strong><small className="muted">of your {data.weekly}h goal</small>
        <Meter value={100 * week.seconds / week.goal} /></div>
      <div><small className="eyebrow">Active days</small><strong>{week.activeDays}<span> of 7</span></strong>
        <small className="muted">{week.best < 0 ? 'No study time logged' : `${format(parseISO(week.days[week.best]), 'EEEE')} was the strongest`}</small></div>
    </section>
    <div className="review-layout"><div className="stack">
      <section className="card pad"><h2>What stood out</h2>
        <ul className="insights">{said.map((line, i) => {
          const Mark = marks[line.kind];
          return <li key={i} className={line.kind}><Mark />{line.text}</li>;
        })}</ul></section>
      <section className="card pad"><div className="row spread wrap"><h2>Day by day</h2><small className="muted">The dashed line is your daily goal of {duration(daily)}</small></div>
        <div className="goal-bars"><div className="goal-line" style={{ bottom: `${100 * daily / top}%` }} />
          {week.days.map((day, i) => <div key={day} title={`${format(parseISO(day), 'EEE, MMM d')} · ${duration(week.perDay[i])}`}>
            <span data-today={day === today} data-met={week.perDay[i] >= daily} style={{ height: `${100 * week.perDay[i] / top}%` }} /><small>{format(parseISO(day), 'EEE')}</small></div>)}
        </div>
        {week.segments.length > 0 && <div className="segment-legend">{week.segments.map(s => <span key={s.key} style={tone(s.color)}><i />{s.name}<b>{duration(s.seconds)}</b></span>)}</div>}
        <div className="stat-chips row wrap mt-4"><span><BookOpenCheck />{plural(week.lessons, 'lecture')} finished</span><span><CodeXml />{plural(week.solved, 'problem')} solved</span>
          <span><RotateCcw />{plural(week.reviews, 'DSA review')}</span><span><Layers />{plural(week.cards, 'flashcard')}</span>
          {week.sessions.length > 0 && <span><Target />{plural(week.sessions.length, 'study session')}</span>}</div>
      </section>
      {week.sessions.length > 0 && <section className="card pad"><h2>Study sessions</h2>
        <div className="mt-3">{week.sessions.map(session => <div key={session.id} className="left-row session-row"><span className="session-mark" aria-hidden><Play /></span>
          <div className="grow min-w-0"><b>{format(parseISO(session.date), 'EEE')} · {format(new Date(session.started), 'h:mm a')} · {duration(session.seconds)} of study</b>
            <small className="muted block">{session.steps.filter(step => step.done).length} of {plural(session.steps.length, 'step')} seen through · planned for {duration(session.minutes * 60)}</small>
            {session.note && <p>{session.note}</p>}</div>
          <DeleteButton label="Delete this session" detail="Only this entry goes. The study time it counted stays in your log."
            onConfirm={() => { if (records.change(d => { delete d.sessions[session.id]; })) notify('Session deleted'); }} /></div>)}</div>
      </section>}
      <section className="card pad"><div className="row spread"><h2>Left unfinished</h2>
        {open.length > 1 && <button className="btn small" onClick={() => carry(open.map(task => task.id))}>Plan all {open.length} again</button>}</div>
        <small className="muted">{week.left.length ? 'Planned again, a task stays on its day as not completed and a fresh copy goes to the same weekday of the coming week.' :
          'Nothing was left over from this week.'}</small>
        {week.left.length > 0 && <div className="mt-3">{week.left.map(task => <div key={task.id} className="left-row" style={tone(kinds[task.type].color)}>
          <span className="review-dot" /><div className="grow min-w-0"><b className="cut block">{task.title}</b>
            <small className="muted">{format(parseISO(task.date), 'EEE')}{task.time && ` · ${prettyTime(task.time)}`} · {duration(task.minutes * 60)} · {task.missed ? 'Not completed' : 'Left waiting'}</small></div>
          {task.carried ? <span className="pill">Planned again</span> : <button className="btn small" aria-label={`Plan ${task.title} again`} onClick={() => carry([task.id])}>Plan again</button>}
        </div>)}</div>}
      </section>
      <form className="card pad stack" onSubmit={event => {
        event.preventDefault();
        const kept = priorities.map(text => text.trim()).filter(Boolean);
        if (records.change(d => {
          d.reviews[start] = { id: start, well: well.trim(), change: next.trim(), priorities: kept, planned: week.planned, done: week.done, missed: week.missed,
            seconds: week.seconds, goal: week.goal, saved: Date.now() };
        })) notify(saved ? 'Review updated' : 'Review saved');
      }}><div><h2>Your notes</h2><small className="muted">A few honest lines now make next week’s review worth reading.</small></div>
        <label>What went well<textarea rows={3} maxLength={4000} value={well} onChange={event => setWell(event.target.value)} /></label>
        <label>What to change<textarea rows={3} maxLength={4000} value={next} onChange={event => setNext(event.target.value)} /></label>
        <div className="state-field"><span aria-hidden>Three priorities for the week ahead</span>
          {priorities.map((text, i) => <input key={i} aria-label={`Priority ${i + 1}`} maxLength={300} value={text} placeholder={['The one thing that must happen', 'Then this', 'And this, if there is time'][i]}
            onChange={event => setPriorities(priorities.map((old, at) => at === i ? event.target.value : old))} />)}</div>
        <div className="row wrap"><button className="btn primary" disabled={records.phase !== 'ready'}><Check />{saved ? 'Update review' : 'Save review'}</button>
          {records.phase !== 'ready' && <small className="muted">Reviews are saved with your records, which are not available yet.</small>}</div>
      </form>
    </div>
    <aside className="card pad"><h2>Past reviews</h2>
      {past.map(old => <button key={old.id} className={`past-week ${old.id === start ? 'selected' : ''}`} onClick={() => go(`analytics/review/${old.id}`)}>
        <b>{span(old.id)}</b><small className="muted">{old.done} of {plural(old.planned, 'task')} · {duration(old.seconds)}</small>
        {old.priorities[0] && <small className="cut block">Next · {old.priorities[0]}</small>}</button>)}
      {!past.length && <p className="muted past-empty">Saved reviews are listed here, so a month from now you can see how the weeks went.</p>}
    </aside></div>
  </div>;
}
export function WeeklyReview() {
  const { data, today, route } = useStudy();
  const { dsa, phase } = useDsa();
  const current = monday(today);
  // The notes of a saved review come with the records, so the page waits for them before it shows the form.
  if (phase === 'loading') return <div className="page"><Header title="Weekly review" subtitle="How the week went, what was left, and what matters next." actions={<AnalyticsTabs active="review" />} />
    <div className="card dsa-wait" role="status"><Spinner />Loading your review…</div></div>;
  const asked = /^\d{4}-\d\d-\d\d$/.test(route[2] ?? '') ? monday(route[2]) : '';
  // Without a week in the address: the one whose review is waiting, or else this week.
  const start = asked && asked <= current ? asked : reviewDue(data, dsa.reviews, today) || current;
  return <ReviewOf key={start} start={start} />;
}

// On the dashboard: a nudge when a review is waiting, and otherwise the priorities written for this week.
export function WeekStrip() {
  const { data, today, go } = useStudy();
  const records = useDsa();
  if (records.phase !== 'ready') return null;
  const current = monday(today);
  const due = reviewDue(data, records.dsa.reviews, today);
  if (due) return <section className="card week-strip"><CalendarCheck2 /><div className="grow min-w-0"><b>{due === current ? 'This week is ready to review' : 'Last week is ready to review'}</b>
    <small className="muted">Ten minutes: how it went, what was left, and what matters next.</small></div>
    <button className="btn ghost small" onClick={() => {
      const week = weekReview(data, records.dsa, due, today);
      records.change(d => {
        d.reviews[due] = { id: due, well: '', change: '', priorities: [], planned: week.planned, done: week.done, missed: week.missed, seconds: week.seconds, goal: week.goal, saved: Date.now() };
      });
    }}>Skip</button>
    <button className="btn primary small" onClick={() => go(`analytics/review/${due}`)}>Start the review<ArrowRight /></button></section>;
  const plan = records.dsa.reviews[shift(current, -7)]?.priorities ?? [];
  if (!plan.length) return null;
  return <section className="card week-strip"><Target /><small className="eyebrow">This week</small><ol>{plan.map((text, i) => <li key={i}>{text}</li>)}</ol>
    <IconButton label="Open the weekly review" icon={ArrowUpRight} className="mini-square" onClick={() => go('analytics/review')} /></section>;
}
