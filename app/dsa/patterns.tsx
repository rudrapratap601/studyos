'use client';

// The pattern library: the ideas behind most problems. Each one says when to reach for it, how it goes, where it goes wrong
// and gives a template, next to your own problems that use it. Patterns can be edited, removed, restored and added.
import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, CirclePlay, Layers, Pencil, Plus, RotateCcw, Shapes, Trash2, Undo2 } from 'lucide-react';
import { blankPattern, dsaStatuses, settingsOf, tally, topicIdeas } from '@/lib/dsa';
import { addCards, hasCard, patternCards } from '@/lib/dsa-cards';
import { listed, masteryBy } from '@/lib/dsa-insights';
import {
  findEntry, hiddenBuiltIns, library, points, removePattern, resetPattern, restorePattern, savePattern, type Draft,
} from '@/lib/dsa-patterns';
import { templateLibrary, templatesFor } from '@/lib/dsa-templates';
import { includes } from '@/lib/study';
import { useStudy } from '../workspace';
import { Confirm, DeleteButton, Empty, Filter } from '../ui';
import { CodeEditor, CodeView, LanguageSelect } from './code';
import { Sheet } from './forms';
import { Choice, Field, LevelPill, StatusPill, TagInput, plural, type Section } from './kit';
import { useDsa } from './store';

const shows = ['All', 'In use', 'Yours'] as const;
const origins = { 'built-in': '', edited: 'Edited', own: 'Yours' };
const draftOf = (source: Draft): Draft => ({
  name: source.name, summary: source.summary, cues: source.cues, steps: source.steps, pitfalls: source.pitfalls, variations: source.variations,
  language: source.language, code: source.code, time: source.time, space: source.space, topics: [...source.topics],
});

export function PatternList({ open }: Pick<Section, 'open'>) {
  const { dsa, change } = useDsa();
  const { notify } = useStudy();
  const [q, setQ] = useState('');
  const [show, setShow] = useState<(typeof shows)[number]>('All');
  const entries = useMemo(() => library(dsa), [dsa.patterns]);
  const rows = useMemo(() => listed(dsa), [dsa.problems, dsa.attempts]);
  const groups = useMemo(() => new Map(masteryBy(rows, p => p.patterns).map(group => [group.name.toLowerCase(), group])), [rows]);
  const hidden = useMemo(() => hiddenBuiltIns(dsa), [dsa.patterns]);
  // Names used on problems that the library does not know: each can become a pattern of your own.
  const loose = useMemo(() => tally(rows.map(row => row.p), p => p.patterns).filter(used => !findEntry(entries, used.name)), [rows, entries]);
  const visible = entries.filter(entry => (show === 'All' || (show === 'In use' ? groups.has(entry.name.toLowerCase()) : entry.origin !== 'built-in')) &&
    includes(q, entry.name, entry.summary, entry.cues, ...entry.topics));
  return <>
    <div className="toolbar"><Filter value={q} set={setQ} placeholder="Search patterns by name, topic or cue" />
      <Choice label="Show" value={show} options={shows} onChange={setShow} /></div>
    {loose.length > 0 && <div className="notice row wrap loose-patterns"><span>On your problems, not in the library yet:</span>
      {loose.slice(0, 8).map(used => <button key={used.name} className="pill pick" title={`Write up ${used.name} as a pattern of your own`}
        onClick={() => open({ kind: 'pattern', name: used.name })}><Plus />{used.name}</button>)}</div>}
    <div className="pattern-grid">{visible.map(entry => {
      const group = groups.get(entry.name.toLowerCase());
      return <a key={entry.key} className="card pad pattern-card" href={`#dsa/patterns/${entry.key}`}>
        <div className="row spread"><h2 className="cut">{entry.name}</h2>{origins[entry.origin] && <span className="pill">{origins[entry.origin]}</span>}</div>
        <p className="muted">{entry.summary}</p>
        <div className="row wrap pattern-topics">{entry.topics.slice(0, 3).map(topic => <span key={topic} className="pill">{topic}</span>)}</div>
        <div className="pattern-foot">{group ? <><span className="meter"><span data-level={group.level} style={{ width: `${group.score}%` }} /></span>
          <small>{group.solved} / {group.total} solved</small></> : <small className="muted">No problems yet</small>}</div>
      </a>;
    })}</div>
    {!visible.length && <section className="card"><Empty icon={Shapes} title="No pattern matches"
      text={show === 'Yours' && !q ? 'You have not added or edited a pattern yet.' : show === 'In use' && !q ? 'None of your problems carries a pattern yet. Add one in the Patterns field of a problem.' : 'Try another search.'}>
      <button className="btn" onClick={() => {
        setQ('');
        setShow('All');
      }}>Show all patterns</button></Empty></section>}
    {hidden.length > 0 && <details className="import-pane removed-patterns"><summary>{plural(hidden.length, 'pattern')} removed from your library</summary>
      {hidden.map(pattern => <div key={pattern.key} className="row spread"><span>{pattern.name}</span>
        <button className="btn small" onClick={() => {
          if (change(d => restorePattern(d, pattern.key))) notify(`${pattern.name} is back in your library`);
        }}><Undo2 />Restore</button></div>)}</details>}
  </>;
}

function Points({ title, text, ordered = false, warn = false }: { title: string; text: string; ordered?: boolean; warn?: boolean }) {
  const items = points(text);
  const List = ordered ? 'ol' : 'ul';
  return items.length ? <div className="pattern-points" data-warn={warn}><h2>{title}</h2><List>{items.map((item, i) => <li key={i}>{item}</li>)}</List></div> : null;
}

export function PatternPage({ id, open, practise, browse }: Section & { id: string }) {
  const { dsa, change } = useDsa();
  const { today, go, notify } = useStudy();
  const [asking, ask] = useState<'reset' | 'remove'>();
  const entries = useMemo(() => library(dsa), [dsa.patterns]);
  const rows = useMemo(() => listed(dsa), [dsa.problems, dsa.attempts]);
  const entry = entries.find(candidate => candidate.key === id);
  useEffect(() => {
    if (!entry) go('dsa/patterns');
  }, [entry, go]);
  if (!entry) return null;
  const name = entry.name.toLowerCase();
  const mine = rows.filter(row => row.p.patterns.some(tag => tag.toLowerCase() === name))
    .sort((a, b) => dsaStatuses.indexOf(a.p.status) - dsaStatuses.indexOf(b.p.status) || a.p.title.localeCompare(b.p.title));
  const group = masteryBy(mine, () => [entry.name], today)[0];
  const ids = new Set(mine.map(row => row.p.id));
  const mistakes = Object.values(dsa.mistakes).filter(m => !m.resolved && ids.has(m.problem)).sort((a, b) => b.count - a.count || b.date.localeCompare(a.date));
  const templates = templatesFor(templateLibrary(dsa), entry.name);
  const [card] = patternCards([entry]);
  const leave = (message: string) => {
    notify(message);
    go('dsa/patterns');
  };
  return <div className="dp-page">
    <a className="text-link" href="#dsa/patterns"><ArrowLeft />All patterns</a>
    <header className="card pad dp-hero pattern-hero">
      <div className="min-w-0 grow">
        <div className="row wrap dp-badges"><span className="pill pattern">Pattern</span>{origins[entry.origin] && <span className="pill">{origins[entry.origin]}</span>}
          <small className="muted">{[entry.time && `Time ${entry.time}`, entry.space && `Space ${entry.space}`].filter(Boolean).join(' · ')}</small></div>
        <h1 className="dp-title">{entry.name}</h1>
        {entry.summary.trim() && <p className="pattern-summary">{entry.summary}</p>}
        {entry.topics.length > 0 && <div className="row wrap dp-tags">{entry.topics.map(topic => <span key={topic} className="pill">{topic}</span>)}</div>}
      </div>
      <div className="row wrap dp-hero-actions">
        <button className="btn" onClick={() => open({ kind: 'pattern', entry: entry.key })}><Pencil />Edit</button>
        <button className="btn" onClick={() => open({ kind: 'problem', preset: { patterns: [entry.name], topics: entry.topics.slice(0, 2) } })}><Plus />Add problem</button>
        <button className="btn primary" disabled={!mine.some(row => row.p.status !== 'Mastered')} title={mine.length ? undefined : 'Add a problem with this pattern first'}
          onClick={() => practise({ mode: 'tag', tag: entry.name })}><CirclePlay />Practise</button>
      </div>
    </header>

    <div className="dp-layout">
      <div className="min-w-0 stack">
        <section className="card pad pattern-body">
          <Points title="When to reach for it" text={entry.cues} />
          <Points title="How it goes" text={entry.steps} ordered />
          <Points title="Watch out for" text={entry.pitfalls} warn />
          <Points title="Variations" text={entry.variations} />
          {![entry.cues, entry.steps, entry.pitfalls, entry.variations].some(text => text.trim()) && <Empty icon={Shapes} title="Nothing written yet"
            text="Add the cues that tell you to use this pattern, the steps, and where it usually goes wrong."><button className="btn" onClick={() => open({ kind: 'pattern', entry: entry.key })}>Write it up</button></Empty>}
        </section>
        {entry.code.trim() && <section className="card pad stack">
          <div><h2>Template</h2><small className="muted">A starting point, not something to paste. Type it out a few times and it becomes yours.</small></div>
          <CodeView code={entry.code} language={entry.language} /></section>}
      </div>

      <aside className="stack">
        <section className="card pad stack">
          <div className="row spread"><h2>Your problems</h2>{group && <LevelPill level={group.level} thin={group.thin} />}</div>
          {group && <div><span className="meter"><span data-level={group.level} style={{ width: `${group.score}%` }} /></span>
            <small className="muted block mt-2">{group.solved} of {group.total} solved · mastery {group.score} / 100</small></div>}
          {mine.length > 0 && <div>{mine.slice(0, 8).map(({ p }) => <a key={p.id} className="mistake-line" href={`#dsa/problems/${p.id}`}>
            <span className="grow min-w-0"><b className="cut block">{p.title}</b><small className="muted">{p.difficulty}</small></span><StatusPill status={p.status} /></a>)}</div>}
          {!mine.length && <p className="muted">No problem carries this pattern yet. Add one here, or type “{entry.name}” in the Patterns field of a problem you already have.</p>}
          {mine.length > 0 && <button className="text-link" onClick={() => browse({ patterns: [entry.name] })}>
            {mine.length > 8 ? `All ${mine.length} in the problem list` : 'Open in the problem list'}<ArrowRight /></button>}
        </section>
        {mistakes.length > 0 && <section className="card pad stack"><div><h2>Mistakes to watch</h2><small className="muted">Open mistakes on these problems.</small></div>
          <div>{mistakes.slice(0, 5).map(m => <button key={m.id} className="mistake-line" onClick={() => open({ kind: 'mistake', id: m.id })}>
            <span className="grow min-w-0"><b className="cut block">{m.title}</b><small className="muted">{m.kind}{m.count > 1 ? ` · ${m.count} times` : ''}</small></span></button>)}</div>
        </section>}
        {templates.length > 0 && <section className="card pad stack"><div><h2>Code templates</h2><small className="muted">Implementations that go with this pattern.</small></div>
          <div>{templates.map(template => <a key={template.key} className="mistake-line" href={`#dsa/templates/${template.key}`}>
            <span className="grow min-w-0"><b className="cut block">{template.name}</b>
              <small className="muted cut block">{[template.language, template.time.split(',')[0]].filter(Boolean).join(' · ')}</small></span><ArrowRight /></a>)}</div>
        </section>}
        <section className="card pad stack"><h2>In your library</h2>
          <p className="muted">{entry.origin === 'own' ? 'A pattern you added.' : entry.origin === 'edited' ? 'Your edited copy of a pattern that ships with StudyOS.' :
            'Ships with StudyOS. Edit it to put it in your own words; the original stays available.'}</p>
          <div className="row wrap">
            {card && (hasCard(dsa, card.source) ? <a className="btn small complete" href="#dsa/cards" title="A flashcard asks you to name this pattern from its signs"><Check />In your flashcards</a> :
              <button className="btn small" title="A card that shows the signs and asks you to name the pattern" onClick={() => {
                if (change(d => { addCards(d, [card], today); })) notify('Flashcard added. It is due today.');
              }}><Layers />Make a flashcard</button>)}
            {entry.origin === 'edited' && <button className="btn small" onClick={() => ask('reset')}><RotateCcw />Back to the original</button>}
            {entry.origin === 'own' ? <DeleteButton text="Delete" label="Delete this pattern" title={`Delete “${entry.name}”?`}
              detail="Problems keep the name as a plain tag." onConfirm={() => {
                if (change(d => removePattern(d, entry.key))) leave('Pattern deleted');
              }} /> : <button className="btn small ghost" onClick={() => ask('remove')}><Trash2 />Remove from my library</button>}
          </div>
        </section>
      </aside>
    </div>
    {asking === 'reset' && <Confirm title="Go back to the original?" action="Use the original" danger
      detail="Your edits to this pattern are discarded. Problems that carry your name for it get the original name."
      onCancel={() => ask(undefined)} onConfirm={() => {
        ask(undefined);
        if (change(d => resetPattern(d, entry.key))) notify('Back to the original');
      }} />}
    {asking === 'remove' && <Confirm title={`Remove “${entry.name}” from your library?`} action="Remove"
      detail="You can restore it from the bottom of the pattern list. Your problems keep the name as a plain tag."
      onCancel={() => ask(undefined)} onConfirm={() => {
        ask(undefined);
        if (change(d => removePattern(d, entry.key))) leave('Removed. Restore it from the bottom of the list.');
      }} />}
  </div>;
}

// Edits a pattern, or writes a new one. `name` starts a new pattern off with a name already used on problems.
export function PatternDialog({ entryKey, name = '', close }: { entryKey?: string; name?: string; close: () => void }) {
  const { dsa, change } = useDsa();
  const { go, notify } = useStudy();
  const entries = useMemo(() => library(dsa), [dsa.patterns]);
  const entry = entries.find(candidate => candidate.key === entryKey);
  const [draft, setDraft] = useState<Draft>(() => draftOf(entry ?? { ...blankPattern(settingsOf(dsa).language), name }));
  const [start] = useState(() => JSON.stringify(draft));
  const [error, setError] = useState('');
  const set = (patch: Partial<Draft>) => {
    setDraft({ ...draft, ...patch });
    setError('');
  };
  const lines = (label: string, field: 'cues' | 'steps' | 'pitfalls' | 'variations', placeholder: string) =>
    <label>{label}<textarea rows={4} maxLength={20000} placeholder={placeholder} value={draft[field]} onChange={e => set({ [field]: e.target.value } as Partial<Draft>)} /></label>;
  return <Sheet title={entry ? 'Edit pattern' : 'New pattern'} dirty={JSON.stringify(draft) !== start} close={close}>{leave =>
    <form className="stack" noValidate onSubmit={e => {
      e.preventDefault();
      const title = draft.name.trim();
      if (!title) return setError('Give the pattern a name.');
      if (entries.some(other => other.key !== entry?.key && other.name.toLowerCase() === title.toLowerCase())) return setError(`You already have a pattern called “${title}”.`);
      let key = '';
      if (!change(d => { key = savePattern(d, entry?.key, draft); })) return;
      notify(entry ? 'Pattern saved' : 'Pattern added');
      close();
      if (!entry) go(`dsa/patterns/${key}`);
    }}>
      {entry && entry.origin !== 'own' && <p className="sheet-about">This changes your copy. The original that ships with StudyOS stays available.</p>}
      {error && <p className="error" role="alert">{error}</p>}
      <label>Pattern name<input required autoFocus={!entry && !name} maxLength={120} placeholder="Meet in the middle" value={draft.name} onChange={e => set({ name: e.target.value })} /></label>
      <label>In one or two sentences<textarea rows={2} maxLength={1000} placeholder="What the pattern does, in your own words" value={draft.summary}
        onChange={e => set({ summary: e.target.value })} /></label>
      <TagInput label="Topics" value={draft.topics} onChange={topics => set({ topics })} ideas={topicIdeas} placeholder="Arrays, Graphs…" />
      <small className="muted">In the four boxes below, write one point per line.</small>
      <div className="pair">{lines('When to reach for it', 'cues', 'The signs in a problem that point to this pattern')}
        {lines('How it goes', 'steps', 'The steps, in order')}</div>
      <div className="pair">{lines('Watch out for', 'pitfalls', 'Where it usually goes wrong')}
        {lines('Variations', 'variations', 'Well-known problems and twists')}</div>
      <Field label="Template" hint="Tab indents · Shift+Tab leaves the editor">
        <div className="row pattern-language"><LanguageSelect value={draft.language} onChange={language => set({ language })} /></div>
        <CodeEditor value={draft.code} language={draft.language} label="Template code" placeholder="A short template you can adapt…" onChange={code => set({ code })} /></Field>
      <div className="pair"><label>Time complexity<input maxLength={100} placeholder="O(n)" value={draft.time} onChange={e => set({ time: e.target.value })} /></label>
        <label>Space complexity<input maxLength={100} placeholder="O(1)" value={draft.space} onChange={e => set({ space: e.target.value })} /></label></div>
      <footer className="form-foot"><span className="grow" /><button type="button" className="btn" onClick={leave}>Cancel</button>
        <button type="submit" className="btn primary">Save pattern</button></footer>
    </form>}</Sheet>;
}
