'use client';

// Practice sessions: a short run of problems picked by mode, optionally against the clock and with the tags hidden.
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  ArrowLeft, Check, CirclePlay, CodeXml, Dumbbell, ExternalLink, Eye, EyeOff, Flag, Hourglass, Lightbulb, PartyPopper, ShieldCheck, Shuffle, SkipForward, Tag,
  type LucideIcon,
} from 'lucide-react';
import { attemptsOf, helpLabels, settingsOf, tally, type Attempt, type Help } from '@/lib/dsa';
import { practiceModes, practicePool, practiceQueue, type PracticeMode, type PracticeOptions } from '@/lib/dsa-insights';
import { findEntry, library } from '@/lib/dsa-patterns';
import { difficulties } from '@/lib/study';
import { useStudy } from '../workspace';
import { Empty } from '../ui';
import { CodeView } from './code';
import { Choice, Field, plural, spent, type Section } from './kit';
import { Stopwatch } from './problem';
import { elapsed, useStopwatch } from './stopwatch';
import { useDsa } from './store';

export const modeInfo: Record<PracticeMode, { name: string; about: string; icon: LucideIcon; none: string }> = {
  random: { name: 'Random mix', icon: Shuffle, about: 'Anything you have not mastered, unsolved problems first.', none: 'No problem matches. Add problems, or pick another difficulty.' },
  weak: { name: 'Weak topics', icon: Dumbbell, about: 'Starts with the topics you score lowest in.', none: 'No problem matches. Add problems, or pick another difficulty.' },
  backlog: { name: 'Unfinished', icon: Hourglass, about: 'Problems you started or got stuck on, oldest first.', none: 'Nothing is left unfinished here. Pick another mode.' },
  unaided: { name: 'Without help', icon: ShieldCheck, about: 'Solved with a hint or the solution before. This time, alone.', none: 'Nothing here was solved with help. Pick another mode.' },
  tag: { name: 'One topic or pattern', icon: Tag, about: 'Stay on one idea until it is routine.', none: 'No unmastered problem carries this topic or pattern.' },
};
type Result = { id: string; title: string; outcome: Attempt['outcome'] | 'Skipped'; seconds: number; help: Help };
// `hints` and `shown` belong to the problem being solved: how many hints were opened, and whether the solution was.
type Session = { options: PracticeOptions; timed: boolean; blind: boolean; ids: string[]; results: Result[]; hints: number; shown: boolean };
type Setup = PracticeOptions & { timed: boolean; blind: boolean };

// The session lives in this tab, so a refresh, or a detour to another page, picks it up where it was.
const slot = (space: string) => `studyos.dsa.practice.${space}`;
function stored(space: string): Session | null {
  try {
    const saved = JSON.parse(sessionStorage.getItem(slot(space)) || 'null');
    return saved && Array.isArray(saved.ids) && Array.isArray(saved.results) && saved.options ? saved : null;
  } catch {
    return null;
  }
}

function Plan({ first, running, resume, start }: { first: Setup; running: string; resume: () => void; start: (setup: Setup) => void }) {
  const { dsa } = useDsa();
  const { go } = useStudy();
  const s = settingsOf(dsa);
  const problems = useMemo(() => Object.values(dsa.problems), [dsa.problems]);
  const topics = useMemo(() => tally(problems, p => p.topics), [problems]);
  const patterns = useMemo(() => tally(problems, p => p.patterns), [problems]);
  const [form, setForm] = useState<Setup>(first);
  const set = (patch: Partial<Setup>) => setForm({ ...form, ...patch });
  const pool = useMemo(() => practicePool(dsa, form).length, [dsa, form.mode, form.difficulty, form.tag]);
  const counts = [...new Set([1, 3, 5, 10, form.count])].sort((a, b) => a - b).map(String);
  if (!problems.length) return <section className="card"><Empty icon={CodeXml} title="Add problems before you practise"
    text="A session draws on your own problem list. Add the problems you are working through, then come back.">
    <button className="btn primary" onClick={() => go('dsa/problems/new')}>Add a problem</button></Empty></section>;
  return <section className="card pad stack practice-plan">
    <div><h1 className="dp-title">Practice session</h1>
      <p className="muted">A short run of problems from your own list. Log each attempt as you go and the tracker keeps the rest up to date.</p></div>
    {running && <p className="notice row spread wrap"><span>{running}</span><button className="btn small" onClick={resume}>Resume it</button></p>}
    <Field label="What to practise"><div className="mode-options" role="radiogroup" aria-label="Practice mode">
      {practiceModes.map(mode => {
        const { name, about, icon: Icon } = modeInfo[mode];
        return <button key={mode} type="button" role="radio" aria-checked={form.mode === mode} className={form.mode === mode ? 'selected' : ''}
          onClick={() => set({ mode, tag: mode === 'tag' ? form.tag || topics[0]?.name || patterns[0]?.name || '' : form.tag })}><Icon /><b>{name}</b><small>{about}</small></button>;
      })}</div></Field>
    {form.mode === 'tag' && <label>Topic or pattern<select value={form.tag} onChange={e => set({ tag: e.target.value })}>
      {!form.tag && <option value="">Choose one</option>}
      {form.tag && ![...topics, ...patterns].some(entry => entry.name.toLowerCase() === form.tag.toLowerCase()) && <option>{form.tag}</option>}
      {topics.length > 0 && <optgroup label="Topics">{topics.map(entry => <option key={entry.name} value={entry.name}>{entry.name} · {entry.count}</option>)}</optgroup>}
      {patterns.length > 0 && <optgroup label="Patterns">{patterns.map(entry => <option key={entry.name} value={entry.name}>{entry.name} · {entry.count}</option>)}</optgroup>}
    </select></label>}
    <div className="pair"><Field label="How many problems"><Choice label="How many problems" value={String(form.count)} options={counts} onChange={count => set({ count: +count })} /></Field>
      <Field label="Difficulty"><Choice label="Difficulty" value={form.difficulty || 'Any'} options={['Any', ...difficulties] as const}
        onChange={level => set({ difficulty: level === 'Any' ? '' : level })} /></Field></div>
    <label className="check"><input type="checkbox" checked={form.timed} onChange={e => set({ timed: e.target.checked })} />
      <span>Against the clock<small className="muted block">Easy {s.limits.Easy}, Medium {s.limits.Medium}, Hard {s.limits.Hard} minutes. Change these in DSA settings.</small></span></label>
    <label className="check"><input type="checkbox" checked={form.blind} onChange={e => set({ blind: e.target.checked })} />
      <span>Hide topics and patterns<small className="muted block">As in an interview: you work out what kind of problem it is. Each hint you open counts as help.</small></span></label>
    <footer className="form-foot"><small className={pool ? 'muted' : 'error'}>{pool ? `${plural(pool, 'problem')} to draw from` : modeInfo[form.mode].none}</small><span className="grow" />
      <button className="btn primary" disabled={!pool} onClick={() => start(form)}><CirclePlay />Start with {plural(Math.min(pool, form.count), 'problem')}</button></footer>
  </section>;
}

export function Practice({ preset, started, open }: { preset?: Partial<PracticeOptions>; started: () => void; open: Section['open'] }) {
  const { dsa } = useDsa();
  const { space } = useStudy();
  const { watch, pause, clear } = useStopwatch();
  const s = settingsOf(dsa);
  const [session, setSession] = useState<Session | null>(() => stored(space));
  // A preset means someone asked for a new session, even while one is running.
  const [planning, plan] = useState(() => !!preset || !stored(space));
  const [again, setAgain] = useState<Setup>();
  const patterns = useMemo(() => library(dsa), [dsa.patterns]);
  const save = (next: Session | null) => {
    setSession(next);
    try {
      if (next) sessionStorage.setItem(slot(space), JSON.stringify(next));
      else sessionStorage.removeItem(slot(space));
    } catch {}
  };
  const at = session?.results.length ?? 0;
  const p = session ? dsa.problems[session.ids[at]] : undefined;
  const finished = !!session && at >= session.ids.length;
  // A problem deleted while the session was open drops out of it.
  useEffect(() => {
    if (session && !finished && !p) save({ ...session, ids: session.ids.filter((id, i) => i < at || dsa.problems[id]) });
  });

  if (planning || !session) return <div className="session">
    <a className="text-link" href="#dsa/overview"><ArrowLeft />Overview</a>
    <Plan key={JSON.stringify(again ?? preset ?? {})} first={{ mode: 'random', count: 5, difficulty: '', tag: '', timed: false, blind: false, ...preset, ...again }}
      running={session && !finished ? `A session is in progress: ${at} of ${session.ids.length} done. Starting a new one replaces it.` : ''}
      resume={() => plan(false)} start={setup => {
        const { timed, blind, ...options } = setup;
        const ids = practiceQueue(dsa, options);
        if (!ids.length) return;
        save({ options, timed, blind, ids, results: [], hints: 0, shown: false });
        plan(false);
        started();
        window.scrollTo(0, 0);
      }} />
  </div>;

  const title = `${modeInfo[session.options.mode].name}${session.options.mode === 'tag' ? ` · ${session.options.tag}` : ''}`;
  if (finished) {
    const solved = session.results.filter(result => result.outcome === 'Solved').length;
    const seconds = session.results.reduce((n, result) => n + result.seconds, 0);
    return <div className="session">
      <a className="text-link" href="#dsa/overview"><ArrowLeft />Overview</a>
      <section className="card pad stack">
        <Empty icon={session.results.length ? PartyPopper : Check} title={session.results.length ? `Session complete · ${solved} of ${session.results.length} solved` : 'Session ended'}
          text={session.results.length ? `${title}${seconds ? ` · ${spent(seconds)} on the clock` : ''}` : 'No problem was attempted.'}>
          <div className="row wrap"><button className="btn primary" onClick={() => {
            setAgain({ ...session.options, timed: session.timed, blind: session.blind });
            save(null);
            plan(true);
          }}><CirclePlay />Practise again</button><a className="btn" href="#dsa/overview">Back to the overview</a></div></Empty>
        {session.results.length > 0 && <div className="result-list">{session.results.map((result, i) => <a key={i} className="mistake-line" href={`#dsa/problems/${result.id}`}>
          <span className="grow min-w-0"><b className="cut block">{result.title}</b>
            <small className="muted">{[result.seconds > 0 && spent(result.seconds), result.help !== 'None' && helpLabels[result.help]].filter(Boolean).join(' · ') || (result.outcome === 'Skipped' ? 'Not attempted' : 'No time recorded')}</small></span>
          <span className="pill" data-outcome={result.outcome}>{result.outcome}</span></a>)}</div>}
      </section>
    </div>;
  }
  if (!p) return null;

  const mine = watch?.problem === p.id ? watch : null;
  const limit = session.timed ? s.limits[p.difficulty] * 60 : 0;
  const help: Help = session.shown ? 'Solution' : session.hints > 0 ? 'Hint' : 'None';
  const insight = attemptsOf(dsa, p.id).find(a => a.insight.trim());
  const entry = p.patterns.map(name => findEntry(patterns, name)).find(Boolean);
  const hints: { title: string; body: ReactNode }[] = [
    ...(session.blind && p.topics.length ? [{ title: 'Topic', body: <div className="row wrap hint-row">{p.topics.map(t => <span key={t} className="pill">{t}</span>)}</div> }] : []),
    ...(p.patterns.length ? [{ title: 'Pattern', body: <><div className="row wrap hint-row">{p.patterns.map(t => <span key={t} className="pill pattern">{t}</span>)}</div>
      {entry && <p className="prose-text">{entry.summary}</p>}</> }] : []),
    ...(insight ? [{ title: 'Your last insight', body: <p className="prose-text">{insight.insight}</p> }] : []),
  ];
  const advance = (result: Result) => {
    save({ ...session, results: [...session.results, result], hints: 0, shown: false });
    window.scrollTo(0, 0);
  };
  const after = (a: Attempt) => advance({ id: p.id, title: p.title, outcome: a.outcome, seconds: a.seconds, help: a.help });
  const log = () => {
    pause();
    open({ kind: 'attempt', problem: p.id, seconds: elapsed(mine), fromWatch: !!mine, mode: 'Practice', limit, help, after });
  };
  const skip = () => {
    if (mine) clear();
    advance({ id: p.id, title: p.title, outcome: 'Skipped', seconds: 0, help: 'None' });
  };
  return <div className="session">
    <div className="row spread wrap"><a className="text-link" href="#dsa/overview"><ArrowLeft />Overview</a>
      <div className="row"><small className="muted">{at + 1} of {session.ids.length} · {title}</small>
        <button className="btn small ghost" onClick={() => save({ ...session, ids: session.ids.slice(0, at) })}><Flag />End session</button></div></div>
    <div className="meter session-bar" role="progressbar" aria-label="Session progress" aria-valuenow={Math.round(100 * at / session.ids.length)}>
      <span style={{ width: `${100 * at / session.ids.length}%` }} /></div>
    <div className="session-layout">
      <section className="card pad stack session-card">
        <div className="row wrap"><span className={`pill ${p.difficulty.toLowerCase()}`}>{p.difficulty}</span>
          {session.blind ? <span className="pill"><EyeOff />Tags hidden</span> : p.topics.map(t => <span key={t} className="pill">{t}</span>)}
          <small className="muted">{[p.platform, p.number].filter(Boolean).join(' ')}</small></div>
        <h1 className="dp-title">{p.title}</h1>
        <div className="row wrap">
          {p.url && <a className="btn" href={p.url} target="_blank" rel="noreferrer">Open problem<ExternalLink /></a>}
          {session.hints < hints.length && <button className="btn ghost" onClick={() => save({ ...session, hints: session.hints + 1 })}>
            <Lightbulb />Show a hint · {session.hints + 1} of {hints.length}</button>}
          <button className="btn ghost" onClick={skip}><SkipForward />Skip</button>
        </div>
        {hints.slice(0, session.hints).map((hint, i) => <div key={hint.title} className="insight"><small className="eyebrow">Hint {i + 1} · {hint.title}</small>{hint.body}</div>)}
        {!session.shown ? <div className="recall">
          <h2>Solve it before you look</h2>
          <p className="muted">{limit ? `You have ${limit / 60} minutes. Start the clock, open the problem and solve it there.` : 'Start the stopwatch, open the problem and solve it there.'} Then log how it went.</p>
          <div className="row wrap"><button className="btn primary" onClick={log}><Check />Log attempt</button>
            <button className="btn" onClick={() => save({ ...session, shown: true })}><Eye />Show the solution</button></div>
        </div> : <div className="stack revealed">
          {p.solutions.map((solution, i) => <div key={solution.id} className="stack">
            <div><h2>{solution.title || `Solution ${i + 1}`}</h2>
              <small className="muted">{[solution.kind !== 'Solution' && solution.kind, solution.time && `Time ${solution.time}`, solution.space && `Space ${solution.space}`].filter(Boolean).join(' · ')}</small></div>
            {solution.approach.trim() && <p className="prose-text">{solution.approach}</p>}
            {solution.code.trim() && <CodeView code={solution.code} language={solution.language} />}
          </div>)}
          {!p.solutions.length && <p className="notice">No solution is saved for this problem. {p.notes.trim() ? 'Your notes:' : 'Read the editorial, then save what you learn on the problem page.'}</p>}
          {!p.solutions.length && p.notes.trim() && <p className="prose-text">{p.notes}</p>}
          <div className="rate-box"><small className="muted">Opening the solution is recorded as help, so this problem comes back for another try.</small>
            <button className="btn primary" onClick={log}><Check />Log attempt</button></div>
        </div>}
      </section>
      <aside className="stack"><Stopwatch p={p} open={open} limit={limit} help={help} after={after} />
        <section className="card pad stack"><h2>This session</h2>
          {session.results.map((result, i) => <small key={i} className="row spread"><span className="cut muted">{result.title}</span><b data-outcome={result.outcome}>{result.outcome}</b></small>)}
          {!session.results.length && <small className="muted">{plural(session.ids.length, 'problem')} to go{session.timed ? ', each against the clock' : ''}.</small>}
          {session.results.length > 0 && <small className="muted">{plural(session.ids.length - at, 'problem')} left</small>}
        </section>
      </aside>
    </div>
  </div>;
}
