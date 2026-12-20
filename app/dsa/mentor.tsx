'use client';

// The AI mentor. On a problem: hints that stop short of the solution, a review of a solution you saved, and answers to
// questions about it. On its own page: advice for the week from your numbers, and answers to anything about DSA.
// Every request is built in lib/dsa-mentor.ts from what is on screen, and nothing is sent until you press a button.
import { useMemo, useState, type ReactNode } from 'react';
import { ArrowRight, Check, Lightbulb, MessageCircleQuestion, NotebookPen, Plus, ScanSearch, Sparkles, TriangleAlert, type LucideIcon } from 'lucide-react';
import { blankNote, settingsOf, type Attempt, type Problem, type Solution } from '@/lib/dsa';
import {
  answerParts, askRequest, coachRequest, hintsRequest, reviewRequest, type Answer, type Coaching, type Hints, type MentorMode, type Review,
} from '@/lib/dsa-mentor';
import { useStudy } from '../workspace';
import { Empty } from '../ui';
import { CodeView } from './code';
import type { Section } from './kit';
import { useDsa } from './store';

type Open = Section['open'];
// Answers stay for as long as the page is open, so leaving a problem and coming back does not spend another request.
const memory = new Map<string, unknown>();
function useMentor<T>(slot: string) {
  const { call, space } = useStudy();
  const key = `${space}/${slot}`;
  const [state, setState] = useState<{ busy: boolean; error: string; result?: T }>(() => ({ busy: false, error: '', result: memory.get(key) as T | undefined }));
  const ask = async (mode: MentorMode, text: string) => {
    setState({ ...state, busy: true, error: '' });
    try {
      const result = await call<T>({ action: 'mentor', mode, text });
      memory.set(key, result);
      setState({ busy: false, error: '', result });
    } catch (error) {
      setState({ ...state, busy: false, error: (error as Error).message || 'The mentor could not be reached.' });
    }
  };
  return { ...state, ask };
}
const verdictNames: Record<Review['verdict'], [string, string]> = {
  correct: ['Looks correct', 'positive'], bug: ['Has a bug', 'hard'], incomplete: ['Incomplete', 'medium'], unsure: ['Cannot tell', ''],
};

function Off() {
  return <section className="card"><Empty icon={Sparkles} title="The mentor is off on this installation"
    text="It runs on the free Cloudflare Workers AI allowance. Add CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_AI_TOKEN as the README describes, and it appears here." /></section>;
}
function Block({ icon: Icon, title, about, children }: { icon: LucideIcon; title: string; about: string; children: ReactNode }) {
  return <section className="card pad stack mentor-block"><div className="row"><span className="badge-icon"><Icon /></span>
    <div className="min-w-0"><h2>{title}</h2><small className="muted">{about}</small></div></div>{children}</section>;
}
function Text({ answer }: { answer: string }) {
  const { dsa } = useDsa();
  return <div className="stack mentor-answer">{answerParts(answer).map((part, i) => part.code ?
    <CodeView key={i} code={part.text} language={settingsOf(dsa).language} /> : <p key={i} className="prose-text">{part.text}</p>)}</div>;
}
function Points({ title, items, action }: { title: string; items: string[]; action?: (item: string) => ReactNode }) {
  return items.length ? <div className="mentor-points"><small className="eyebrow">{title}</small>
    <ul>{items.map((item, i) => <li key={i}><span>{item}</span>{action?.(item)}</li>)}</ul></div> : null;
}
// Keeps an answer as a note in the DSA notebook, linked to the problem it was about.
function useKeep() {
  const { change } = useDsa();
  const { notify } = useStudy();
  return (title: string, text: string, problem?: Problem) => {
    const note = { ...blankNote('', text, 'Note'), title: title.slice(0, 190), tags: ['mentor'], problems: problem ? [problem.id] : [] };
    if (change(d => { d.notes[note.id] = note; })) notify('Saved to your DSA notebook');
  };
}
function Question({ slot, problem, placeholder }: { slot: string; problem?: Problem; placeholder: string }) {
  const { dsa } = useDsa();
  const [question, setQuestion] = useState('');
  const [asked, setAsked] = useState(() => (memory.get(`asked/${slot}`) as string | undefined) ?? '');
  const mentor = useMentor<Answer>(slot);
  const keep = useKeep();
  return <form className="stack" onSubmit={e => {
    e.preventDefault();
    if (question.trim().length < 3 || mentor.busy) return;
    memory.set(`asked/${slot}`, question.trim());
    setAsked(question.trim());
    void mentor.ask('ask', askRequest(question, settingsOf(dsa).language, problem));
  }}>
    <label>Your question<textarea rows={2} maxLength={2000} placeholder={placeholder} value={question} onChange={e => setQuestion(e.target.value)} /></label>
    <div className="row"><button className="btn" disabled={mentor.busy || question.trim().length < 3}><Sparkles />{mentor.busy ? 'Thinking…' : 'Ask'}</button></div>
    {mentor.error && <p className="error" role="alert">{mentor.error}</p>}
    {mentor.result && <div className="mentor-result" aria-live="polite">{asked && <small className="eyebrow">{asked}</small>}<Text answer={mentor.result.answer} />
      <button type="button" className="text-link" onClick={() => keep(asked || 'A question for the mentor', mentor.result!.answer, problem)}><NotebookPen />Save to my notebook</button></div>}
  </form>;
}

// One saved solution and what the mentor made of it. Each solution keeps its own review.
function SolutionReview({ p, solution, many, open }: { p: Problem; solution: Solution; many: boolean; open: Open }) {
  const { change } = useDsa();
  const { notify } = useStudy();
  const review = useMentor<Review>(`review/${solution.id}`);
  const r = review.result;
  return <>
    <div className="row wrap"><button className="btn" disabled={review.busy} onClick={() => void review.ask('review', reviewRequest(p, solution))}>
      <Sparkles />{review.busy ? 'Reading…' : r ? 'Review it again' : `Review ${many ? 'it' : solution.title ? `“${solution.title}”` : 'my solution'}`}</button></div>
    {review.error && <p className="error" role="alert">{review.error}</p>}
    {r && <div className="mentor-result stack" aria-live="polite">
      <div className="row wrap"><span className={`pill ${verdictNames[r.verdict][1]}`}>{r.verdict === 'correct' && <Check />}{verdictNames[r.verdict][0]}</span>
        <small className="muted">{[r.time && `Time ${r.time}`, r.space && `Space ${r.space}`].filter(Boolean).join(' · ')}</small>
        {(r.time || r.space) && !solution.time.trim() && !solution.space.trim() && <button className="text-link" onClick={() => {
          if (change(d => { Object.assign(d.problems[p.id].solutions.find(saved => saved.id === solution.id)!, { time: r.time, space: r.space }); })) notify('Complexity filled in');
        }}>Fill these in on the solution<ArrowRight /></button>}</div>
      <p className="prose-text">{r.summary}</p>
      <Points title="Problems found" items={r.issues} action={issue => <button className="btn small ghost" title="Write it down in your mistake notebook"
        onClick={() => open({ kind: 'mistake', problem: p.id, title: issue.slice(0, 300) })}><TriangleAlert />Save as a mistake</button>} />
      <Points title="Could be better" items={r.improvements} />
      <Points title="Inputs worth trying" items={r.tests} />
      <small className="muted">A model can be wrong in either direction. Run the inputs above before you believe the verdict.</small>
    </div>}
  </>;
}

// The Mentor tab of a problem.
export function ProblemMentor({ p, attempts, open }: { p: Problem; attempts: Attempt[]; open: Open }) {
  const { config } = useStudy();
  const hints = useMentor<Hints>(`hints/${p.id}`);
  const written = p.solutions.filter(solution => solution.code.trim());
  const [pick, setPick] = useState(written[0]?.id ?? '');
  const solution = written.find(candidate => candidate.id === pick) ?? written[0];
  const [shown, setShown] = useState(() => (memory.get(`shown/${p.id}`) as number | undefined) ?? 1);
  const reveal = (count: number) => {
    memory.set(`shown/${p.id}`, count);
    setShown(count);
  };
  if (!config.ai) return <Off />;
  return <div className="stack" role="tabpanel">
    <Block icon={Lightbulb} title="Hints" about="Three, from a nudge to an outline. No code, so the solving stays yours.">
      {!hints.result ? <div className="row wrap"><button className="btn" disabled={hints.busy} onClick={() => void hints.ask('hints', hintsRequest(p, attempts))}>
        <Sparkles />{hints.busy ? 'Thinking…' : 'Give me hints'}</button></div> : <div className="mentor-result" aria-live="polite">
        <ol className="mentor-hints">{hints.result.hints.slice(0, shown).map((hint, i) => <li key={i}><small className="eyebrow">Hint {i + 1}</small><p className="prose-text">{hint}</p></li>)}</ol>
        <div className="row wrap">
          {shown < hints.result.hints.length && <button className="btn small" onClick={() => reveal(shown + 1)}><Lightbulb />Show hint {shown + 1}</button>}
          <button className="btn small ghost" onClick={() => open({ kind: 'attempt', problem: p.id, help: 'Discussion' })}>Log the attempt as helped</button>
        </div>
      </div>}
      {hints.error && <p className="error" role="alert">{hints.error}</p>}
    </Block>

    <Block icon={ScanSearch} title="Review a solution" about="Is it right, what does it cost, and which inputs would break it?">
      {!solution ? <div className="row wrap"><small className="muted">Save a solution with its code first, then it can be reviewed.</small>
        <button className="btn small" onClick={() => open({ kind: 'solution', problem: p.id })}><Plus />Add a solution</button></div> : <>
        {written.length > 1 && <select aria-label="Solution to review" value={solution.id} onChange={e => setPick(e.target.value)}>
          {written.map((candidate, i) => <option key={candidate.id} value={candidate.id}>{candidate.title || `Solution ${i + 1}`}</option>)}</select>}
        <SolutionReview key={solution.id} p={p} solution={solution} many={written.length > 1} open={open} />
      </>}
    </Block>

    <Block icon={MessageCircleQuestion} title="Ask about this problem" about="Why an approach fails, what a term means, how to think about a constraint.">
      <Question slot={`ask/${p.id}`} problem={p} placeholder="Why is sorting first a problem here?" />
    </Block>
    <small className="muted mentor-sent">What is sent: this problem’s name, link, topics and your notes on it, with what you tried (for hints), the solution you pick (for a review) or your question.
      It goes to Cloudflare Workers AI, the free model this installation uses, only when you press a button.</small>
  </div>;
}

// The Mentor page: advice for the week from your numbers, and a place to ask anything.
export function MentorPage() {
  const { dsa } = useDsa();
  const { config, today, go } = useStudy();
  const coach = useMentor<Coaching>('coach');
  const keep = useKeep();
  const outgoing = useMemo(() => coachRequest(dsa, today), [dsa, today]);
  if (!config.ai) return <Off />;
  const some = Object.keys(dsa.problems).length > 0;
  const c = coach.result;
  return <div className="mentor-layout">
    <Block icon={Sparkles} title="Coach me for this week" about="Looks at your numbers and says what to work on, with the number behind each point.">
      {some ? <div className="row wrap"><button className="btn primary" disabled={coach.busy} onClick={() => void coach.ask('coach', outgoing)}>
        <Sparkles />{coach.busy ? 'Looking at your numbers…' : c ? 'Ask again' : 'Look at my records'}</button></div> :
        <div className="row wrap"><small className="muted">There is nothing to look at yet. Add the problems you are working on first.</small>
          <button className="btn small" onClick={() => go('dsa/problems/new')}><Plus />Add a problem</button></div>}
      {coach.error && <p className="error" role="alert">{coach.error}</p>}
      {c && <div className="mentor-result stack" aria-live="polite">
        <p className="prose-text">{c.summary}</p>
        <ol className="coach-focus">{c.focus.map((item, i) => <li key={i}><b>{item.title}</b>{item.why && <small className="muted block">{item.why}</small>}
          {item.steps.length > 0 && <ul>{item.steps.map((step, at) => <li key={at}>{step}</li>)}</ul>}</li>)}</ol>
        {c.habit && <p className="insight"><small className="eyebrow">A habit to keep</small>{c.habit}</p>}
        <button className="text-link" onClick={() => keep(`Plan for the week of ${today}`, [c.summary, ...c.focus.map(item =>
          [`## ${item.title}`, item.why, ...item.steps.map(step => `- [ ] ${step}`)].filter(Boolean).join('\n')), c.habit && `**Habit:** ${c.habit}`].filter(Boolean).join('\n\n'))}>
          <NotebookPen />Save to my notebook</button>
      </div>}
      <details className="import-pane"><summary>What is sent</summary>
        <small className="block mt-3">Numbers only: counts, rates and the names of your topics. No code, no notes, and no problem names apart from the next one on the list you follow.</small>
        <pre className="mentor-outgoing">{outgoing}</pre></details>
    </Block>
    <Block icon={MessageCircleQuestion} title="Ask anything" about="A concept, a complexity, the difference between two approaches. Short answers, with code when it helps.">
      <Question slot="ask" placeholder="When is a Fenwick tree enough, and when do I need a segment tree?" />
      <small className="muted">Your question goes to Cloudflare Workers AI, the free model this installation uses. To ask about one problem with its details, use the Mentor tab on that problem.</small>
    </Block>
  </div>;
}
