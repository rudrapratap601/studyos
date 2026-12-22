'use client';

// College subjects: the list, one subject with its units and topics, and two dialogs (the subject itself, and planning up to its exam).
import { useMemo, useState } from 'react';
import { format, parseISO } from 'date-fns';
import { Archive, ArchiveRestore, ArrowLeft, CalendarClock, Check, ChevronDown, GraduationCap, Minus, Pencil, Plus } from 'lucide-react';
import { colors, duration, shift, type Task } from '@/lib/study';
import {
  blankSubject, byTerm, daysLeft, detachSubject, examLabel, parseSyllabus, planSubject, planned, subjectProgress, syllabusText, tickUnit, unitCount,
  unitDone, type Subject, type SubjectPlan,
} from '@/lib/subjects';
import { useDsa } from './dsa/store';
import { TaskRow } from './planner';
import { DeleteButton, Empty, FormFoot, Header, IconButton, Meter, Modal, Palette, tone } from './ui';
import { Spinner, useStudy } from './workspace';
import './subjects.css';

const day = (date: string) => format(parseISO(date), 'EEE, MMM d');
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
const keeps = 'Tasks you completed or marked not completed stay in your planner.';
const ratingWords = ['Not rated', 'Lost', 'Shaky', 'Getting there', 'Confident', 'Could teach it'];

// Deleting a subject takes its waiting planned blocks with it; everything else in the planner stays, no longer linked.
function useRemoveSubject() {
  const { change, notify } = useStudy();
  const records = useDsa();
  return (subject: Subject) => {
    if (!records.change(d => { delete d.subjects[subject.id]; })) return;
    change(d => { detachSubject(d, subject.id); });
    notify('Subject deleted');
  };
}
function ExamChip({ subject, today }: { subject: Subject; today: string }) {
  const left = daysLeft(subject.exam, today);
  if (left === null) return null;
  return <span className={`exam-chip ${left < 0 ? 'over' : left <= 7 ? 'soon' : ''}`} title={day(subject.exam)}>{examLabel(subject.exam, today)}</span>;
}

function SubjectCard({ subject: s }: { subject: Subject }) {
  const { data, today, go, show } = useStudy();
  const records = useDsa();
  const remove = useRemoveSubject();
  const p = subjectProgress(s);
  const blocks = planned(data.tasks, s.id).length;
  return <article className="card subject-card" style={tone(s.color)}>
    <div className="pad stack">
      <div><div className="row spread"><small className="muted cut subject-code"><i />{[s.code, s.term].filter(text => text.trim()).join(' · ') || 'Subject'}</small>
        <ExamChip subject={s} today={today} /></div>
        <h2 className="mt-2"><a href={`#subjects/${s.id}`}>{s.name}</a></h2>
        <small className="muted cut block">{p.next ? `Next · ${p.next.title}` : s.units.length ? 'Syllabus finished' : 'No units yet'}</small></div>
      <div><small className="row spread muted mb-2"><span>{p.done} of {p.total} {p.unit}</span>{p.percent}%</small><Meter value={p.percent} /></div>
      <div className="row"><button className="btn tinted grow" onClick={() => go(`subjects/${s.id}`)}><GraduationCap />Open subject</button>
        <IconButton label={`Edit ${s.name}`} icon={Pencil} onClick={() => show({ kind: 'subject', id: s.id })} />
        <IconButton label={s.archived ? `Restore ${s.name}` : `Archive ${s.name}`} icon={s.archived ? ArchiveRestore : Archive}
          onClick={() => records.change(d => { d.subjects[s.id].archived = !s.archived; })} />
        <DeleteButton label={`Delete ${s.name}`} title={`Delete “${s.name}”?`}
          detail={`${blocks ? `Its ${plural(blocks, 'planned block')} still waiting will be removed too. ` : ''}${keeps}`} onConfirm={() => remove(s)} /></div>
    </div></article>;
}
function SubjectList() {
  const { show } = useStudy();
  const { dsa } = useDsa();
  const all = useMemo(() => Object.values(dsa.subjects), [dsa.subjects]);
  const terms = byTerm(all.filter(s => !s.archived));
  const archived = all.filter(s => s.archived).sort((a, b) => b.created - a.created);
  const add = <button className="btn primary" onClick={() => show({ kind: 'subject' })}><Plus />Add subject</button>;
  return <div className="page"><Header title="Subjects" subtitle="College subjects with their units, topics and exam dates." actions={add} />
    {terms.map(group => <section key={group.term} className="term">
      {(terms.length > 1 || group.term) && <h2 className="term-name">{group.term || 'Other subjects'}<small>{plural(group.subjects.length, 'subject')}</small></h2>}
      <div className="course-grid">{group.subjects.map(s => <SubjectCard key={s.id} subject={s} />)}</div>
    </section>)}
    {!terms.length && <div className="card"><Empty icon={GraduationCap} title={archived.length ? 'No active subjects' : 'No subjects yet'}
      text="Add a subject, paste its syllabus, and plan the days up to the exam.">{add}</Empty></div>}
    {archived.length > 0 && <details className="mt-6"><summary>Archived · {archived.length}</summary>
      <div className="course-grid mt-4">{archived.map(s => <SubjectCard key={s.id} subject={s} />)}</div></details>}
  </div>;
}

// How well a unit is known, from 1 to 5. Choosing the current mark again clears it.
function Rating({ value, name, set }: { value: number; name: string; set: (n: number) => void }) {
  return <div className="rate" role="group" aria-label={`Confidence in ${name}`}>
    {[1, 2, 3, 4, 5].map(n => <button key={n} type="button" aria-pressed={value === n} data-on={n <= value} aria-label={`${n} of 5 · ${ratingWords[n]}`}
      title={`Confidence · ${ratingWords[n]}`} onClick={() => set(value === n ? 0 : n)} />)}
  </div>;
}
function SubjectPage({ subject: s }: { subject: Subject }) {
  const { data, today, go, show, change, notify } = useStudy();
  const records = useDsa();
  const p = subjectProgress(s);
  const left = daysLeft(s.exam, today);
  const edit = (recipe: (subject: Subject) => void) => records.change(d => { recipe(d.subjects[s.id]); });
  // Finished units start folded away; the rest are open.
  const [folded, fold] = useState(() => new Set(s.units.filter(unitDone).map(u => u.id)));
  const waitingBlocks = planned(data.tasks, s.id);
  const byDate = (a: Task, b: Task) => a.date.localeCompare(b.date) || (a.time || 'Z').localeCompare(b.time || 'Z');
  const mine = data.tasks.filter(t => t.subject === s.id).sort(byDate);
  // What needs attention first: blocks left over from earlier days, everything on today, then the next few.
  const shown = [...mine.filter(t => t.date < today && waitingBlocks.includes(t)).slice(-3), ...mine.filter(t => t.date === today),
    ...mine.filter(t => t.date > today && !t.done && !t.missed).slice(0, 3)];
  const dates = [...new Set(shown.map(t => t.date))];
  const rated = s.units.filter(u => u.confidence > 0).sort((a, b) => a.confidence - b.confidence);
  return <div className="page">
    <a className="text-link back-link" href="#subjects"><ArrowLeft />All subjects</a>
    <Header title={s.name} subtitle={<>{[s.code, s.term].filter(text => text.trim()).join(' · ') || 'Subject'}<ExamChip subject={s} today={today} /></>}
      actions={<><button className="btn" onClick={() => show({ kind: 'subject', id: s.id })}><Pencil />Edit</button>
        <button className="btn primary" onClick={() => show({ kind: 'examplan', id: s.id })}><CalendarClock />Plan for the exam</button></>} />
    <section className="card subject-stats" style={tone(s.color)}>
      <div><small className="eyebrow">Progress</small><strong>{p.percent}<span>%</span></strong><small className="muted">{p.done} of {p.total} {p.unit}</small>
        <Meter value={p.percent} /></div>
      <div><small className="eyebrow">Units</small><strong>{p.units}<span> of {s.units.length}</span></strong>
        <small className="muted cut">{p.next ? `Next · ${p.next.title}` : s.units.length ? 'Syllabus finished' : 'None yet'}</small></div>
      <div><small className="eyebrow">Exam</small>{left === null ? <><strong>—</strong>
        <button className="text-link" onClick={() => show({ kind: 'subject', id: s.id })}>Set the exam date</button></> :
        <><strong>{left < 0 ? 'Over' : left}{left >= 0 && <span>{left === 1 ? ' day' : ' days'}</span>}</strong><small className="muted">{day(s.exam)}</small></>}</div>
      <div><small className="eyebrow">Confidence</small><strong>{p.confidence ? p.confidence.toFixed(1) : '—'}<span> of 5</span></strong>
        <small className="muted cut">{rated.length ? `Weakest · ${rated[0].title}` : 'Rate each unit as you go'}</small></div>
    </section>
    <div className="subject-layout">
      <section className="card pad"><div className="row spread mb-3"><div><h2>Units and topics</h2>
        <small className="muted">Tick what you have covered. The dots say how well you know a unit.</small></div>
        <button className="btn small" onClick={() => show({ kind: 'subject', id: s.id })}><Pencil />Edit syllabus</button></div>
        {s.units.map((u, index) => {
          const tally = unitCount(u);
          const finished = tally.done === tally.total;
          const open = u.topics.length > 0 && !folded.has(u.id);
          return <div key={u.id} className={`unit ${finished ? 'finished' : ''}`}>
            <div className="unit-head">
              <button className={`checkbox ${!finished && tally.done ? 'partial' : ''}`} aria-pressed={finished} aria-label={`${finished ? 'Untick' : 'Tick'} all of ${u.title}`}
                onClick={() => edit(subject => tickUnit(subject.units[index], !finished))}>{finished ? <Check /> : tally.done > 0 && <Minus />}</button>
              <button className="unit-name" aria-expanded={u.topics.length ? open : undefined} disabled={!u.topics.length} onClick={() => fold(current => {
                const next = new Set(current);
                if (!next.delete(u.id)) next.add(u.id);
                return next;
              })}><b>{u.title}</b><small>{u.topics.length ? `${tally.done} of ${plural(tally.total, 'topic')}` : finished ? 'Done' : 'No topics listed'}</small></button>
              <Rating value={u.confidence} name={u.title} set={n => edit(subject => { subject.units[index].confidence = n; })} />
              {u.topics.length > 0 && <ChevronDown className={`unit-arrow ${open ? 'flip' : ''}`} aria-hidden />}
            </div>
            {open && <div className="unit-topics">{u.topics.map((topic, i) => <button key={i} className={`topic ${topic.done ? 'done' : ''}`} aria-pressed={topic.done}
              onClick={() => edit(subject => {
                const target = subject.units[index].topics[i];
                target.done = !target.done;
              })}><span className="checkbox" aria-hidden>{topic.done && <Check />}</span><span>{topic.title}</span></button>)}</div>}
          </div>;
        })}
        {!s.units.length && <Empty icon={GraduationCap} title="No units yet" text="Paste the syllabus as it is printed, or type the units and their topics.">
          <button className="btn" onClick={() => show({ kind: 'subject', id: s.id })}><Pencil />Add the syllabus</button></Empty>}
      </section>
      <section className="card pad subject-blocks"><div className="row spread"><div><h2>Study blocks</h2>
        <small className="muted">{waitingBlocks.length ? `${plural(waitingBlocks.length, 'planned block')} waiting` : 'Nothing is planned for this subject yet.'}</small></div>
        <button className="btn small" onClick={() => show({ kind: 'task', subject: s.id, date: today })}><Plus />Add task</button></div>
        {dates.map(date => <div key={date} className="block-day"><small className="eyebrow">{date === today ? 'Today' : day(date)}</small>
          {shown.filter(t => t.date === date).map(t => <TaskRow key={t.id} task={t} />)}</div>)}
        {!shown.length && <p className="muted block-hint">Plan for the exam to spread the syllabus over the days you have, or add a single task.</p>}
        <div className="row spread wrap block-foot">
          {mine.length > shown.length ? <button className="text-link" onClick={() => go(`planner/${(shown.at(-1) ?? mine[0]).date}`)}>See all {mine.length} in the planner</button> : <span />}
          {waitingBlocks.length > 0 && <DeleteButton text="Delete plan" label={`Delete the planned blocks of ${s.name}`} title={`Delete the plan for “${s.name}”?`}
            detail={`${plural(waitingBlocks.length, 'planned block')} still waiting will be removed. ${keeps}`} onConfirm={() => {
              change(d => {
                const gone = new Set(planned(d.tasks, s.id).map(t => t.id));
                d.tasks = d.tasks.filter(t => !gone.has(t.id));
              });
              notify(`Plan deleted · ${plural(waitingBlocks.length, 'study block')} removed`);
            }} />}
        </div>
      </section>
    </div>
  </div>;
}
export function Subjects() {
  const { route, go } = useStudy();
  const { dsa, phase, fault, reload } = useDsa();
  if (phase !== 'ready') return <div className="page"><Header title="Subjects" subtitle="College subjects with their units, topics and exam dates." />
    {phase === 'loading' ? <div className="card subjects-wait" role="status"><Spinner />Loading your subjects…</div> :
      phase === 'missing' ? <div className="card"><Empty icon={GraduationCap} title="One step before subjects can be saved"
        text="Subjects are stored the way the DSA tracker stores its records, and your database needs the same one-time update first.">
        <button className="btn primary" onClick={() => go('dsa')}>Open the DSA tracker to finish it</button></Empty></div> :
        <div className="card"><Empty icon={GraduationCap} title="Your subjects could not be loaded" text={fault}><button className="btn" onClick={reload}>Try again</button></Empty></div>}
  </div>;
  const subject = route[1] ? dsa.subjects[route[1]] : undefined;
  return subject ? <SubjectPage key={subject.id} subject={subject} /> : <SubjectList />;
}

export function SubjectEditor() {
  const { data, popup, show, go, today } = useStudy();
  const records = useDsa();
  const remove = useRemoveSubject();
  const all = Object.values(records.dsa.subjects);
  const initial = popup?.id ? records.dsa.subjects[popup.id] : undefined;
  const [item, set] = useState<Subject>(() => initial ?? { ...blankSubject(colors[(all.length + 3) % colors.length], Date.now()),
    term: [...all].sort((a, b) => b.created - a.created)[0]?.term ?? '' });
  const written = useMemo(() => syllabusText(initial?.units ?? []), [initial]);
  const [text, setText] = useState(written);
  // Untouched text keeps the units exactly as they are; edited text is read again, and ticks stay with the units that kept their names.
  const units = useMemo(() => text === written ? initial?.units ?? [] : parseSyllabus(text, initial?.units), [text, written, initial]);
  const topics = units.reduce((n, u) => n + u.topics.length, 0);
  const terms = [...new Set(all.map(s => s.term.trim()).filter(Boolean))];
  const blocks = initial ? planned(data.tasks, initial.id).length : 0;
  const patch = (input: Partial<Subject>) => set({ ...item, ...input });
  return <Modal wide title={initial ? 'Edit subject' : 'Add subject'}><form className="stack" onSubmit={e => {
    e.preventDefault();
    if (!item.name.trim()) return;
    if (!records.change(d => { d.subjects[item.id] = { ...item, units }; })) return;
    show();
    if (!initial) go(`subjects/${item.id}`);
  }}>
    <label>Subject name<input required autoFocus maxLength={200} value={item.name} onChange={e => patch({ name: e.target.value })} placeholder="e.g. Software Engineering" /></label>
    <div className="pair"><label>Code · optional<input maxLength={40} value={item.code} onChange={e => patch({ code: e.target.value })} placeholder="BCA-301" /></label>
      <label>Semester or term · optional<input maxLength={60} list="subject-terms" value={item.term} onChange={e => patch({ term: e.target.value })} placeholder="Semester 3" />
        <datalist id="subject-terms">{terms.map(term => <option key={term} value={term} />)}</datalist></label></div>
    <div className="pair"><label>Exam date · optional<input type="date" value={item.exam} min={initial ? undefined : today} onChange={e => patch({ exam: e.target.value })} /></label>
      <div className="state-field"><span aria-hidden>Colour</span><Palette choices={colors} value={item.color} set={color => patch({ color })} /></div></div>
    <label>Syllabus<textarea className="syllabus" rows={9} value={text} onChange={e => setText(e.target.value)} spellCheck={false}
      placeholder={'Unit 1: Introduction\n- Software crisis\n- Life cycle models\n\nUnit 2: Requirements\n- Use cases'} /></label>
    <small className="muted">Paste the syllabus as it is printed and it is cut into units at lines like “Unit 2”. Or type it: a unit’s name on one line, its topics below, each starting with a dash.</small>
    <details className="import-pane"><summary>{units.length ? `${plural(units.length, 'unit')} · ${plural(topics, 'topic')}` : 'No units yet'}</summary>
      {units.length > 0 && <div className="scroll-box mt-2">{units.map(u => <small key={u.id} className="line-row block"><b>{u.title}</b>
        {u.topics.length > 0 && ` · ${u.topics.map(topic => topic.title).join(' · ')}`}</small>)}</div>}</details>
    <FormFoot save={initial ? 'Save changes' : 'Add subject'} removeLabel="Delete this subject"
      removeDetail={`${blocks ? `Its ${plural(blocks, 'planned block')} still waiting will be removed too. ` : ''}${keeps}`} remove={initial ? () => {
        remove(initial);
        go('subjects');
      } : undefined} />
  </form></Modal>;
}

// Spreads what is left of the syllabus over the days up to the exam, with the last days kept for revision.
export function SubjectPlanner() {
  const { data, today, popup, show, change, notify } = useStudy();
  const { dsa } = useDsa();
  const subject = dsa.subjects[popup?.id ?? ''];
  const [plan, set] = useState<SubjectPlan>(() => ({ from: today, through: subject && subject.exam > today ? shift(subject.exam, -1) : shift(today, 13),
    minutes: 60, weekdays: [0, 1, 2, 3, 4, 5, 6], revision: 2, time: '' }));
  const patch = (input: Partial<SubjectPlan>) => set(current => ({ ...current, ...input }));
  const valid = !!subject && !!plan.from && !!plan.through && plan.through >= plan.from && plan.minutes >= 1 && plan.minutes <= 1440 && plan.revision >= 0 &&
    plan.weekdays.length > 0;
  const result = useMemo(() => valid ? planSubject(subject, data.tasks, plan) : null, [valid, subject, data.tasks, plan]);
  if (!subject) return null;
  const unit = subjectProgress(subject).unit;
  return <Modal wide title={`Plan for the exam · ${subject.name}`}><form className="stack" onSubmit={e => {
    e.preventDefault();
    if (!result?.tasks.length) return;
    const saved = change(d => {
      const replaced = new Set(result.replacing);
      d.tasks = d.tasks.filter(t => !replaced.has(t.id));
      d.tasks.push(...result.tasks);
    });
    if (!saved) return;
    show();
    notify(`${plural(result.tasks.length, 'study block')} added`);
  }}>
    <div className="pair"><label>Start date<input type="date" required value={plan.from} onChange={e => patch({ from: e.target.value })} /></label>
      <label>Last study day<input type="date" required min={plan.from} value={plan.through} onChange={e => patch({ through: e.target.value })} /></label></div>
    <div className="day-choices">{[1, 2, 3, 4, 5, 6, 0].map(n => <button key={n} type="button" className={`btn small ${plan.weekdays.includes(n) ? 'tinted' : ''}`}
      aria-pressed={plan.weekdays.includes(n)} onClick={() => patch({ weekdays: plan.weekdays.includes(n) ? plan.weekdays.filter(x => x !== n) : [...plan.weekdays, n] })}>
      {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][n]}</button>)}</div>
    <div className="pair"><label>Minutes a day<input type="number" required min={1} max={1440} value={plan.minutes || ''} onChange={e => patch({ minutes: +e.target.value })} /></label>
      <label>Start time · optional<input type="time" value={plan.time} onChange={e => patch({ time: e.target.value })} /></label>
      <label>Final days for revision<input type="number" required min={0} max={365} value={plan.revision} onChange={e => patch({ revision: +e.target.value })} /></label></div>
    {result?.tasks.length ? <div className="import-pane stack">
      <b>{[result.study ? plural(result.study, 'study block') : '', result.revision ? plural(result.revision, 'revision block') : ''].filter(Boolean).join(' and ')} of {duration(plan.minutes * 60)}</b>
      {result.study > 0 && <small>{plural(result.left, unit === 'topics' ? 'topic' : 'unit')} left to cover, {result.share > 1 ? `up to ${result.share}` : 'one'} a block. The last block is on {day(result.tasks.at(-1)!.date)}.</small>}
      {!result.left && <small>Everything in the syllabus is ticked, so these days are all revision.</small>}
      {subject.exam && plan.through >= subject.exam && <small className="error">The exam is on {day(subject.exam)}: the last study day should be before it.</small>}
      <details><summary>Preview {plural(result.tasks.length, 'block')}</summary><div className="scroll-box">{result.tasks.map(t => <small key={t.id} className="line-row block">
        {day(t.date)}{t.time && ` · ${t.time}`} · {t.title}</small>)}</div></details>
      {!!result.replacing.length && <small>Replaces the {plural(result.replacing.length, 'block')} planned earlier for this subject that {result.replacing.length === 1 ? 'is' : 'are'} still waiting. Other tasks stay unchanged.</small>}
    </div> : <small className="notice">{valid && result && !result.slots ? 'None of the chosen weekdays falls inside these dates.' :
      valid ? 'Everything in the syllabus is ticked. Keep some final days for revision to plan those.' : 'Choose at least one study day inside a range of up to 366 days.'}</small>}
    <FormFoot save="Add to planner" disabled={!result?.tasks.length} />
  </form></Modal>;
}
