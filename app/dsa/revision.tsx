'use client';

// Spaced revision: what is due, what is coming, and a focused session that keeps the solution hidden until you ask for it.
import { useEffect, useMemo, useState } from 'react';
import { format, parseISO } from 'date-fns';
import { ArrowLeft, CalendarClock, Check, ExternalLink, Eye, Lightbulb, PartyPopper, RotateCcw, SkipForward } from 'lucide-react';
import { attemptsOf, dueProblems, nextReview, ratings, review, settingsOf, startRevision, type Problem, type Rating } from '@/lib/dsa';
import { shift } from '@/lib/study';
import { useStudy } from '../workspace';
import { Empty } from '../ui';
import { CodeView } from './code';
import type { DsaDialog } from './forms';
import { Popover, StatusPill, Steps, dueLabel, fmtDay, plural } from './kit';
import { Stopwatch } from './problem';
import { useDsa } from './store';

type Open = (dialog: DsaDialog) => void;
const about: Record<Rating, string> = { Forgot: 'Could not recall it', Hard: 'Got there with effort', Good: 'Recalled it', Easy: 'Instant' };
const gap = (days: number) => days === 1 ? '1 day' : days < 30 ? `${days} days` : days % 30 ? `${days} days` : days === 30 ? '1 month' : `${days / 30} months`;

function Move({ p }: { p: Problem }) {
  const { change } = useDsa();
  const { today, notify } = useStudy();
  const move = (due: string, close: () => void) => {
    if (!due) return;
    change(d => { d.problems[p.id].revision.due = due; });
    close();
  };
  return <Popover label={`Move the review of ${p.title}`} align="right" look="icon-btn" button={<CalendarClock />} className="move-pop">{close => <div className="stack">
    <small className="eyebrow">Move this review</small>
    <div className="row wrap">{([['Tomorrow', 1], ['In 3 days', 3], ['In a week', 7]] as const).map(([label, days]) =>
      <button key={label} className="btn small" onClick={() => move(shift(today, days), close)}>{label}</button>)}</div>
    <label>Or pick a date<input type="date" min={today} defaultValue={p.revision.due} onChange={e => move(e.target.value, close)} /></label>
    <button className="text-link" onClick={() => {
      if (change(d => { d.problems[p.id].revision.on = false; })) notify('Removed from revision. Its review history is kept.');
      close();
    }}>Remove from revision</button>
  </div>}</Popover>;
}

export function RevisionQueue() {
  const { dsa, change } = useDsa();
  const { today, go, notify } = useStudy();
  const s = settingsOf(dsa);
  const problems = useMemo(() => Object.values(dsa.problems), [dsa.problems]);
  const due = useMemo(() => dueProblems(dsa, today), [dsa, today]);
  const later = problems.filter(p => p.revision.on && p.revision.due > today).sort((a, b) => a.revision.due.localeCompare(b.revision.due) || a.title.localeCompare(b.title));
  const loose = problems.filter(p => p.status === 'Needs Revision' && !p.revision.on);
  const reviewed = problems.filter(p => p.revision.history.some(h => h.date === today)).length;
  const week = later.filter(p => p.revision.due <= shift(today, 7)).length;
  const days = Array.from({ length: 14 }, (_, i) => shift(today, i));
  const load = days.map((date, i) => i ? later.filter(p => p.revision.due === date).length : due.length);
  const peak = Math.max(1, ...load);
  const line = (p: Problem, ready: boolean) => <div className="rev-row" key={p.id}>
    <a className="min-w-0 grow" href={`#dsa/problems/${p.id}`}><b className="cut block">{p.title}</b>
      <small className="muted cut block">{[p.difficulty, ...p.topics.slice(0, 3)].join(' · ')}</small></a>
    <Steps revision={p.revision} intervals={s.intervals} />
    <small className={`rev-due ${ready && p.revision.due < today ? 'danger' : 'muted'}`}>{dueLabel(p.revision.due, today)}</small>
    <Move p={p} />
    {ready && <a className="btn small" href={`#dsa/revision/session/${p.id}`}>Review</a>}
  </div>;
  if (!problems.some(p => p.revision.on) && !loose.length) return <section className="card"><Empty icon={RotateCcw} title="Nothing to revise yet"
    text={`Solve a problem and it comes back after ${s.intervals.join(', ')} days, so it moves from short-term memory to something you can rely on.`}>
    <button className="btn" onClick={() => go('dsa/problems')}>Go to problems</button></Empty></section>;
  return <div className="stack">
    <section className="card pad rev-summary">
      <div className="rev-stats">
        {([['Due now', due.length, due.length ? 'accent' : ''], ['Overdue', due.filter(p => p.revision.due < today).length, ''],
          ['Next 7 days', week, ''], ['Reviewed today', reviewed, 'good']] as const).map(([label, value, tone]) =>
          <div key={label} data-tone={tone}><small className="eyebrow">{label}</small><strong>{value}</strong></div>)}
      </div>
      <div className="rev-load" role="img" aria-label={`Reviews over the next two weeks: ${load.join(', ')}`}>
        {days.map((date, i) => <div key={date} title={`${format(parseISO(date), 'EEE, MMM d')} · ${plural(load[i], 'review')}`}>
          <span data-today={!i} style={{ height: `${load[i] ? Math.max(12, 100 * load[i] / peak) : 0}%` }} /><small>{format(parseISO(date), 'EEEEE')}</small></div>)}
      </div>
    </section>

    <section className="card pad">
      <div className="mb-3"><h2>Due now</h2><small className="muted">{due.length ? 'Recall the idea before you look at your solution.' : 'You are up to date.'}</small></div>
      {due.map(p => line(p, true))}
      {!due.length && <Empty icon={Check} title="All caught up" text={later.length ? `Next review ${dueLabel(later[0].revision.due, today).toLowerCase()}.` : 'Nothing is scheduled.'} />}
    </section>

    {loose.length > 0 && <section className="card pad">
      <div className="row spread wrap mb-3"><div><h2>Needs revision, not scheduled</h2><small className="muted">These are marked for revision but have no review date.</small></div>
        <button className="btn" onClick={() => {
          if (change(d => loose.forEach(p => startRevision(d.problems[p.id], today, s.intervals)))) notify(`${plural(loose.length, 'problem')} scheduled for tomorrow`);
        }}>Schedule all</button></div>
      {loose.map(p => <div className="rev-row" key={p.id}><a className="min-w-0 grow" href={`#dsa/problems/${p.id}`}><b className="cut block">{p.title}</b>
        <small className="muted">{p.difficulty}</small></a>
        <button className="btn small" onClick={() => change(d => { startRevision(d.problems[p.id], today, s.intervals); })}>Schedule</button></div>)}
    </section>}

    {later.length > 0 && <section className="card pad">
      <h2 className="mb-3">Coming up</h2>
      {later.slice(0, 60).map(p => line(p, false))}
      {later.length > 60 && <small className="muted block mt-3">And {later.length - 60} more further out.</small>}
    </section>}
  </div>;
}

// One problem at a time. `only` reviews a single problem, whether or not it is due yet.
export function RevisionSession({ only, open }: { only?: string; open: Open }) {
  const { dsa, change } = useDsa();
  const { today, notify } = useStudy();
  const s = settingsOf(dsa);
  const [queue, setQueue] = useState(() => only && dsa.problems[only] ? [only] : dueProblems(dsa, today).map(p => p.id));
  const [done, setDone] = useState<Rating[]>([]);
  const [shown, reveal] = useState(false);
  const [hints, hint] = useState(false);
  const p = dsa.problems[queue[0]];
  const total = done.length + queue.length;
  const next = (rest: string[]) => {
    setQueue(rest);
    reveal(false);
    hint(false);
    window.scrollTo(0, 0);
  };
  const rate = (rating: Rating) => {
    if (!p) return;
    const wait = nextReview(p.revision, rating, today, s.intervals).days;
    let status = p.status;
    if (!change(d => { status = review(d, p.id, rating, today) ?? status; })) return;
    notify(status === 'Mastered' && p.status !== 'Mastered' ? `Mastered: ${p.title}` : `Back in ${gap(wait)}`);
    setDone([...done, rating]);
    next(queue.slice(1));
  };
  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement;
      if (event.ctrlKey || event.metaKey || event.altKey || target.closest('input, textarea, select, [contenteditable], [role="dialog"], [role="alertdialog"]')) return;
      if (event.key === ' ' && !shown && target.tagName !== 'BUTTON' && target.tagName !== 'A') {
        event.preventDefault();
        reveal(true);
      }
      const index = ['1', '2', '3', '4'].indexOf(event.key);
      if (index >= 0) rate(ratings[index]);
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  });
  // A problem deleted in another tab simply drops out of the queue.
  useEffect(() => {
    if (queue.length && !p) setQueue(queue.slice(1));
  }, [queue, p]);

  if (!queue.length) return <div className="session">
    <a className="text-link" href="#dsa/revision"><ArrowLeft />Revision</a>
    <section className="card"><Empty icon={done.length ? PartyPopper : Check} title={done.length ? `Session complete · ${plural(done.length, 'review')}` : 'Nothing is due right now'}
      text={done.length ? ratings.filter(r => done.includes(r)).map(r => `${done.filter(x => x === r).length} ${r.toLowerCase()}`).join(' · ') : 'Come back when the next review is due.'}>
      <a className="btn primary" href="#dsa/revision">Back to revision</a></Empty></section>
  </div>;
  if (!p) return null;
  const attempts = attemptsOf(dsa, p.id);
  const insight = attempts.find(a => a.insight.trim());
  const mistakes = Object.values(dsa.mistakes).filter(m => m.problem === p.id && !m.resolved);
  return <div className="session">
    <div className="row spread"><a className="text-link" href="#dsa/revision"><ArrowLeft />Revision</a>
      <small className="muted">{done.length + 1} of {total}</small></div>
    <div className="meter session-bar" role="progressbar" aria-label="Session progress" aria-valuenow={Math.round(100 * done.length / total)}>
      <span style={{ width: `${100 * done.length / total}%` }} /></div>
    <div className="session-layout">
      <section className="card pad stack session-card">
        <div className="row wrap"><span className={`pill ${p.difficulty.toLowerCase()}`}>{p.difficulty}</span><StatusPill status={p.status} />
          <Steps revision={p.revision} intervals={s.intervals} />
          {p.revision.due && <small className="muted">Due {fmtDay(p.revision.due, today)}</small>}</div>
        <h1 className="dp-title">{p.title}</h1>
        <div className="row wrap">
          {p.url && <a className="btn" href={p.url} target="_blank" rel="noreferrer">Open problem<ExternalLink /></a>}
          {!hints && (p.topics.length > 0 || p.patterns.length > 0) && <button className="btn ghost" onClick={() => hint(true)}><Lightbulb />Show a hint</button>}
          {queue.length > 1 && <button className="btn ghost" onClick={() => next([...queue.slice(1), queue[0]])}><SkipForward />Skip for now</button>}
        </div>
        {hints && <div className="row wrap hint-row"><small className="eyebrow">Hint</small>{p.topics.map(t => <span key={`t${t}`} className="pill">{t}</span>)}
          {p.patterns.map(t => <span key={`p${t}`} className="pill pattern">{t}</span>)}</div>}
        {!shown ? <div className="recall">
          <h2>Recall it before you look</h2>
          <p className="muted">Say the approach out loud, or solve it again against the clock. Then check yourself.</p>
          <button className="btn primary" onClick={() => reveal(true)}><Eye />Show my solution</button>
        </div> : <div className="stack revealed">
          {p.solutions.map((solution, i) => <div key={solution.id} className="stack">
            <div><h2>{solution.title || `Solution ${i + 1}`}</h2>
              <small className="muted">{[solution.kind !== 'Solution' && solution.kind, solution.time && `Time ${solution.time}`, solution.space && `Space ${solution.space}`].filter(Boolean).join(' · ')}</small></div>
            {solution.approach.trim() && <p className="prose-text">{solution.approach}</p>}
            {solution.code.trim() && <CodeView code={solution.code} language={solution.language} />}
          </div>)}
          {!p.solutions.length && <p className="notice">No solution is saved for this problem. {p.notes.trim() ? 'Your notes:' : 'Add one from the problem page so there is something to check against.'}</p>}
          {!p.solutions.length && p.notes.trim() && <p className="prose-text">{p.notes}</p>}
          {insight && <div className="insight"><small className="eyebrow">Your last insight</small><p className="prose-text">{insight.insight}</p></div>}
          {mistakes.length > 0 && <div className="insight warn"><small className="eyebrow">Watch out for</small>
            <ul>{mistakes.map(m => <li key={m.id}>{m.title}</li>)}</ul></div>}
        </div>}
        <div className="rate-box">
          <small className="eyebrow">How well did you remember it?</small>
          <div className="rate-row">{ratings.map((rating, i) => <button key={rating} data-rating={rating} onClick={() => rate(rating)} title={`${about[rating]} · key ${i + 1}`}>
            <b>{rating}</b><small>{gap(nextReview(p.revision, rating, today, s.intervals).days)}</small></button>)}</div>
          <small className="muted">Keys 1 to 4 rate; Space shows the solution. The next review counts from today.</small>
        </div>
      </section>
      <aside className="stack"><Stopwatch p={p} open={open} mode="Revision" />
        <section className="card pad stack"><h2>Last time</h2>
          {p.revision.history.length ? p.revision.history.slice(-3).reverse().map((h, i) => <small key={i} className="row spread">
            <span className="muted">{fmtDay(h.date, today)}</span><b data-rating={h.rating}>{h.rating}</b></small>) : <small className="muted">First review of this problem.</small>}
          <small className="muted">{plural(attempts.length, 'attempt')} logged</small></section>
      </aside>
    </div>
  </div>;
}
