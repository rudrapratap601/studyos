'use client';

import { useState } from 'react';
import { format, parseISO } from 'date-fns';
import {
  ArrowRight, ArrowUpRight, BookOpenCheck, Check, ChevronRight, CircleHelp, CodeXml, ExternalLink,
  FolderOpen, Link2, Pencil, Plus, Sparkles, Star, X,
} from 'lucide-react';
import {
  difficulties, id, includes, locate, statuses, type Link, type Problem, type Question, type Quiz,
} from '@/lib/study';
import { useStudy } from './workspace';
import { CategorySelect, DeleteButton, Empty, Filter, FormFoot, Header, IconButton, LessonSelect, Meter, Modal } from './ui';

export function Problems() {
  const { data, show, today, change, notify } = useStudy();
  const [query, search] = useState('');
  const [status, pickStatus] = useState('');
  const [difficulty, pickDifficulty] = useState('');
  const [topic, pickTopic] = useState('');
  const topics = Array.from(new Set(data.problems.flatMap(p => p.topics.split(',').map(v => v.trim()).filter(Boolean))));
  const rows = data.problems.filter(p => includes(query, p.title, p.topics, p.platform) && (!status ||
    (status === 'Due' ? p.review && p.review <= today : p.status === status)) && (!difficulty || p.difficulty === difficulty)
    && (!topic || p.topics.split(',').map(s => s.trim()).includes(topic)));
  const solved = data.problems.filter(p => p.status === 'Solved');
  return <div className="page"><Header title="DSA tracker" subtitle="Your problem log, solutions and review dates."
    actions={<button className="btn primary" onClick={() => show({ kind: 'problem' })}><Plus />Add problem</button>} />
    <div className="card pad problem-stats mb-5">
      {['All problems', ...difficulties].map((k, i) => {
        const total = i ? data.problems.filter(p => p.difficulty === k).length : data.problems.length;
        const done = i ? solved.filter(p => p.difficulty === k).length : solved.length;
        return <div key={k}><div className="row spread mb-2"><b>{k}</b><small>{done} / {total} solved</small></div>
          <Meter value={total ? 100 * done / total : 0} color={['var(--ink)', 'var(--good)', 'var(--gold)', 'var(--red)'][i]} /></div>;
      })}
    </div>
    <div className="toolbar"><Filter value={query} set={search} placeholder="Search problems or platforms" />
      <select aria-label="Topic" value={topic} onChange={e => pickTopic(e.target.value)}><option value="">All topics</option>{topics.map(t => <option key={t}>{t}</option>)}</select>
      <select aria-label="Difficulty" value={difficulty} onChange={e => pickDifficulty(e.target.value)}><option value="">All difficulties</option>{difficulties.map(d => <option key={d}>{d}</option>)}</select>
      <select aria-label="Status" value={status} onChange={e => pickStatus(e.target.value)}><option value="">All statuses</option>{statuses.map(d => <option key={d}>{d}</option>)}<option value="Due">Due for review</option></select>
    </div>
    <div className="card pad problem-list"><div className="problem-row muted"><span>Problem</span><span>Difficulty</span><span>Status</span><span>Next review</span></div>
      {rows.map(p => <div className="problem-row" key={p.id}>
        <button className="min-w-0 text-left" onClick={() => show({ kind: 'problem', id: p.id })}>
          <b className="cut block">{p.title}</b><small className="muted cut block">{[p.platform, p.topics].filter(Boolean).join(' · ')}</small></button>
        <span className={`pill ${p.difficulty.toLowerCase()}`}>{p.difficulty}</span>
        <span className={p.status === 'Solved' ? 'success' : ''}>{p.status}</span>
        <small className={p.review && p.review <= today ? 'danger' : 'muted'}>{p.review ? format(parseISO(p.review), 'MMM d, yyyy') : '—'}</small>
        <div className="row">{p.url && <a aria-label="Open problem" className="icon-btn" href={p.url} target="_blank" rel="noreferrer"><ExternalLink /></a>}
          <IconButton label={`Edit ${p.title}`} icon={Pencil} onClick={() => show({ kind: 'problem', id: p.id })} />
          <DeleteButton label={`Delete ${p.title}`} title={`Delete “${p.title}”?`} onConfirm={() => {
            change(d => { d.problems = d.problems.filter(x => x.id !== p.id); });
            notify('Problem deleted');
          }} /></div>
      </div>)}
      {!rows.length && <Empty title="No problems to show" icon={CodeXml} text="Try different filters or add your next challenge." />}
    </div>
  </div>;
}
export function ProblemForm() {
  const { data, change, popup, show, go, today, notify } = useStudy();
  const initial = data.problems.find(p => p.id === popup?.id);
  const [p, edit] = useState<Problem>(() => initial || {
    id: id(), title: '', url: '', topics: '', platform: 'LeetCode', difficulty: 'Easy', status: 'Unattempted',
    approach: '', solution: '', time: '', space: '', lesson: '', review: '', solved: '',
  });
  const patch = (values: Partial<Problem>) => edit({ ...p, ...values });
  const c = locate(data, p.lesson).course;
  return <Modal wide title={initial ? 'Problem details' : 'Add problem'}><form className="stack" onSubmit={e => {
    e.preventDefault();
    if (!p.title.trim()) return;
    const problem = { ...p, title: p.title.trim(), solved: p.status === 'Solved' ? p.solved || today : '' };
    const saved = change(s => {
      if (initial) Object.assign(s.problems.find(x => x.id === initial.id)!, problem);
      else s.problems.unshift(problem);
    });
    if (saved) show();
  }}>
    <label>Problem name<input required maxLength={300} value={p.title} onChange={e => patch({ title: e.target.value })} /></label>
    <div className="pair"><label>Platform<input maxLength={90} placeholder="LeetCode, Codeforces…" value={p.platform} onChange={e => patch({ platform: e.target.value })} /></label>
      <label>Problem URL<input type="url" maxLength={4096} pattern="https?://.+" placeholder="https://…" value={p.url} onChange={e => patch({ url: e.target.value })} /></label>
      <label>Difficulty<select value={p.difficulty} onChange={e => patch({ difficulty: e.target.value as Problem['difficulty'] })}>
        {difficulties.map(d => <option key={d}>{d}</option>)}</select></label>
      <label>Status<select value={p.status} onChange={e => patch({ status: e.target.value as Problem['status'] })}>
        {statuses.map(d => <option key={d}>{d}</option>)}</select></label>
      <label>Topics<input maxLength={300} placeholder="Arrays, Sorting" value={p.topics} onChange={e => patch({ topics: e.target.value })} /></label>
      <label>Review on<input type="date" value={p.review} onChange={e => patch({ review: e.target.value })} /></label></div>
    <LessonSelect value={p.lesson} set={lesson => patch({ lesson })} />
    {c && <a className="text-link" target="_blank" rel="noreferrer" href={`#learn/${c.id}/${p.lesson}`}>Open linked lecture <ArrowUpRight /></a>}
    <label>Approach<textarea maxLength={250000} value={p.approach} onChange={e => patch({ approach: e.target.value })} placeholder="Explain the key idea…" /></label>
    <label>Solution code<textarea className="mono code-input" spellCheck={false} rows={6} maxLength={250000} value={p.solution} onChange={e => patch({ solution: e.target.value })} placeholder="Paste or type your solution…" /></label>
    <div className="pair"><label>Time complexity<input maxLength={100} value={p.time} placeholder="O(n)" onChange={e => patch({ time: e.target.value })} /></label>
      <label>Space complexity<input maxLength={100} value={p.space} placeholder="O(1)" onChange={e => patch({ space: e.target.value })} /></label></div>
    <FormFoot save="Save problem" removeLabel="Delete this problem" remove={initial ? () => {
      change(d => { d.problems = d.problems.filter(item => item.id !== p.id); });
      notify('Problem deleted');
    } : undefined} />
  </form></Modal>;
}

export function Resources() {
  const { data, change, show, notify } = useStudy();
  const [q, setQ] = useState('');
  const [category, choose] = useState('');
  const [favorites, toggle] = useState(false);
  const items = data.links.filter(x => (!favorites || x.favorite) && (!category || x.category === category) &&
    includes(q, x.title, x.tags, x.url, data.courses.find(c => c.id === x.course)?.name)).sort((a, b) => Number(b.favorite) - Number(a.favorite));
  return <div className="page"><Header title="Resources" subtitle="Documentation, repositories, papers and useful links."
    actions={<button className="btn primary" onClick={() => show({ kind: 'resource' })}><Plus />Add resource</button>} />
    <div className="toolbar"><Filter value={q} set={setQ} placeholder="Find by tag, course or title" />
      <CategorySelect value={category} set={choose} empty="All categories" />
      <button className={`btn ${favorites ? 'tinted' : ''}`} onClick={() => toggle(!favorites)}><Star />Favorites</button></div>
    <div className="course-grid">{items.map(l => <div className="card pad stack" key={l.id}>
      <div className="row"><span className="badge-icon"><Link2 /></span><small className="cut muted grow">{new URL(l.url).hostname}</small>
        <IconButton icon={Star} label="Toggle favorite" className={l.favorite ? 'gold' : ''}
          onClick={() => change(s => { s.links.find(x => x.id === l.id)!.favorite = !l.favorite; })} />
        <IconButton icon={Pencil} label={`Edit ${l.title}`} onClick={() => show({ kind: 'resource', id: l.id })} />
        <DeleteButton label={`Delete ${l.title}`} title={`Delete “${l.title}”?`} onConfirm={() => {
          change(s => { s.links = s.links.filter(x => x.id !== l.id); });
          notify('Resource deleted');
        }} /></div>
      <a className="grow row spread resource-title" href={l.url} target="_blank" rel="noreferrer"><h2>{l.title}</h2><ArrowUpRight /></a>
      {l.course && <a className="text-link" href={`#learn/${l.course}`}>{data.courses.find(c => c.id === l.course)?.name}</a>}
      <div className="row wrap">{l.tags.split(',').filter(t => t.trim()).map((v, i) => <button key={i} className="pill" onClick={() => setQ(v.trim())}>{v.trim()}</button>)}</div>
    </div>)}</div>
    {!items.length && <div className="card"><Empty title="No links here yet" icon={FolderOpen} text="Save a useful link and tag it to find it later." /></div>}
  </div>;
}
export function ResourceForm() {
  const { popup, data, change, show, notify } = useStudy();
  const initial = data.links.find(l => l.id === popup?.id);
  const [item, edit] = useState<Link>(() => initial ?? { id: id(), title: '', url: '', tags: '', category: data.courses.find(c => c.id === popup?.course)?.category || '', course: popup?.course || '', favorite: false });
  const patch = (values: Partial<Link>) => edit({ ...item, ...values });
  return <Modal title={initial ? 'Edit resource' : 'Add resource'}><form className="stack" onSubmit={e => {
    e.preventDefault();
    if (!item.title.trim()) return;
    const saved = change(d => {
      if (initial) Object.assign(d.links.find(l => l.id === initial.id)!, item);
      else d.links.unshift(item);
    });
    if (saved) show();
  }}>
    <label>Title<input required maxLength={300} value={item.title} onChange={e => patch({ title: e.target.value })} /></label>
    <label>URL<input required type="url" maxLength={4096} pattern="https?://.+" placeholder="https://…" value={item.url} onChange={e => patch({ url: e.target.value })} /></label>
    <label>Tags · comma separated<input value={item.tags} maxLength={420} onChange={e => patch({ tags: e.target.value })} /></label>
    <label>Course<select value={item.course} onChange={e => patch({ course: e.target.value, category: data.courses.find(c => c.id === e.target.value)?.category || item.category })}>
      <option value="">None</option>{data.courses.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
    <label>Category<CategorySelect value={item.category} set={category => patch({ category })} /></label>
    <label className="check"><input type="checkbox" checked={item.favorite} onChange={e => patch({ favorite: e.target.checked })} />Favorite</label>
    <FormFoot save="Save link" removeLabel="Delete this resource" remove={initial ? () => {
      change(d => { d.links = d.links.filter(l => l.id !== item.id); });
      notify('Resource deleted');
    } : undefined} />
  </form></Modal>;
}

export function Quizzes() {
  const { data, change, show, config, notify } = useStudy();
  return <div className="page"><Header title="Quizzes" subtitle={config.ai ? 'Generate a quiz from selected notes or write your own.' : 'Create and practise your own multiple-choice questions.'}
    actions={<button className="btn primary" onClick={() => show({ kind: 'quiz' })}><Plus />Create quiz</button>} />
    <div className="course-grid">{data.quizzes.map(q => <div className="card pad stack" key={q.id}>
      <div className="row"><span className="badge-icon"><CircleHelp /></span><span className="grow muted">{q.questions.length} questions</span>
        <IconButton icon={Pencil} label="Edit quiz" onClick={() => show({ kind: 'quiz', id: q.id })} />
        <DeleteButton label={`Delete ${q.title}`} title={`Delete “${q.title}”?`}
          detail={q.results.length ? `Its ${q.results.length} saved attempt${q.results.length === 1 ? '' : 's'} will be deleted too.` : undefined} onConfirm={() => {
          change(d => { d.quizzes = d.quizzes.filter(x => x.id !== q.id); });
          notify('Quiz deleted');
        }} /></div>
      <h2>{q.title}</h2><small className="muted">{q.results.length ? `${q.results.length} attempts · Best ${Math.max(...q.results.map(x => x.correct))} / ${q.questions.length}` : 'Not attempted yet'}</small>
      <button className="btn tinted" onClick={() => show({ kind: 'attempt', id: q.id })}>Start quiz <ArrowRight /></button></div>)}</div>
    {!data.quizzes.length && <div className="card"><Empty title="No quizzes yet" text="Build a quick concept check to test yourself." icon={BookOpenCheck} /></div>}
  </div>;
}
const question = (): Question => ({ question: '', options: ['', '', '', ''], answer: 0, why: '' });
export function QuizForm() {
  const { data, config, change, popup, show, call } = useStudy();
  const initial = data.quizzes.find(q => q.id === popup?.id);
  const [title, setTitle] = useState(initial?.title || '');
  const [questions, set] = useState<Question[]>(initial?.questions || [question()]);
  const [source, setSource] = useState('');
  const [busy, spin] = useState(false);
  const [error, report] = useState('');
  const updateQuestion = (i: number, patch: Partial<Question>) => set(questions.map((q, j) => j === i ? { ...q, ...patch } : q));
  return <Modal wide title={initial ? 'Edit quiz' : 'Create quiz'}><form className="stack" onSubmit={e => {
    e.preventDefault();
    if (!title.trim() || questions.some(q => !q.question.trim() || q.options.some(o => !o.trim()))) return report('Complete every question and option.');
    if (initial?.results.length && !confirm('Editing clears earlier scores. Continue?')) return;
    const item: Quiz = { title, questions, results: [], id: initial?.id || id() };
    const saved = change(s => {
      if (initial) Object.assign(s.quizzes.find(q => q.id === initial.id)!, item);
      else s.quizzes.unshift(item);
    });
    if (saved) show();
  }}>
    <label>Quiz title<input required maxLength={200} value={title} onChange={e => setTitle(e.target.value)} /></label>
    {config.ai && <details className="import-pane"><summary>Generate from notes or text</summary>
      <div className="stack mt-3"><select aria-label="Choose a note" defaultValue="" onChange={e => {
        const note = data.notes.find(n => n.id === e.target.value);
        if (note) { setSource(note.text.slice(0, 14000)); if (!title) setTitle(note.title); }
      }}><option value="">Choose a note</option>{data.notes.map(n => <option key={n.id} value={n.id}>{n.title}</option>)}</select>
        <textarea aria-label="Quiz source text" maxLength={14000} value={source} rows={5} onChange={e => setSource(e.target.value)} placeholder="Or paste a transcript excerpt…" />
        <small>Only this text is sent to Cloudflare. Generation replaces draft questions. Verify answers before saving.</small>
        <button className="btn" type="button" disabled={busy || source.trim().length < 10} onClick={async () => {
          spin(true);
          report('');
          try { set((await call<{ questions: Question[] }>({ action: 'quiz', text: source })).questions); }
          catch (e) { report((e as Error).message); }
          finally { spin(false); }
        }}><Sparkles />{busy ? 'Generating…' : 'Generate questions'}</button></div>
    </details>}
    {questions.map((q, i) => <div className="stack import-pane" key={i}>
      <div className="row spread"><b>Question {i + 1}</b>{questions.length > 1 && <IconButton icon={X} label="Remove question" onClick={() => set(questions.filter((_, j) => j !== i))} />}</div>
      <input required maxLength={600} aria-label={`Question ${i + 1}`} placeholder="Ask a question…" value={q.question} onChange={e => updateQuestion(i, { question: e.target.value })} />
      <small>Select the correct answer.</small>
      {q.options.map((option, j) => <div key={j} className="row"><input aria-label={`Mark answer ${j + 1} correct`} type="radio" name={`correct-${i}`} checked={q.answer === j} onChange={() => updateQuestion(i, { answer: j })} />
        <input aria-label={`Answer ${j + 1}`} required maxLength={600} placeholder={`Option ${j + 1}`} value={option} onChange={e => updateQuestion(i, { options: q.options.map((v, k) => k === j ? e.target.value : v) })} /></div>)}
      <input aria-label="Explanation" placeholder="Explanation (optional)" maxLength={2000} value={q.why} onChange={e => updateQuestion(i, { why: e.target.value })} />
    </div>)}
    <button type="button" className="btn dashed" disabled={questions.length >= 100} onClick={() => set([...questions, question()])}><Plus />Add question</button>
    {error && <p className="error">{error}</p>}<FormFoot save="Save quiz" disabled={busy} />
  </form></Modal>;
}
export function Attempt() {
  const { popup, data, today, change, show } = useStudy();
  const q = data.quizzes.find(k => k.id === popup?.id);
  const [answers, set] = useState<number[]>([]);
  const [finished, finish] = useState(false);
  if (!q) return null;
  const score = q.questions.filter((x, i) => x.answer === answers[i]).length;
  return <Modal wide title={q.title}><div className="stack">
    {finished && <h2>Score: {score} / {q.questions.length}</h2>}
    {q.questions.map((v, i) => <fieldset className="stack" key={i}><legend className="mb-3"><b>{i + 1}. {v.question}</b></legend>
      {v.options.map((o, j) => <button key={j} disabled={finished} className={`quiz-option ${answers[i] === j ? 'selected' : ''} ${finished && j === v.answer ? 'right' : ''}`}
        onClick={() => { const next = [...answers]; next[i] = j; set(next); }}>
        {String.fromCharCode(65 + j)}. {o}{finished && j === v.answer && <Check />}</button>)}
      {finished && <small className={v.answer === answers[i] ? 'success' : 'danger'}>{v.answer === answers[i] ? 'Correct. ' : 'Incorrect. '}{v.why}</small>}
    </fieldset>)}
    {finished ? <button className="btn primary" onClick={() => show()}>Done</button> :
      <button className="btn primary" disabled={q.questions.some((_, i) => answers[i] === undefined)} onClick={() => {
        change(d => { d.quizzes.find(k => k.id === q.id)?.results.push({ correct: score, date: today }); });
        finish(true);
        document.querySelector('.modal-layer')?.scrollTo({ top: 0 });
      }}>Check answers</button>}
  </div></Modal>;
}
