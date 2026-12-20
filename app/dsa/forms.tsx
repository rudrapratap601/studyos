'use client';

// The DSA dialogs: add or edit a problem, a solution, an attempt and a mistake.
import { useMemo, useRef, useState, type ReactNode } from 'react';
import { format, isMatch } from 'date-fns';
import { ArrowUpRight, Plus, Star, X } from 'lucide-react';
import {
  attemptsOf, blankAttempt, blankMistake, blankProblem, blankRevision, blankSolution, dsaStatuses, helpLabels, helps, logAttempt, method,
  methodLabels, mistakeKinds, outcomes, readProblemUrl, removeAttempt, removeProblem, settingsOf, settle, sheetIdeas, solutionKinds,
  startRevision, statusAfterAttempt, tally, topicIdeas, type Attempt, type Dsa, type Mistake, type Problem, type Solution, type Status,
} from '@/lib/dsa';
import type { CardDraft } from '@/lib/dsa-cards';
import { library } from '@/lib/dsa-patterns';
import { allSheets } from '@/lib/dsa-sheets';
import { difficulties, id as newId, locate, shift } from '@/lib/study';
import { useStudy } from '../workspace';
import { Confirm, DeleteButton, IconButton, LessonSelect, Modal } from '../ui';
import { CodeEditor, LanguageSelect } from './code';
import { Choice, Confidence, Field, TagInput, fmtDay, plural } from './kit';
import { useStopwatch } from './stopwatch';
import { useDsa } from './store';

// `preset` fills in a new problem (its pattern, say). `limit` and `help` describe a timed practice attempt, and `after` hears about the saved attempt.
export type DsaDialog = { kind: 'problem'; id?: string; tab?: ProblemTab; preset?: Partial<Problem> } | { kind: 'solution'; problem: string; id?: string } |
  { kind: 'attempt'; problem: string; id?: string; seconds?: number; fromWatch?: boolean; mode?: Attempt['mode']; limit?: number; help?: Attempt['help'];
    after?: (attempt: Attempt) => void } |
  { kind: 'mistake'; id?: string; problem?: string; attempt?: string; title?: string } |
  // The pattern editor: `entry` is the library key of the pattern to edit, `name` starts a new one off.
  { kind: 'pattern'; entry?: string; name?: string } |
  // The other editors that live with their own screens: a code template (`entry` is its library key), a list of your own
  // (`id` edits one, `from` starts one from a sheet name used on problems) and a flashcard (`preset` fills in a new one).
  { kind: 'template'; entry?: string } | { kind: 'sheet'; id?: string; from?: string } | { kind: 'card'; id?: string; preset?: Partial<CardDraft> };
type ProblemTab = 'Basic' | 'Solution' | 'Attempt' | 'Revision';
type Slip = { kind: Mistake['kind']; title: string };

// A dialog that asks before throwing away what was typed.
export function Sheet({ title, dirty, close, children }: { title: ReactNode; dirty: boolean; close: () => void; children: (leave: () => void) => ReactNode }) {
  const [asking, ask] = useState(false);
  const leave = () => dirty ? ask(true) : close();
  return <Modal wide className="dsa-sheet" title={title} onClose={leave}>
    {children(leave)}
    {asking && <Confirm title="Discard your changes?" detail="What you typed in this form has not been saved."
      action="Discard" cancel="Keep editing" onConfirm={close} onCancel={() => ask(false)} />}
  </Modal>;
}
const used = (s: Solution) => [s.title, s.code, s.approach, s.time, s.space].some(value => value.trim());
const addSlips = (d: Dsa, slips: Slip[], today: string, problem: string, attempt: string) => slips.filter(slip => slip.title.trim()).forEach(slip => {
  const mistake = { ...blankMistake(today, problem, attempt), kind: slip.kind, title: slip.title.trim(), topics: d.problems[problem]?.topics.slice(0, 3) ?? [] };
  d.mistakes[mistake.id] = mistake;
});

export function SolutionFields({ s, set, remove }: { s: Solution; set: (patch: Partial<Solution>) => void; remove?: () => void }) {
  return <div className="solution-fields stack">
    <div className="solution-top">
      <label>Solution name<input maxLength={120} placeholder="One pass with a hash map" value={s.title} onChange={e => set({ title: e.target.value })} /></label>
      <label>Type<select value={s.kind} onChange={e => set({ kind: e.target.value as Solution['kind'] })}>
        {solutionKinds.map(kind => <option key={kind}>{kind}</option>)}</select></label>
      <label>Language<LanguageSelect value={s.language} onChange={language => set({ language })} /></label>
      {remove && <IconButton icon={X} label="Remove this solution" onClick={remove} />}
    </div>
    <label>Approach<textarea rows={3} maxLength={250000} placeholder="Explain the key idea in your own words…" value={s.approach} onChange={e => set({ approach: e.target.value })} /></label>
    <Field label="Code" hint="Tab indents · Shift+Tab leaves the editor">
      <CodeEditor value={s.code} language={s.language} onChange={code => set({ code })} /></Field>
    <div className="pair"><label>Time complexity<input maxLength={100} placeholder="O(n)" value={s.time} onChange={e => set({ time: e.target.value })} /></label>
      <label>Space complexity<input maxLength={100} placeholder="O(1)" value={s.space} onChange={e => set({ space: e.target.value })} /></label></div>
  </div>;
}
function Slips({ rows, set }: { rows: Slip[]; set: (rows: Slip[]) => void }) {
  const patch = (i: number, values: Partial<Slip>) => set(rows.map((row, j) => j === i ? { ...row, ...values } : row));
  return <Field label="Mistakes in this attempt" hint="Saved to your mistake notebook">
    {rows.map((row, i) => <div className="slip-row" key={i}>
      <select aria-label={`Mistake ${i + 1} type`} value={row.kind} onChange={e => patch(i, { kind: e.target.value as Slip['kind'] })}>
        {mistakeKinds.map(kind => <option key={kind}>{kind}</option>)}</select>
      <input aria-label={`Mistake ${i + 1}`} maxLength={300} placeholder="What went wrong, in one line" value={row.title} onChange={e => patch(i, { title: e.target.value })} />
      <IconButton icon={X} label={`Remove mistake ${i + 1}`} onClick={() => set(rows.filter((_, j) => j !== i))} />
    </div>)}
    <button type="button" className="btn small" onClick={() => set([...rows, { kind: 'Wrong approach', title: '' }])}><Plus />Add a mistake</button>
  </Field>;
}
function AttemptFields({ a, set }: { a: Attempt; set: (patch: Partial<Attempt>) => void }) {
  const clock = (minutes: number, seconds: number) => set({ seconds: Math.min(5999, Math.max(0, Math.floor(minutes) || 0)) * 60 + Math.min(59, Math.max(0, Math.floor(seconds) || 0)) });
  return <>
    <div className="trio"><label>Date<input type="date" required value={a.date} onChange={e => set({ date: e.target.value })} /></label>
      <label>Minutes spent<input type="number" inputMode="numeric" min={0} max={5999} placeholder="0" value={Math.floor(a.seconds / 60) || ''}
        onChange={e => clock(+e.target.value, a.seconds % 60)} /></label>
      <label>Seconds<input type="number" inputMode="numeric" min={0} max={59} placeholder="0" value={a.seconds % 60 || ''}
        onChange={e => clock(a.seconds / 60, +e.target.value)} /></label></div>
    <Field label="How did it go?"><Choice label="Outcome" value={a.outcome} options={outcomes} onChange={outcome => set({ outcome })} /></Field>
    <div className="pair"><label>Help used<select value={a.help} onChange={e => set({ help: e.target.value as Attempt['help'] })}>
      {helps.map(help => <option key={help} value={help}>{helpLabels[help]}</option>)}</select></label>
      <label>Language<LanguageSelect value={a.language} onChange={language => set({ language })} /></label></div>
    <p className="method-line">Counts as <b>{methodLabels[method(a)].toLowerCase()}</b></p>
    <Field label="Confidence afterwards"><Confidence value={a.confidence} onChange={confidence => set({ confidence })} /></Field>
    <label>What I tried<textarea rows={2} maxLength={20000} placeholder="The approach you took, in a few lines" value={a.tried} onChange={e => set({ tried: e.target.value })} /></label>
    <label>Where I got stuck<textarea rows={2} maxLength={20000} placeholder="The step that did not work, if any" value={a.stuck} onChange={e => set({ stuck: e.target.value })} /></label>
    <label>Key insight<textarea rows={2} maxLength={20000} placeholder="What you want to remember next time" value={a.insight} onChange={e => set({ insight: e.target.value })} /></label>
  </>;
}

export function AttemptDialog({ problem, id, seconds = 0, fromWatch = false, mode = 'Practice', limit = 0, help = 'None', after, close }: {
  problem: string; id?: string; seconds?: number; fromWatch?: boolean; mode?: Attempt['mode']; limit?: number; help?: Attempt['help'];
  after?: (attempt: Attempt) => void; close: () => void;
}) {
  const { dsa, change } = useDsa();
  const { today, notify } = useStudy();
  const watch = useStopwatch();
  const p = dsa.problems[problem];
  const existing = id ? dsa.attempts[id] : undefined;
  const [a, setA] = useState<Attempt>(() => existing ?? { ...blankAttempt(problem, today, settingsOf(dsa), Math.min(seconds, 21600)), mode, limit, help,
    // After opening the solution, "not solved" is the honest starting point; it is still yours to change.
    outcome: help === 'Solution' ? 'Not solved' : 'Solved' });
  const [status, setStatus] = useState<Status | ''>('');
  const [slips, setSlips] = useState<Slip[]>([]);
  const [start] = useState(() => JSON.stringify(a));
  if (!p) return null;
  const others = attemptsOf(dsa, problem).filter(other => other.id !== a.id);
  const latest = !others.some(other => other.date > a.date || (other.date === a.date && other.at > a.at));
  return <Sheet title={existing ? 'Edit attempt' : 'Log an attempt'} dirty={JSON.stringify(a) !== start || !!slips.length || !!status} close={close}>{leave =>
    <form className="stack" onSubmit={e => {
      e.preventDefault();
      if (!isMatch(a.date, 'yyyy-MM-dd')) return;
      const saved = change(d => {
        logAttempt(d, a, today, latest && status ? status : undefined);
        addSlips(d, slips, a.date, problem, a.id);
      });
      if (!saved) return;
      if (fromWatch) watch.clear();
      notify(existing ? 'Attempt updated' : 'Attempt logged');
      close();
      after?.(a);
    }}>
      <p className="sheet-about cut">{p.title}{existing && <> · logged {format(existing.at, 'MMM d, h:mm a')}</>}
        {a.limit > 0 && <> · timed, {Math.round(a.limit / 60)} min allowed</>}</p>
      <AttemptFields a={a} set={patch => setA({ ...a, ...patch })} />
      {!existing && <Slips rows={slips} set={setSlips} />}
      {latest && <label>Status after this attempt<select value={status} onChange={e => setStatus(e.target.value as Status | '')}>
        <option value="">Suggested · {statusAfterAttempt(p, [...others, a], a)}</option>
        {dsaStatuses.map(name => <option key={name}>{name}</option>)}</select></label>}
      <footer className="form-foot">
        {existing && <DeleteButton text="Delete" label="Delete this attempt" detail="The attempt is removed from this problem’s history."
          onConfirm={() => {
            change(d => { removeAttempt(d, existing.id, today); });
            notify('Attempt deleted');
            close();
          }} />}
        <span className="grow" /><button type="button" className="btn" onClick={leave}>Cancel</button>
        <button type="submit" className="btn primary">{existing ? 'Save changes' : 'Log attempt'}</button>
      </footer>
    </form>}</Sheet>;
}

export function SolutionDialog({ problem, id, close }: { problem: string; id?: string; close: () => void }) {
  const { dsa, change } = useDsa();
  const { notify } = useStudy();
  const p = dsa.problems[problem];
  const existing = p?.solutions.find(solution => solution.id === id);
  const [s, setS] = useState<Solution>(() => existing ?? blankSolution(settingsOf(dsa).language));
  const [start] = useState(() => JSON.stringify(s));
  if (!p) return null;
  const write = (solutions: Solution[], message: string) => {
    if (!change(d => { Object.assign(d.problems[problem], { solutions, updated: Date.now() }); })) return;
    notify(message);
    close();
  };
  return <Sheet title={existing ? 'Edit solution' : 'Add a solution'} dirty={JSON.stringify(s) !== start} close={close}>{leave =>
    <form className="stack" onSubmit={e => {
      e.preventDefault();
      if (!used(s)) return;
      write(existing ? p.solutions.map(other => other.id === s.id ? s : other) : [...p.solutions, s], 'Solution saved');
    }}>
      <p className="sheet-about cut">{p.title}</p>
      <SolutionFields s={s} set={patch => setS({ ...s, ...patch })} />
      <footer className="form-foot">
        {existing && <DeleteButton text="Delete" label="Delete this solution" onConfirm={() => write(p.solutions.filter(other => other.id !== s.id), 'Solution deleted')} />}
        <span className="grow" /><button type="button" className="btn" onClick={leave}>Cancel</button>
        <button type="submit" className="btn primary" disabled={!used(s) || (!existing && p.solutions.length >= 12)}>Save solution</button>
      </footer>
    </form>}</Sheet>;
}

// `title` starts a new mistake off with what went wrong already written, for one found by the mentor.
export function MistakeDialog({ id, problem = '', attempt = '', title = '', close }: { id?: string; problem?: string; attempt?: string; title?: string; close: () => void }) {
  const { dsa, change } = useDsa();
  const { today, notify } = useStudy();
  const existing = id ? dsa.mistakes[id] : undefined;
  const [m, setM] = useState<Mistake>(() => existing ?? { ...blankMistake(today, problem, attempt), title, topics: dsa.problems[problem]?.topics.slice(0, 3) ?? [] });
  const [start] = useState(() => JSON.stringify(m));
  const set = (patch: Partial<Mistake>) => setM({ ...m, ...patch });
  const problems = Object.values(dsa.problems).sort((a, b) => a.title.localeCompare(b.title));
  return <Sheet title={existing ? 'Edit mistake' : 'Add a mistake'} dirty={JSON.stringify(m) !== start} close={close}>{leave =>
    <form className="stack" onSubmit={e => {
      e.preventDefault();
      if (!m.title.trim() || !isMatch(m.date, 'yyyy-MM-dd')) return;
      if (!change(d => { d.mistakes[m.id] = { ...m, attempt: m.problem === (existing?.problem ?? problem) ? m.attempt : '', updated: Date.now() }; })) return;
      notify(existing ? 'Mistake updated' : 'Mistake saved');
      close();
    }}>
      <label>What went wrong<input required autoFocus maxLength={300} placeholder="Used hi = mid with lo <= hi" value={m.title} onChange={e => set({ title: e.target.value })} /></label>
      <div className="trio"><label>Type<select value={m.kind} onChange={e => set({ kind: e.target.value as Mistake['kind'] })}>
        {mistakeKinds.map(kind => <option key={kind}>{kind}</option>)}</select></label>
        <label>Date<input type="date" required value={m.date} onChange={e => set({ date: e.target.value })} /></label>
        <label>Times it happened<input type="number" required min={1} max={999} value={m.count || ''} onChange={e => set({ count: +e.target.value })} /></label></div>
      <label>Problem<select value={m.problem} onChange={e => set({ problem: e.target.value })}><option value="">Not tied to a problem</option>
        {problems.map(p => <option key={p.id} value={p.id}>{p.title}</option>)}</select></label>
      <TagInput label="Topics" value={m.topics} onChange={topics => set({ topics })} ideas={topicIdeas} />
      <label>What happened<textarea rows={2} maxLength={20000} placeholder="The wrong step or assumption" value={m.what} onChange={e => set({ what: e.target.value })} /></label>
      <label>The right idea<textarea rows={2} maxLength={20000} placeholder="What works instead, and why" value={m.fix} onChange={e => set({ fix: e.target.value })} /></label>
      <label>How to catch it next time<textarea rows={2} maxLength={20000} placeholder="A check or habit that would have caught it" value={m.avoid} onChange={e => set({ avoid: e.target.value })} /></label>
      <label className="check"><input type="checkbox" checked={m.resolved} onChange={e => set({ resolved: e.target.checked })} />I no longer make this mistake</label>
      <footer className="form-foot">
        {existing && <DeleteButton text="Delete" label="Delete this mistake" onConfirm={() => {
          change(d => { delete d.mistakes[existing.id]; });
          notify('Mistake deleted');
          close();
        }} />}
        <span className="grow" /><button type="button" className="btn" onClick={leave}>Cancel</button>
        <button type="submit" className="btn primary">Save mistake</button>
      </footer>
    </form>}</Sheet>;
}

type Plan = 'auto' | 'date' | 'off';
export function ProblemDialog({ id, tab: firstTab = 'Basic', preset, close }: { id?: string; tab?: ProblemTab; preset?: Partial<Problem>; close: () => void }) {
  const { dsa, change } = useDsa();
  const { data, today, notify } = useStudy();
  const s = settingsOf(dsa);
  const existing = id ? dsa.problems[id] : undefined;
  const fresh = (keep?: Problem) => ({
    p: existing ?? { ...blankProblem(s), ...preset, ...(keep ? { platform: keep.platform, sheet: keep.sheet, difficulty: keep.difficulty } : {}) },
    solutions: existing?.solutions.length ? existing.solutions : [blankSolution(s.language)],
    logging: false, a: blankAttempt('new', today, s), slips: [] as Slip[],
    plan: (s.autoRevise ? 'auto' : 'off') as Plan, due: shift(today, 1),
  });
  const [form, setForm] = useState(fresh);
  const [start, setStart] = useState(() => JSON.stringify(form));
  const [tab, setTab] = useState<ProblemTab>(firstTab);
  const [error, setError] = useState('');
  // Open from the start when the problem already has any of the extra details; after that it is yours to fold.
  const [more, setMore] = useState(() => !!(form.p.tags.length || form.p.companies.length || form.p.sheet || form.p.lesson || form.p.notes));
  const title = useRef<HTMLInputElement>(null);
  const { p } = form;
  const set = (patch: Partial<Problem>) => setForm({ ...form, p: { ...p, ...patch } });
  const all = useMemo(() => Object.values(dsa.problems), [dsa.problems]);
  // Suggestions: what you have used before, most used first, then the common names. Patterns come from your pattern library.
  const patternNames = useMemo(() => library(dsa).map(entry => entry.name), [dsa.patterns]);
  const listNames = useMemo(() => allSheets(dsa).map(list => list.name), [dsa.sheets]);
  const ideas = useMemo(() => {
    const used = (pick: (problem: Problem) => string[], extra: string[] = []) => [...new Set([...tally(all, pick).map(entry => entry.name), ...extra])];
    return {
      topics: used(problem => problem.topics, topicIdeas), patterns: used(problem => problem.patterns, patternNames),
      tags: used(problem => problem.tags), companies: used(problem => problem.companies),
      platforms: used(problem => [problem.platform].filter(Boolean), ['LeetCode', 'GeeksforGeeks', 'Codeforces', 'CodeChef', 'HackerRank', 'AtCoder', 'CSES']),
      sheets: used(problem => [problem.sheet].filter(Boolean), [...listNames, ...sheetIdeas]),
    };
  }, [all, patternNames, listNames]);
  const course = locate(data, p.lesson).course;
  const tabs: ProblemTab[] = existing ? ['Basic', 'Solution', 'Revision'] : ['Basic', 'Solution', 'Attempt', 'Revision'];
  const fail = (where: ProblemTab, message: string) => {
    setTab(where);
    setError(message);
  };
  const save = (again: boolean) => {
    const name = p.title.trim();
    if (!name) return fail('Basic', 'Give the problem a name.');
    if (p.url && !/^https?:\/\/\S+$/.test(p.url.trim())) return fail('Basic', 'The link has to start with http:// or https://');
    if (form.logging && !isMatch(form.a.date, 'yyyy-MM-dd')) return fail('Attempt', 'Choose the date of the attempt.');
    if (!existing && form.plan === 'date' && !isMatch(form.due, 'yyyy-MM-dd')) return fail('Revision', 'Choose the date of the first review.');
    if (p.revision.on && !isMatch(p.revision.due, 'yyyy-MM-dd')) return fail('Revision', 'Choose the date of the next review.');
    const duplicate = all.find(other => other.id !== p.id && other.title.trim().toLowerCase() === name.toLowerCase());
    const now = Date.now();
    const saved = change(d => {
      d.problems[p.id] = { ...p, title: name, url: p.url.trim(), solutions: form.solutions.filter(used), updated: now };
      const target = d.problems[p.id];
      if (!existing && form.logging) {
        const attempt = { ...form.a, id: newId(), problem: p.id, at: now };
        logAttempt(d, attempt, today);
        addSlips(d, form.slips, attempt.date, p.id, attempt.id);
      } else settle(target, attemptsOf(d, p.id), today);
      if (existing) return;
      // Revision as chosen on the last tab: a date, automatic once it counts as solved, or not at all.
      const solved = target.status === 'Solved' || target.status === 'Needs Revision';
      if (form.plan === 'off') target.revision = blankRevision();
      else if (form.plan === 'date') startRevision(target, today, s.intervals, form.due);
      else if (solved && !target.revision.on) startRevision(target, today, s.intervals);
    });
    if (!saved) return;
    notify(existing ? 'Problem updated' : duplicate ? `Saved. You already have another “${duplicate.title}”.` : 'Problem added');
    if (!again) return close();
    const next = fresh(p);
    setForm(next);
    setStart(JSON.stringify(next));
    setTab('Basic');
    setError('');
    title.current?.focus();
  };
  return <Sheet title={existing ? 'Edit problem' : 'Add problem'} dirty={JSON.stringify(form) !== start} close={close}>{leave =>
    <form className="stack" noValidate onSubmit={e => {
      e.preventDefault();
      save(false);
    }}>
      <div className="sheet-tabs" role="tablist">{tabs.map(name => <button key={name} type="button" role="tab" aria-selected={tab === name}
        className={tab === name ? 'selected' : ''} onClick={() => setTab(name)}>
        {name === 'Attempt' ? 'Attempt & reflection' : name}
        {name === 'Solution' && form.solutions.filter(used).length > 0 && <small>{form.solutions.filter(used).length}</small>}</button>)}</div>
      {error && <p className="error" role="alert">{error}</p>}

      {tab === 'Basic' && <div className="stack" role="tabpanel">
        <label>Problem link<input type="url" inputMode="url" maxLength={4096} placeholder="https://leetcode.com/problems/…" value={p.url} onChange={e => {
          const url = e.target.value;
          const read = readProblemUrl(url);
          // A pasted link fills in what it can; anything you already typed is kept.
          set({ url, platform: read.platform || p.platform, title: p.title.trim() ? p.title : read.title });
        }} /></label>
        <label>Problem name<input ref={title} required autoFocus={!existing} maxLength={300} value={p.title} onChange={e => {
          set({ title: e.target.value });
          setError('');
        }} /></label>
        <div className="pair"><label>Platform<input maxLength={90} list="dsa-platforms" placeholder="LeetCode, Codeforces…" value={p.platform} onChange={e => set({ platform: e.target.value })} /></label>
          <label>Number or code<input maxLength={40} placeholder="704, 1352C…" value={p.number} onChange={e => set({ number: e.target.value })} /></label></div>
        <datalist id="dsa-platforms">{ideas.platforms
          .map(name => <option key={name} value={name} />)}</datalist>
        <div className="pair"><Field label="Difficulty"><Choice label="Difficulty" value={p.difficulty} options={difficulties} onChange={difficulty => set({ difficulty })} /></Field>
          <label>Status<select value={p.status} onChange={e => set({ status: e.target.value as Status })} disabled={!existing && form.logging}>
            {dsaStatuses.map(name => <option key={name}>{name}</option>)}</select>
            {!existing && form.logging && <small className="muted">Set from the attempt you are logging.</small>}</label></div>
        <div className="pair"><TagInput label="Topics" value={p.topics} onChange={topics => set({ topics })} ideas={ideas.topics} placeholder="Arrays, Hashing…" />
          <TagInput label="Patterns" value={p.patterns} onChange={patterns => set({ patterns })} ideas={ideas.patterns} placeholder="Sliding window…" /></div>
        <details className="import-pane" open={more} onToggle={e => setMore(e.currentTarget.open)}><summary>More details</summary>
          <div className="stack mt-3">
            <div className="pair"><TagInput label="Tags" value={p.tags} onChange={tags => set({ tags })} ideas={ideas.tags} placeholder="Your own labels" />
              <TagInput label="Companies" value={p.companies} onChange={companies => set({ companies })} ideas={ideas.companies} placeholder="Asked at…" /></div>
            <label>Sheet or list<input maxLength={120} list="dsa-sheets" placeholder="Striver A2Z, NeetCode 150…" value={p.sheet} onChange={e => set({ sheet: e.target.value })} /></label>
            <datalist id="dsa-sheets">{ideas.sheets.map(name => <option key={name} value={name} />)}</datalist>
            <LessonSelect value={p.lesson} set={lesson => set({ lesson })} />
            {course && <a className="text-link" target="_blank" rel="noreferrer" href={`#learn/${course.id}/${p.lesson}`}>Open linked lecture <ArrowUpRight /></a>}
            <label>Notes<textarea rows={3} maxLength={250000} placeholder="The problem in your own words, constraints worth remembering…" value={p.notes} onChange={e => set({ notes: e.target.value })} /></label>
          </div></details>
        <label className="check"><input type="checkbox" checked={p.favorite} onChange={e => set({ favorite: e.target.checked })} /><Star />Mark as a favorite</label>
      </div>}

      {tab === 'Solution' && <div className="stack" role="tabpanel">
        {form.solutions.map((solution, i) => <div key={solution.id} className="solution-slot">
          {form.solutions.length > 1 && <small className="eyebrow">Solution {i + 1}</small>}
          <SolutionFields s={solution} set={patch => setForm({ ...form, solutions: form.solutions.map(other => other.id === solution.id ? { ...other, ...patch } : other) })}
            remove={form.solutions.length > 1 ? () => setForm({ ...form, solutions: form.solutions.filter(other => other.id !== solution.id) }) : undefined} /></div>)}
        {form.solutions.length < 12 && <button type="button" className="btn dashed" onClick={() => setForm({ ...form, solutions: [...form.solutions, blankSolution(s.language)] })}>
          <Plus />Add another solution</button>}
        <small className="muted">Keep the brute force next to the optimal one: comparing them is how patterns stick.</small>
      </div>}

      {tab === 'Attempt' && <div className="stack" role="tabpanel">
        <label className="check"><input type="checkbox" checked={form.logging} onChange={e => setForm({ ...form, logging: e.target.checked })} />Log an attempt with this problem</label>
        {form.logging ? <><AttemptFields a={form.a} set={patch => setForm({ ...form, a: { ...form.a, ...patch } })} />
          <Slips rows={form.slips} set={slips => setForm({ ...form, slips })} />
          <p className="notice">The status will be set from this attempt: <b>{statusAfterAttempt(p, [form.a], form.a)}</b>.</p>
        </> : <p className="notice">Leave this off to add the problem without history. A problem marked solved with no attempt is shown as solved before tracking, never as a made-up attempt.</p>}
      </div>}

      {tab === 'Revision' && <div className="stack" role="tabpanel">
        {existing ? <>
          <label className="check"><input type="checkbox" checked={p.revision.on} onChange={e => set({ revision: { ...p.revision, on: e.target.checked, due: p.revision.due || shift(today, s.intervals[0]) } })} />Keep this problem in revision</label>
          {p.revision.on && <div className="pair"><label>Next review<input type="date" required value={p.revision.due} onChange={e => set({ revision: { ...p.revision, due: e.target.value } })} /></label>
            <label>Step<select value={Math.min(p.revision.stage, s.intervals.length - 1)} onChange={e => set({ revision: { ...p.revision, stage: +e.target.value } })}>
              {s.intervals.map((days, i) => <option key={i} value={i}>Step {i + 1} · {plural(days, 'day')} gap</option>)}</select></label></div>}
          <small className="muted">{p.revision.history.length ? `${plural(p.revision.history.length, 'review')} so far · last on ${fmtDay(p.revision.history.at(-1)!.date, today)}` : 'No reviews yet.'}</small>
        </> : <>
          <Field label="When should it come back?"><div className="plan-options" role="radiogroup" aria-label="Revision">
            {([['auto', 'Automatically', `First review ${plural(s.intervals[0], 'day')} after you solve it`], ['date', 'On a date', 'Pick the first review yourself'],
              ['off', 'Not now', 'Add it to revision later']] as const).map(([value, name, about]) =>
              <button key={value} type="button" role="radio" aria-checked={form.plan === value} className={form.plan === value ? 'selected' : ''}
                onClick={() => setForm({ ...form, plan: value })}><b>{name}</b><small>{about}</small></button>)}</div></Field>
          {form.plan === 'date' && <label>First review<input type="date" required min={today} value={form.due} onChange={e => setForm({ ...form, due: e.target.value })} /></label>}
        </>}
        <p className="notice">Reviews come back after {s.intervals.join(', ')} days. Rating one <b>Good</b> moves it a step on, <b>Easy</b> two,
          <b> Hard</b> repeats the step sooner and <b>Forgot</b> starts over tomorrow.</p>
      </div>}

      <footer className="form-foot">
        {existing && <DeleteButton text="Delete" label="Delete this problem" title={`Delete “${existing.title}”?`}
          detail="Its attempts are deleted too. Linked mistakes and notes are kept." onConfirm={() => {
            change(d => { removeProblem(d, existing.id); });
            notify('Problem deleted');
            close();
          }} />}
        <span className="grow" /><button type="button" className="btn" onClick={leave}>Cancel</button>
        {!existing && <button type="button" className="btn" onClick={() => save(true)}>Save &amp; add another</button>}
        <button type="submit" className="btn primary">Save problem</button>
      </footer>
    </form>}</Sheet>;
}
// Shown by whichever DSA screen opened it. The pattern, template, list and flashcard editors live with their own screens
// and are shown by the section itself.
export function DialogHost({ dialog, close }: { dialog?: DsaDialog; close: () => void }) {
  if (!dialog || dialog.kind === 'pattern' || dialog.kind === 'template' || dialog.kind === 'sheet' || dialog.kind === 'card') return null;
  if (dialog.kind === 'problem') return <ProblemDialog key={dialog.id ?? 'new'} {...dialog} close={close} />;
  if (dialog.kind === 'solution') return <SolutionDialog {...dialog} close={close} />;
  if (dialog.kind === 'attempt') return <AttemptDialog {...dialog} close={close} />;
  return <MistakeDialog {...dialog} close={close} />;
}
