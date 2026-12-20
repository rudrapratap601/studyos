'use client';

// Code templates: implementations worth having at hand, grouped by what they are for. The built-in ones are checked by
// compiling and running them; any of them can be edited, removed and restored, and you can add your own in any language.
import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Braces, Check, Copy, Pencil, RotateCcw, Trash2, Undo2 } from 'lucide-react';
import { blankTemplate, settingsOf, templateGroups } from '@/lib/dsa';
import { findEntry, library, points } from '@/lib/dsa-patterns';
import {
  hiddenTemplates, removeTemplate, resetTemplate, restoreTemplate, saveTemplate, templateLibrary, type TemplateDraft, type TemplateEntry,
} from '@/lib/dsa-templates';
import { includes } from '@/lib/study';
import { useStudy } from '../workspace';
import { Confirm, DeleteButton, Empty, Filter } from '../ui';
import { CodeEditor, CodeView, LanguageSelect } from './code';
import { Sheet } from './forms';
import { Choice, Field, TagInput, plural, type Section } from './kit';
import { useDsa } from './store';

const shows = ['All', 'Yours'] as const;
const origins = { 'built-in': '', edited: 'Edited', own: 'Yours' };
const groupOf = (entry: Pick<TemplateEntry, 'group'>) => entry.group.trim() || 'Other';
const lineCount = (code: string) => code.trim() ? code.trim().split('\n').length : 0;
const draftOf = (source: TemplateDraft): TemplateDraft => ({
  name: source.name, group: source.group, summary: source.summary, notes: source.notes, language: source.language, code: source.code,
  time: source.time, space: source.space, patterns: [...source.patterns],
});

export function TemplateList() {
  const { dsa, change } = useDsa();
  const { notify } = useStudy();
  const [q, setQ] = useState('');
  const [group, setGroup] = useState('');
  const [show, setShow] = useState<(typeof shows)[number]>('All');
  const entries = useMemo(() => templateLibrary(dsa), [dsa.templates]);
  const hidden = useMemo(() => hiddenTemplates(dsa), [dsa.templates]);
  // The groups in their usual order, then any you made up yourself.
  const groups = [...new Set([...templateGroups.filter(name => entries.some(entry => groupOf(entry) === name)), ...entries.map(groupOf)])];
  const visible = entries.filter(entry => (show === 'All' || entry.origin !== 'built-in') && (!group || groupOf(entry) === group) &&
    includes(q, entry.name, entry.summary, entry.group, entry.language, ...entry.patterns));
  return <>
    <div className="toolbar"><Filter value={q} set={setQ} placeholder="Search templates by name, use or pattern" />
      <select aria-label="Group" value={group} onChange={e => setGroup(e.target.value)}><option value="">All groups</option>
        {groups.map(name => <option key={name}>{name}</option>)}</select>
      <Choice label="Show" value={show} options={shows} onChange={setShow} /></div>
    {groups.filter(name => visible.some(entry => groupOf(entry) === name)).map(name => <section key={name} className="template-group">
      <h2 className="eyebrow">{name}</h2>
      <div className="pattern-grid">{visible.filter(entry => groupOf(entry) === name).map(entry =>
        <a key={entry.key} className="card pad pattern-card template-card" href={`#dsa/templates/${entry.key}`}>
          <div className="row spread"><h2 className="cut">{entry.name}</h2>{origins[entry.origin] && <span className="pill">{origins[entry.origin]}</span>}</div>
          <p className="muted">{entry.summary}</p>
          <div className="pattern-foot"><small className="grow cut">{[entry.language || 'Code', entry.time.split(',')[0]].filter(Boolean).join(' · ')}</small>
            <small className="muted">{plural(lineCount(entry.code), 'line')}</small></div>
        </a>)}</div>
    </section>)}
    {!visible.length && <section className="card"><Empty icon={Braces} title="No template matches"
      text={show === 'Yours' && !q && !group ? 'You have not added or edited a template yet.' : 'Try another search or group.'}>
      <button className="btn" onClick={() => {
        setQ('');
        setGroup('');
        setShow('All');
      }}>Show all templates</button></Empty></section>}
    {hidden.length > 0 && <details className="import-pane removed-patterns"><summary>{plural(hidden.length, 'template')} removed from your library</summary>
      {hidden.map(template => <div key={template.key} className="row spread"><span>{template.name}</span>
        <button className="btn small" onClick={() => {
          if (change(d => restoreTemplate(d, template.key))) notify(`${template.name} is back in your library`);
        }}><Undo2 />Restore</button></div>)}</details>}
  </>;
}

export function TemplatePage({ id, open }: Pick<Section, 'open'> & { id: string }) {
  const { dsa, change } = useDsa();
  const { go, notify } = useStudy();
  const [asking, ask] = useState<'reset' | 'remove'>();
  const [copied, setCopied] = useState(false);
  const entries = useMemo(() => templateLibrary(dsa), [dsa.templates]);
  const patterns = useMemo(() => library(dsa), [dsa.patterns]);
  const entry = entries.find(candidate => candidate.key === id);
  useEffect(() => {
    if (!entry) go('dsa/templates');
  }, [entry, go]);
  if (!entry) return null;
  const notes = points(entry.notes);
  const leave = (message: string) => {
    notify(message);
    go('dsa/templates');
  };
  return <div className="dp-page">
    <a className="text-link" href="#dsa/templates"><ArrowLeft />All templates</a>
    <header className="card pad dp-hero pattern-hero">
      <div className="min-w-0 grow">
        <div className="row wrap dp-badges"><span className="pill pattern">{groupOf(entry)}</span>{origins[entry.origin] && <span className="pill">{origins[entry.origin]}</span>}
          <small className="muted">{[entry.language, entry.time && `Time ${entry.time}`, entry.space && `Space ${entry.space}`].filter(Boolean).join(' · ')}</small></div>
        <h1 className="dp-title">{entry.name}</h1>
        {entry.summary.trim() && <p className="pattern-summary">{entry.summary}</p>}
      </div>
      <div className="row wrap dp-hero-actions">
        <button className="btn" onClick={() => open({ kind: 'template', entry: entry.key })}><Pencil />Edit</button>
        <button className="btn primary" onClick={async () => {
          try {
            await navigator.clipboard.writeText(entry.code);
            setCopied(true);
            window.setTimeout(() => setCopied(false), 1600);
          } catch {
            notify('Copying is blocked in this browser. Select the code and copy it by hand.');
          }
        }}>{copied ? <><Check />Copied</> : <><Copy />Copy code</>}</button>
      </div>
    </header>

    <div className="dp-layout">
      <div className="min-w-0 stack">
        <section className="card pad stack template-code">
          <div><h2>Code</h2><small className="muted">{entry.origin === 'built-in' ? 'Compiled and run against known answers before it shipped. ' : ''}
            Type it out once before you rely on it: that is how you find out which part you do not understand.</small></div>
          <CodeView code={entry.code} language={entry.language} /></section>
      </div>

      <aside className="stack">
        {notes.length > 0 && <section className="card pad pattern-points template-notes"><h2>Good to know</h2>
          <ul>{notes.map((note, i) => <li key={i}>{note}</li>)}</ul></section>}
        {entry.patterns.length > 0 && <section className="card pad stack"><div><h2>Goes with</h2><small className="muted">The patterns this code belongs to.</small></div>
          <div className="row wrap">{entry.patterns.map(name => {
            const pattern = findEntry(patterns, name);
            return pattern ? <a key={name} className="pill pattern" href={`#dsa/patterns/${pattern.key}`}>{name}</a> : <span key={name} className="pill pattern">{name}</span>;
          })}</div></section>}
        <section className="card pad stack"><h2>In your library</h2>
          <p className="muted">{entry.origin === 'own' ? 'A template you added.' : entry.origin === 'edited' ? 'Your edited copy of a template that ships with StudyOS.' :
            'Ships with StudyOS. Edit it to make it yours; the original stays available.'}</p>
          <div className="row wrap">
            {entry.origin === 'edited' && <button className="btn small" onClick={() => ask('reset')}><RotateCcw />Back to the original</button>}
            {entry.origin === 'own' ? <DeleteButton text="Delete" label="Delete this template" title={`Delete “${entry.name}”?`} onConfirm={() => {
              if (change(d => removeTemplate(d, entry.key))) leave('Template deleted');
            }} /> : <button className="btn small ghost" onClick={() => ask('remove')}><Trash2 />Remove from my library</button>}
          </div>
        </section>
      </aside>
    </div>
    {asking === 'reset' && <Confirm title="Go back to the original?" action="Use the original" danger detail="Your edits to this template are discarded."
      onCancel={() => ask(undefined)} onConfirm={() => {
        ask(undefined);
        if (change(d => resetTemplate(d, entry.key))) notify('Back to the original');
      }} />}
    {asking === 'remove' && <Confirm title={`Remove “${entry.name}” from your library?`} action="Remove" detail="You can restore it from the bottom of the template list."
      onCancel={() => ask(undefined)} onConfirm={() => {
        ask(undefined);
        if (change(d => removeTemplate(d, entry.key))) leave('Removed. Restore it from the bottom of the list.');
      }} />}
  </div>;
}

// Edits a template, or writes a new one.
export function TemplateDialog({ entryKey, close }: { entryKey?: string; close: () => void }) {
  const { dsa, change } = useDsa();
  const { go, notify } = useStudy();
  const entries = useMemo(() => templateLibrary(dsa), [dsa.templates]);
  const patternNames = useMemo(() => library(dsa).map(pattern => pattern.name), [dsa.patterns]);
  const entry = entries.find(candidate => candidate.key === entryKey);
  const [draft, setDraft] = useState<TemplateDraft>(() => draftOf(entry ?? blankTemplate(settingsOf(dsa).language)));
  const [start] = useState(() => JSON.stringify(draft));
  const [error, setError] = useState('');
  const set = (patch: Partial<TemplateDraft>) => {
    setDraft({ ...draft, ...patch });
    setError('');
  };
  const groups = [...new Set([...templateGroups, ...entries.map(groupOf), groupOf(draft)])];
  return <Sheet title={entry ? 'Edit template' : 'New template'} dirty={JSON.stringify(draft) !== start} close={close}>{leave =>
    <form className="stack" noValidate onSubmit={e => {
      e.preventDefault();
      const title = draft.name.trim();
      if (!title) return setError('Give the template a name.');
      if (!draft.code.trim()) return setError('Paste or type the code.');
      if (entries.some(other => other.key !== entry?.key && other.name.toLowerCase() === title.toLowerCase())) return setError(`You already have a template called “${title}”.`);
      let key = '';
      if (!change(d => { key = saveTemplate(d, entry?.key, draft); })) return;
      notify(entry ? 'Template saved' : 'Template added');
      close();
      if (!entry) go(`dsa/templates/${key}`);
    }}>
      {entry && entry.origin !== 'own' && <p className="sheet-about">This changes your copy. The original that ships with StudyOS stays available.</p>}
      {error && <p className="error" role="alert">{error}</p>}
      <div className="pair"><label>Template name<input required autoFocus={!entry} maxLength={120} placeholder="Disjoint set with rollback" value={draft.name} onChange={e => set({ name: e.target.value })} /></label>
        <label>Group<select value={groupOf(draft)} onChange={e => set({ group: e.target.value })}>{groups.map(name => <option key={name}>{name}</option>)}</select></label></div>
      <label>What it is for<textarea rows={2} maxLength={1000} placeholder="What the code does and when you reach for it" value={draft.summary}
        onChange={e => set({ summary: e.target.value })} /></label>
      <Field label="Code" hint="Tab indents · Shift+Tab leaves the editor">
        <div className="row pattern-language"><LanguageSelect value={draft.language} onChange={language => set({ language })} /></div>
        <CodeEditor value={draft.code} language={draft.language} label="Template code" placeholder="The code you want to have at hand…" onChange={code => set({ code })} /></Field>
      <label>Good to know<textarea rows={4} maxLength={20000} placeholder="One point per line: how to adapt it, what it assumes, where it goes wrong" value={draft.notes}
        onChange={e => set({ notes: e.target.value })} /></label>
      <div className="pair"><label>Time complexity<input maxLength={100} placeholder="O(log n) per query" value={draft.time} onChange={e => set({ time: e.target.value })} /></label>
        <label>Space complexity<input maxLength={100} placeholder="O(n)" value={draft.space} onChange={e => set({ space: e.target.value })} /></label></div>
      <TagInput label="Patterns it goes with" value={draft.patterns} onChange={patterns => set({ patterns })} ideas={patternNames} placeholder="Sliding window…" />
      <footer className="form-foot"><span className="grow" /><button type="button" className="btn" onClick={leave}>Cancel</button>
        <button type="submit" className="btn primary">Save template</button></footer>
    </form>}</Sheet>;
}
