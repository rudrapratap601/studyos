'use client';

// One problem in full: its solutions, every attempt, the stopwatch, revision and mastery.
import { useEffect, useMemo, useState } from 'react';
import { format, parseISO } from 'date-fns';
import {
  ArrowLeft, ArrowUpRight, Check, Circle, CirclePlay, ExternalLink, EyeOff, FileText, Layers, Pause, Pencil, Play, Plus, RotateCcw, Star, TriangleAlert,
} from 'lucide-react';
import {
  attemptsOf, blankNote, dsaStatuses, helpLabels, isDue, mastery, masteryGoals, method, methodLabels, settingsOf, setStatus,
  startRevision, statsFor, type Attempt, type Problem, type Status,
} from '@/lib/dsa';
import { cardFrom, problemCard } from '@/lib/dsa-cards';
import { findEntry, library } from '@/lib/dsa-patterns';
import { dayKey, locate, stamp } from '@/lib/study';
import { useStudy } from '../workspace';
import { Confirm, Empty, IconButton, Meter } from '../ui';
import { CodeView } from './code';
import type { DsaDialog } from './forms';
import { Confidence, StatusPill, Steps, dueLabel, fmtDay, plural, spent } from './kit';
import { ProblemMentor } from './mentor';
import { elapsed, useElapsed, useStopwatch } from './stopwatch';
import { useDsa } from './store';

type Open = (dialog: DsaDialog) => void;
const tabs = ['Overview', 'Solutions', 'Attempts', 'Mistakes', 'Notes', 'Mentor'] as const;
const fence: Record<string, string> = { 'C++': 'cpp', Java: 'java', Python: 'python', JavaScript: 'javascript', TypeScript: 'typescript', C: 'c', 'C#': 'csharp',
  Go: 'go', Rust: 'rust', Kotlin: 'kotlin', Swift: 'swift', SQL: 'sql' };

// `limit` (seconds) turns the stopwatch into a time limit: it keeps counting past it and says by how much.
// `help` and `after` belong to a practice session: the help already used, and what to do once the attempt is logged.
export function Stopwatch({ p, open, mode = 'Practice', limit = 0, help, after }: {
  p: Problem; open: Open; mode?: Attempt['mode']; limit?: number; help?: Attempt['help']; after?: (attempt: Attempt) => void;
}) {
  const { watch, start, pause, clear } = useStopwatch();
  const mine = watch?.problem === p.id ? watch : null;
  const other = watch && watch.problem !== p.id && (watch.began || watch.banked) ? watch : null;
  const time = useElapsed(mine);
  const [moving, ask] = useState(false);
  const over = limit > 0 && time > limit;
  return <section className="card pad watch-card" data-running={!!mine?.began} data-over={over}>
    <div className="row spread"><h2>{limit ? 'Time limit' : 'Stopwatch'}</h2>
      {mine && time > 0 && <button className="btn small ghost" onClick={clear}><RotateCcw />Reset</button>}</div>
    <div className="watch-time" role="timer" aria-label={`Time on this problem: ${stamp(time)}`}>{stamp(time)}</div>
    {limit > 0 && <div className="watch-limit"><Meter value={100 * time / limit} color={over ? 'var(--red)' : 'var(--accent)'} />
      <small className={over ? 'danger' : 'muted'}>{over ? `${stamp(time - limit)} over the ${stamp(limit)} limit` : `${stamp(limit - time)} left of ${stamp(limit)}`}</small></div>}
    <div className="row"><button className="btn primary grow" onClick={() => mine?.began ? pause() : other ? ask(true) : start(p.id, p.title)}>
      {mine?.began ? <><Pause />Pause</> : <><Play />{time ? 'Resume' : 'Start solving'}</>}</button>
      <button className="btn" onClick={() => {
        pause();
        open({ kind: 'attempt', problem: p.id, seconds: time, fromWatch: !!mine, mode, limit, help, after });
      }}>Log attempt</button></div>
    <small className="muted">{other ? `The stopwatch is on “${other.title}” (${stamp(elapsed(other))}).` : 'Keeps counting while you solve in another tab.'}</small>
    {moving && other && <Confirm title="Move the stopwatch here?" action="Start here" cancel="Leave it"
      detail={`It has ${stamp(elapsed(other))} on “${other.title}”. Log that attempt first if you want to keep the time.`}
      onConfirm={() => {
        start(p.id, p.title);
        ask(false);
      }} onCancel={() => ask(false)} />}
  </section>;
}

function RevisionCard({ p }: { p: Problem }) {
  const { dsa, change } = useDsa();
  const { today, notify } = useStudy();
  const s = settingsOf(dsa);
  const r = p.revision;
  const late = isDue(p, today);
  return <section className="card pad stack rev-card">
    <div className="row spread"><h2>Revision</h2>{r.on && <Steps revision={r} intervals={s.intervals} />}</div>
    {r.on && r.due ? <>
      <div><strong className={`rev-when ${late ? 'danger' : ''}`}>{dueLabel(r.due, today)}</strong>
        <small className="muted block">Next review · {fmtDay(r.due, today)}</small></div>
      <div className="row wrap"><a className={`btn ${late ? 'primary' : ''}`} href={`#dsa/revision/session/${p.id}`}><CirclePlay />Review now</a>
        <input type="date" aria-label="Move the next review" value={r.due} min={today} onChange={e => {
          if (e.target.value) change(d => { d.problems[p.id].revision.due = e.target.value; });
        }} /></div>
      {r.history.length > 0 && <div className="rev-past">{r.history.slice(-4).reverse().map((h, i) => <small key={i} className="row spread">
        <span className="muted">{fmtDay(h.date, today)}</span><b data-rating={h.rating}>{h.rating}</b></small>)}</div>}
      <button className="text-link" onClick={() => {
        if (change(d => { d.problems[p.id].revision.on = false; })) notify('Removed from revision. Its review history is kept.');
      }}>Remove from revision</button>
    </> : <>
      <p className="muted">Not in revision. Add it and it comes back after {s.intervals.slice(0, 4).join(', ')}… days.</p>
      <button className="btn" onClick={() => change(d => { startRevision(d.problems[p.id], today, s.intervals); })}><RotateCcw />Add to revision</button>
    </>}
  </section>;
}

export function ProblemPage({ id, open }: { id: string; open: Open }) {
  const { dsa, change } = useDsa();
  const { data, today, go } = useStudy();
  const p = dsa.problems[id];
  const attempts = useMemo(() => attemptsOf(dsa, id), [dsa.attempts, id]);
  const patterns = useMemo(() => library(dsa), [dsa.patterns]);
  const [tab, setTab] = useState<(typeof tabs)[number]>('Overview');
  const [peek, setPeek] = useState(false);
  useEffect(() => {
    if (!p) go('dsa/problems');
  }, [p, go]);
  if (!p) return null;
  const stats = statsFor(p, attempts);
  const m = mastery(p, attempts);
  const s = settingsOf(dsa);
  const mistakes = Object.values(dsa.mistakes).filter(x => x.problem === id).sort((a, b) => b.created - a.created);
  const notes = Object.values(dsa.notes).filter(n => !n.trashed && n.problems.includes(id)).sort((a, b) => b.updated - a.updated);
  const { course, lesson } = locate(data, p.lesson);
  const insight = attempts.find(a => a.insight.trim());
  const counts = { Overview: 0, Solutions: p.solutions.length, Attempts: attempts.length, Mistakes: mistakes.length, Notes: notes.length, Mentor: 0 };
  // Solutions stay folded while the problem is waiting to be solved again.
  const guarded = (isDue(p, today) || p.status === 'Needs Revision' || p.status === 'Stuck' || p.status === 'Attempting') && !peek;
  const goals: [string, number, number][] = [
    ['Solved unaided on separate days', m.independent, masteryGoals.independent],
    ['Good reviews in a row', m.reviews, masteryGoals.reviews], ['Confidence', m.confidence, masteryGoals.confidence],
  ];
  // One flashcard per problem: the key idea on the back, taken from your latest insight to start with.
  const flashcard = cardFrom(dsa, `problem:${p.id}`);
  const writeUp = () => {
    const tag = fence[s.language] || '';
    const note = { ...blankNote('', `## Problem in my words\n\n## First idea and why it fails\n\n## Key insight\n\n## Solution\n\n\`\`\`${tag}\n\n\`\`\`\n\n## What I would do differently\n`, 'Problem write-up'),
      title: p.title.slice(0, 190), problems: [p.id], tags: p.topics.slice(0, 5) };
    if (change(d => { d.notes[note.id] = note; })) go(`dsa/notebook/${note.id}`);
  };

  return <div className="dp-page">
    <a className="text-link" href="#dsa/problems"><ArrowLeft />All problems</a>
    <header className="card pad dp-hero">
      <div className="min-w-0 grow">
        <div className="row wrap dp-badges"><span className={`pill ${p.difficulty.toLowerCase()}`}>{p.difficulty}</span><StatusPill status={p.status} />
          <small className="muted">{[[p.platform, p.number].filter(Boolean).join(' '), p.sheet].filter(Boolean).join(' · ')}</small></div>
        <h1 className="dp-title">{p.title}</h1>
        {(p.topics.length > 0 || p.patterns.length > 0) && <div className="row wrap dp-tags">
          {p.topics.map(t => <span key={`t${t}`} className="pill">{t}</span>)}
          {p.patterns.map(t => {
            // A pattern that is in the library opens there.
            const entry = findEntry(patterns, t);
            return entry ? <a key={`p${t}`} className="pill pattern" href={`#dsa/patterns/${entry.key}`} title={`Open ${entry.name} in the pattern library`}>{t}</a> :
              <span key={`p${t}`} className="pill pattern">{t}</span>;
          })}</div>}
      </div>
      <div className="row wrap dp-hero-actions">
        <select aria-label="Status" value={p.status} onChange={e => change(d => { setStatus(d, p.id, e.target.value as Status, today); })}>
          {dsaStatuses.map(status => <option key={status}>{status}</option>)}</select>
        <IconButton className={`mini-square ${p.favorite ? 'gold' : ''}`} icon={Star} label={p.favorite ? 'Remove from favorites' : 'Add to favorites'}
          onClick={() => change(d => { d.problems[p.id].favorite = !p.favorite; })} />
        <button className="btn" onClick={() => open({ kind: 'problem', id: p.id })}><Pencil />Edit</button>
        {p.url && <a className="btn primary" href={p.url} target="_blank" rel="noreferrer">Open problem<ExternalLink /></a>}
      </div>
    </header>

    <div className="dp-layout">
      <div className="min-w-0 stack">
        <div className="segmented dp-tabs" role="tablist">{tabs.map(name => <button key={name} role="tab" aria-selected={tab === name}
          className={tab === name ? 'selected' : ''} onClick={() => setTab(name)}>{name}{counts[name] > 0 && <small>{counts[name]}</small>}</button>)}</div>

        {tab === 'Overview' && <section className="card pad stack" role="tabpanel">
          <div><h2>Notes</h2>{p.notes.trim() ? <p className="prose-text">{p.notes}</p> :
            <p className="muted">Nothing written yet. <button className="text-link" onClick={() => open({ kind: 'problem', id: p.id })}>Add notes</button></p>}</div>
          {insight && <div className="insight"><small className="eyebrow">Last insight · {fmtDay(insight.date, today)}</small><p className="prose-text">{insight.insight}</p></div>}
          <button className="text-link" onClick={() => open(flashcard ? { kind: 'card', id: flashcard.id } : { kind: 'card', preset: problemCard(p, attempts) })}>
            <Layers />{flashcard ? 'Open its flashcard' : 'Make a flashcard of the key idea'}</button>
          <dl className="facts">
            <div><dt>Confidence</dt><dd><Confidence value={p.confidence} onChange={confidence => change(d => { d.problems[p.id].confidence = confidence; })} /></dd></div>
            {p.companies.length > 0 && <div><dt>Asked at</dt><dd>{p.companies.join(', ')}</dd></div>}
            {p.tags.length > 0 && <div><dt>Tags</dt><dd className="row wrap">{p.tags.map(t => <span key={t} className="pill">{t}</span>)}</dd></div>}
            {course && lesson && <div><dt>Lecture</dt><dd><a className="text-link" href={`#learn/${course.id}/${lesson.id}`}>{lesson.title}<ArrowUpRight /></a></dd></div>}
            <div><dt>Added</dt><dd>{fmtDay(dayKey(new Date(p.created)), today)}{p.legacy && ' · from the old tracker'}</dd></div>
          </dl>
        </section>}

        {tab === 'Solutions' && <div className="stack" role="tabpanel">
          {guarded && p.solutions.length > 0 ? <section className="card pad"><Empty icon={EyeOff} title="Solutions are folded away"
            text="This problem is waiting to be solved again. Try it first, then compare."><button className="btn" onClick={() => setPeek(true)}>Show {plural(p.solutions.length, 'solution')}</button></Empty></section> :
            p.solutions.map((solution, i) => <section className="card pad stack solution-card" key={solution.id}>
              <div className="row spread"><div className="min-w-0"><h2 className="cut">{solution.title || `Solution ${i + 1}`}</h2>
                <small className="muted">{[solution.kind !== 'Solution' && solution.kind, solution.time && `Time ${solution.time}`, solution.space && `Space ${solution.space}`].filter(Boolean).join(' · ')}</small></div>
                <IconButton icon={Pencil} label={`Edit ${solution.title || `solution ${i + 1}`}`} onClick={() => open({ kind: 'solution', problem: p.id, id: solution.id })} /></div>
              {solution.approach.trim() && <p className="prose-text">{solution.approach}</p>}
              {solution.code.trim() && <CodeView code={solution.code} language={solution.language} />}
            </section>)}
          {!p.solutions.length && <section className="card"><Empty icon={FileText} title="No solution saved" text="Write the approach in your own words and keep the code next to it." /></section>}
          {p.solutions.length < 12 && <button className="btn dashed" onClick={() => open({ kind: 'solution', problem: p.id })}><Plus />Add a solution</button>}
        </div>}

        {tab === 'Attempts' && <section className="card pad stack" role="tabpanel">
          <div className="row spread wrap"><div><h2>Attempt history</h2><small className="muted">Every attempt is kept. Nothing is overwritten.</small></div>
            <button className="btn" onClick={() => open({ kind: 'attempt', problem: p.id })}><Plus />Log attempt</button></div>
          {attempts.length > 0 && <ol className="timeline">{attempts.map(a => <li key={a.id} data-outcome={a.outcome}>
            <div className="row spread"><div className="row wrap timeline-head"><b>{format(parseISO(a.date), 'EEE, MMM d, yyyy')}</b>
              <span className="pill" data-outcome={a.outcome}>{a.outcome}</span>{a.mode === 'Revision' && <span className="pill">Revision</span>}
              <small className="muted">{[a.outcome === 'Solved' ? methodLabels[method(a)] : a.help !== 'None' && helpLabels[a.help], a.seconds > 0 && spent(a.seconds),
                a.limit > 0 && a.seconds > 0 && `${a.seconds <= a.limit ? 'inside' : 'over'} the ${Math.round(a.limit / 60)}-minute limit`,
                a.confidence > 0 && `confidence ${a.confidence}/5`, a.language].filter(Boolean).join(' · ')}</small></div>
              <IconButton icon={Pencil} label={`Edit the attempt from ${format(parseISO(a.date), 'MMM d')}`} onClick={() => open({ kind: 'attempt', problem: p.id, id: a.id })} /></div>
            {([['Tried', a.tried], ['Stuck on', a.stuck], ['Insight', a.insight]] as const).map(([label, text]) => text.trim() &&
              <p key={label} className="prose-text"><small className="eyebrow">{label}</small>{text}</p>)}
          </li>)}</ol>}
          {!attempts.length && <Empty icon={RotateCcw} title="No attempts logged yet" text="Start the stopwatch, solve it, then log how it went." />}
          {p.solved && !attempts.some(a => a.outcome === 'Solved') && <p className="notice">Marked as solved on {fmtDay(p.solved, today)} without a recorded attempt.
            {p.legacy ? ' It came from the old tracker, so earlier history is unknown.' : ''}</p>}
        </section>}

        {tab === 'Mistakes' && <section className="card pad stack" role="tabpanel">
          <div className="row spread wrap"><div><h2>Mistakes on this problem</h2><small className="muted">The same slip twice is a pattern worth fixing.</small></div>
            <button className="btn" onClick={() => open({ kind: 'mistake', problem: p.id })}><Plus />Add mistake</button></div>
          {mistakes.map(x => <button key={x.id} className="mistake-line" onClick={() => open({ kind: 'mistake', id: x.id })}>
            <span className="grow min-w-0"><b className="cut block">{x.title}</b><small className="muted">{x.kind}{x.count > 1 ? ` · ${x.count} times` : ''} · {fmtDay(x.date, today)}</small></span>
            {x.resolved ? <span className="pill positive"><Check />Fixed</span> : <span className="pill">Open</span>}</button>)}
          {!mistakes.length && <Empty icon={TriangleAlert} title="No mistakes recorded" text="When an attempt goes wrong, write down why. That is where the progress is." />}
        </section>}

        {tab === 'Notes' && <section className="card pad stack" role="tabpanel">
          <div className="row spread wrap"><div><h2>Linked notes</h2><small className="muted">Notes from your DSA notebook that mention this problem.</small></div>
            <button className="btn" onClick={writeUp}><Plus />Write it up</button></div>
          {notes.map(n => <a key={n.id} className="mistake-line" href={`#dsa/notebook/${n.id}`}>
            <span className="grow min-w-0"><b className="cut block">{n.title}</b><small className="muted">{n.type} · updated {format(n.updated, 'MMM d')}</small></span><ArrowUpRight /></a>)}
          {!notes.length && <Empty icon={FileText} title="No notes yet" text="A write-up in your own words is the best revision material you can have." />}
        </section>}

        {tab === 'Mentor' && <ProblemMentor p={p} attempts={attempts} open={open} />}
      </div>

      <aside className="stack">
        <Stopwatch p={p} open={open} />
        <RevisionCard p={p} />
        <section className="card pad stack">
          <div className="row spread"><h2>Mastery</h2>{m.met && <span className="pill positive"><Check />Reached</span>}</div>
          <ul className="goal-list">{goals.map(([label, have, need]) => <li key={label} data-done={have >= need}>
            {have >= need ? <Check /> : <Circle />}<span className="grow">{label}</span><b>{Math.min(have, label === 'Confidence' ? 5 : need)} / {label === 'Confidence' ? `${need}+` : need}</b></li>)}</ul>
          {p.status === 'Mastered' && !m.met && <small className="muted">Marked as mastered by hand.</small>}
        </section>
        <section className="card pad">
          <h2>In numbers</h2>
          <dl className="numbers">
            <div><dt>Attempts</dt><dd>{stats.attempts}</dd></div><div><dt>Time spent</dt><dd>{spent(stats.seconds)}</dd></div>
            <div><dt>Fastest solve</dt><dd>{spent(stats.fastest)}</dd></div><div><dt>Average</dt><dd>{spent(stats.average)}</dd></div>
            <div><dt>First solved</dt><dd>{fmtDay(p.solved, today)}</dd></div><div><dt>Last attempt</dt><dd>{fmtDay(stats.last, today)}</dd></div>
          </dl>
          {stats.method && <small className="muted block mt-3">{methodLabels[stats.method]}</small>}
        </section>
      </aside>
    </div>
  </div>;
}
