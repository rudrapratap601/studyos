'use client';

// The DSA notebook: folders, tags, favorites and a trash, with notes that link to problems and to each other.
import { useMemo, useRef, useState, type ReactNode } from 'react';
import { CodeBlockLowlight } from '@tiptap/extension-code-block-lowlight';
import { TableKit } from '@tiptap/extension-table';
import { format } from 'date-fns';
import {
  ArchiveRestore, BetweenHorizontalEnd, BetweenVerticalEnd, ChevronDown, FileText, Folder as FolderIcon, FolderPlus, Grid2x2X, Inbox, Pencil, Plus,
  Star, Table, TableColumnsSplit, TableRowsSplit, Tag, Trash2, X,
} from 'lucide-react';
import { blankNote, folderPath, folderTree, noteTypes, removeFolder, removeNote, settingsOf, tally, type Dsa, type DsaNote, type Folder } from '@/lib/dsa';
import { id as newId, includes, plain } from '@/lib/study';
import { RichText, type Tool } from '../editor';
import { useStudy } from '../workspace';
import { DeleteButton, Empty, Filter, IconButton } from '../ui';
import { lowlight } from './code';
import { Popover, TagInput, plural } from './kit';
import { useDsa } from './store';

export type BookState = { scope: string; q: string };
const fence: Record<string, string> = { 'C++': 'cpp', Java: 'java', Python: 'python', JavaScript: 'javascript', TypeScript: 'typescript', C: 'c', 'C#': 'csharp',
  Go: 'go', Rust: 'rust', Kotlin: 'kotlin', Swift: 'swift', SQL: 'sql' };
// `LANG` becomes the fence for your default language.
const templates: { type: DsaNote['type']; name: string; about: string; text: string }[] = [
  { type: 'Note', name: 'Blank note', about: 'Start from nothing', text: '' },
  { type: 'Concept', name: 'Concept', about: 'What, why, when and pitfalls', text: '## What it is\n\n## Why it works\n\n## When to use it\n\n## Common mistakes\n\n## Problems that use it\n' },
  { type: 'Data structure', name: 'Data structure', about: 'Operations and their costs',
    text: '## What it stores\n\n## Operations\n\n| Operation | Time | Notes |\n| --- | --- | --- |\n| Insert |  |  |\n| Delete |  |  |\n| Search |  |  |\n\n## Implementation\n\n```LANG\n\n```\n\n## Reach for it when\n' },
  { type: 'Algorithm', name: 'Algorithm', about: 'Idea, steps, code and complexity',
    text: '## Idea\n\n## Steps\n\n1. \n\n## Code\n\n```LANG\n\n```\n\n## Complexity\n\n- Time: \n- Space: \n\n## Pitfalls\n' },
  { type: 'Pattern', name: 'Pattern', about: 'When to reach for it, with a template',
    text: '## When to reach for it\n\n## Template\n\n```LANG\n\n```\n\n## Variations\n\n## Before submitting\n\n- [ ] \n' },
  { type: 'Problem write-up', name: 'Problem write-up', about: 'Your own editorial',
    text: '## Problem in my words\n\n## First idea and why it fails\n\n## Key insight\n\n## Solution\n\n```LANG\n\n```\n\n## What I would do differently\n' },
  { type: 'Cheat sheet', name: 'Cheat sheet', about: 'A quick reference table', text: '| Situation | Reach for | Why |\n| --- | --- | --- |\n|  |  |  |\n' },
];
const extras = [CodeBlockLowlight.configure({ lowlight, defaultLanguage: null }), TableKit.configure({ table: { resizable: false } })];
const tools: Tool[] = [
  { label: 'Table', icon: Table, active: 'table', run: editor => editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run() },
  { label: 'Add a row below', icon: BetweenHorizontalEnd, within: 'table', run: editor => editor.chain().focus().addRowAfter().run() },
  { label: 'Add a column to the right', icon: BetweenVerticalEnd, within: 'table', run: editor => editor.chain().focus().addColumnAfter().run() },
  { label: 'Delete this row', icon: TableRowsSplit, within: 'table', run: editor => editor.chain().focus().deleteRow().run() },
  { label: 'Delete this column', icon: TableColumnsSplit, within: 'table', run: editor => editor.chain().focus().deleteColumn().run() },
  { label: 'Delete the table', icon: Grid2x2X, within: 'table', run: editor => editor.chain().focus().deleteTable().run() },
];
export function createNote(dsa: Dsa, scope: string, template = templates[0]) {
  const folder = scope.startsWith('f:') && dsa.folders[scope.slice(2)] ? scope.slice(2) : '';
  const note = blankNote(folder, template.text.replaceAll('LANG', fence[settingsOf(dsa).language] || ''), template.type);
  return scope.startsWith('t:') ? { ...note, tags: [scope.slice(2)] } : scope === 'starred' ? { ...note, favorite: true } : note;
}
// A new note lands in the folder, tag or favorites you are looking at.
function useCreate(state: BookState, setState: (next: BookState) => void) {
  const { dsa, change } = useDsa();
  const { go } = useStudy();
  return (template = templates[0]) => {
    const note = createNote(dsa, state.scope, template);
    if (!change(d => { d.notes[note.id] = note; })) return;
    setState({ scope: state.scope === 'trash' ? 'all' : state.scope, q: '' });
    go(`dsa/notebook/${note.id}`);
  };
}
export function NewNote({ state, setState }: { state: BookState; setState: (next: BookState) => void }) {
  const create = useCreate(state, setState);
  return <Popover label="New note" align="right" look="btn primary" button={<><Plus />New note</>} className="template-pop">{close => <div className="stack">
    {templates.map(t => <button key={t.name} className="template-row" onClick={() => {
      close();
      create(t);
    }}><b>{t.name}</b><small className="muted">{t.about}</small></button>)}</div>}</Popover>;
}

function Editor({ note }: { note: DsaNote }) {
  const { dsa, change } = useDsa();
  const { go, notify } = useStudy();
  const amend = (patch: Partial<DsaNote>) => change(d => {
    if (d.notes[note.id]) Object.assign(d.notes[note.id], patch, { updated: Date.now() });
  });
  const problems = useMemo(() => Object.values(dsa.problems).sort((a, b) => a.title.localeCompare(b.title)), [dsa.problems]);
  const others = Object.values(dsa.notes).filter(n => n.id !== note.id && !n.trashed).sort((a, b) => a.title.localeCompare(b.title));
  const backlinks = others.filter(n => n.links.includes(note.id));
  const tags = [...new Set([...tally(others, n => n.tags), ...tally(problems, p => p.topics)].map(t => t.name))];
  const folders = Object.values(dsa.folders).map(f => ({ id: f.id, path: folderPath(dsa.folders, f.id) })).sort((a, b) => a.path.localeCompare(b.path));
  const words = plain(note.text).split(/\s+/).filter(Boolean).length;
  const linked = note.problems.length + note.links.length + backlinks.length;
  const [links, showLinks] = useState(linked > 0);
  return <div className="note-editor stack nb-editor">
    {note.trashed > 0 && <div className="notice row spread wrap"><span>This note is in the trash.</span>
      <span className="row"><button className="btn small" onClick={() => amend({ trashed: 0 })}><ArchiveRestore />Restore</button>
        <DeleteButton text="Delete forever" label={`Delete ${note.title} forever`} title={`Delete “${note.title}” forever?`} onConfirm={() => {
          change(d => { removeNote(d, note.id); });
          notify('Note deleted');
          go('dsa/notebook');
        }} /></span></div>}
    <div className="row spread nb-bar">
      <div className="row wrap">
        <select aria-label="Folder" value={dsa.folders[note.folder] ? note.folder : ''} onChange={e => amend({ folder: e.target.value })}>
          <option value="">No folder</option>{folders.map(f => <option key={f.id} value={f.id}>{f.path}</option>)}</select>
        <select aria-label="Kind of note" value={note.type} onChange={e => amend({ type: e.target.value as DsaNote['type'] })}>
          {noteTypes.map(type => <option key={type}>{type}</option>)}</select>
      </div>
      <div className="row note-actions">
        <IconButton icon={Star} className={note.favorite ? 'gold' : ''} label={note.favorite ? 'Remove from favorites' : 'Add to favorites'}
          onClick={() => amend({ favorite: !note.favorite })} />
        {!note.trashed && <IconButton icon={Trash2} className="delete-btn" label={`Move ${note.title} to the trash`} onClick={() => {
          amend({ trashed: Date.now() });
          notify('Moved to the trash');
          go('dsa/notebook');
        }} />}
      </div>
    </div>
    <input className="note-title" aria-label="Note title" maxLength={190} value={note.title} onChange={e => amend({ title: e.target.value.trimStart() || 'Untitled' })} />
    <TagInput label="Tags" value={note.tags} onChange={next => amend({ tags: next })} ideas={tags} placeholder="Add tags" />
    <RichText docKey={note.id} value={note.text} onChange={text => amend({ text })} extras={extras} tools={tools} ownCodeBlock />
    <details className="nb-links" open={links} onToggle={e => showLinks(e.currentTarget.open)}>
      <summary>Links<small>{linked || ''}</small><ChevronDown /></summary>
      <div className="link-group"><small className="eyebrow">Problems</small><div className="row wrap">
        {note.problems.map(key => dsa.problems[key] && <span key={key} className="tag-chip"><a href={`#dsa/problems/${key}`}>{dsa.problems[key].title}</a>
          <button aria-label={`Unlink ${dsa.problems[key].title}`} onClick={() => amend({ problems: note.problems.filter(x => x !== key) })}><X /></button></span>)}
        <select aria-label="Link a problem" value="" onChange={e => amend({ problems: [...note.problems, e.target.value].slice(0, 200) })}>
          <option value="">Link a problem…</option>{problems.filter(p => !note.problems.includes(p.id)).map(p => <option key={p.id} value={p.id}>{p.title}</option>)}</select></div></div>
      <div className="link-group"><small className="eyebrow">Notes</small><div className="row wrap">
        {note.links.map(key => dsa.notes[key] && <span key={key} className="tag-chip"><a href={`#dsa/notebook/${key}`}>{dsa.notes[key].title}</a>
          <button aria-label={`Unlink ${dsa.notes[key].title}`} onClick={() => amend({ links: note.links.filter(x => x !== key) })}><X /></button></span>)}
        <select aria-label="Link another note" value="" onChange={e => amend({ links: [...note.links, e.target.value].slice(0, 200) })}>
          <option value="">Link another note…</option>{others.filter(n => !note.links.includes(n.id)).map(n => <option key={n.id} value={n.id}>{n.title}</option>)}</select></div></div>
      {backlinks.length > 0 && <div className="link-group"><small className="eyebrow">Linked from</small><div className="row wrap">
        {backlinks.map(n => <a key={n.id} className="tag-chip" href={`#dsa/notebook/${n.id}`}>{n.title}</a>)}</div></div>}
    </details>
    <small className="muted">Auto-save · {format(note.updated, 'MMM d, h:mm a')} · {plural(words, 'word')}</small>
  </div>;
}

export function Notebook({ state, setState, selected }: { state: BookState; setState: (next: BookState) => void; selected?: string }) {
  const { dsa, change } = useDsa();
  const { notify } = useStudy();
  const { scope, q } = state;
  const [naming, rename] = useState<{ id: string; name: string } | null>(null);
  // Enter and leaving the box both save the folder name; this makes sure one edit is saved once.
  const settled = useRef(false);
  const setNaming = (next: { id: string; name: string } | null) => {
    if (next && !naming) settled.current = false;
    rename(next);
  };
  const notes = useMemo(() => Object.values(dsa.notes), [dsa.notes]);
  const live = notes.filter(n => !n.trashed);
  const tags = tally(live, n => n.tags);
  const within = (n: DsaNote) => scope === 'trash' ? n.trashed > 0 : !n.trashed && (scope === 'all' || (scope === 'starred' && n.favorite) ||
    (scope.startsWith('f:') && folderTree(dsa.folders, scope.slice(2)).has(n.folder)) || (scope.startsWith('t:') && n.tags.some(t => t.toLowerCase() === scope.slice(2).toLowerCase())));
  const list = notes.filter(within).filter(n => includes(q, n.title, n.text, n.tags.join(' '))).sort((a, b) => b.updated - a.updated);
  const current = (selected && dsa.notes[selected]) || list[0];
  const pick = (next: string) => setState({ ...state, scope: next });
  const create = useCreate(state, setState);
  const saveFolder = () => {
    if (settled.current) return;
    settled.current = true;
    if (!naming || !naming.name.trim()) return setNaming(null);
    const name = naming.name.trim().slice(0, 80);
    const parent = scope.startsWith('f:') && dsa.folders[scope.slice(2)] ? scope.slice(2) : '';
    const key = naming.id || newId();
    if (change(d => {
      if (naming.id) d.folders[naming.id].name = name;
      else d.folders[key] = { id: key, name, parent, created: Date.now() };
    }) && !naming.id) pick(`f:${key}`);
    setNaming(null);
  };
  const branch = (parent: string, depth: number): ReactNode => Object.values(dsa.folders).filter(f => f.parent === parent || (!parent && !dsa.folders[f.parent] && f.parent))
    .sort((a, b) => a.name.localeCompare(b.name)).map((f: Folder) => <div key={f.id}>
      {naming?.id === f.id ? <form className="nb-naming" style={{ paddingLeft: 10 + depth * 14 }} onSubmit={e => {
        e.preventDefault();
        saveFolder();
      }}><input autoFocus aria-label="Folder name" maxLength={80} value={naming.name} onChange={e => setNaming({ ...naming, name: e.target.value })} onBlur={saveFolder} /></form> :
        <div className={`nb-scope ${scope === `f:${f.id}` ? 'selected' : ''}`} style={{ paddingLeft: 10 + depth * 14 }}>
          <button className="grow min-w-0 row" onClick={() => pick(`f:${f.id}`)}><FolderIcon /><span className="cut">{f.name}</span>
            <small>{live.filter(n => folderTree(dsa.folders, f.id).has(n.folder)).length || ''}</small></button>
          <IconButton icon={Pencil} label={`Rename ${f.name}`} onClick={() => setNaming({ id: f.id, name: f.name })} />
          <DeleteButton label={`Delete the folder ${f.name}`} title={`Delete the folder “${f.name}”?`} detail="Its notes and subfolders move up one level. No note is deleted."
            onConfirm={() => {
              change(d => { removeFolder(d, f.id); });
              if (scope === `f:${f.id}`) pick('all');
              notify('Folder deleted');
            }} />
        </div>}
      {depth < 6 && branch(f.id, depth + 1)}
    </div>);
  const fixed: [string, string, typeof Inbox, number][] = [['all', 'All notes', Inbox, live.length], ['starred', 'Favorites', Star, live.filter(n => n.favorite).length]];

  return <div className="nb card">
    <nav className="nb-side" aria-label="Notebook sections">
      {fixed.map(([key, name, Icon, count]) => <div key={key} className={`nb-scope ${scope === key ? 'selected' : ''}`}>
        <button className="grow row" onClick={() => pick(key)}><Icon /><span className="cut">{name}</span><small>{count || ''}</small></button></div>)}
      <div className="row spread nb-heading"><small className="eyebrow">Folders</small>
        <IconButton icon={FolderPlus} label={scope.startsWith('f:') ? 'New folder inside this one' : 'New folder'} onClick={() => setNaming({ id: '', name: '' })} /></div>
      {branch('', 0)}
      {naming && !naming.id && <form className="nb-naming" onSubmit={e => {
        e.preventDefault();
        saveFolder();
      }}><input autoFocus aria-label="New folder name" placeholder="Folder name" maxLength={80} value={naming.name}
        onChange={e => setNaming({ ...naming, name: e.target.value })} onBlur={saveFolder} /></form>}
      {!Object.keys(dsa.folders).length && !naming && <small className="muted nb-hint">Group notes by topic: Graphs, DP, Trees…</small>}
      {tags.length > 0 && <><div className="nb-heading"><small className="eyebrow">Tags</small></div>
        <div className="row wrap nb-tags">{tags.slice(0, 30).map(t => <button key={t.name} className="pill pick" aria-pressed={scope === `t:${t.name}`}
          onClick={() => pick(scope === `t:${t.name}` ? 'all' : `t:${t.name}`)}><Tag />{t.name}</button>)}</div></>}
      <div className={`nb-scope nb-trash ${scope === 'trash' ? 'selected' : ''}`}>
        <button className="grow row" onClick={() => pick('trash')}><Trash2 /><span>Trash</span><small>{notes.length - live.length || ''}</small></button></div>
    </nav>

    <div className="nb-list">
      <Filter value={q} set={value => setState({ ...state, q: value })} placeholder="Search notes" />
      {scope === 'trash' && list.length > 0 && <DeleteButton text="Empty the trash" label="Empty the trash" title={`Delete ${plural(list.length, 'note')} forever?`}
        onConfirm={() => {
          change(d => list.forEach(n => removeNote(d, n.id)));
          notify('Trash emptied');
        }} />}
      <div>{list.map(n => <a key={n.id} href={`#dsa/notebook/${n.id}`} className={`note-item block ${n.id === current?.id ? 'selected' : ''}`}>
        <b className="cut block">{n.favorite && <Star className="nb-star" />}{n.title}</b>
        <span className="muted cut block">{plain(n.text).slice(0, 120) || 'Empty note'}</span>
        <small>{n.type !== 'Note' ? `${n.type} · ` : ''}{format(n.updated, 'MMM d')}{n.folder && dsa.folders[n.folder] ? ` · ${dsa.folders[n.folder].name}` : ''}</small></a>)}</div>
      {!list.length && <small className="muted nb-hint">{scope === 'trash' ? 'The trash is empty.' : q ? 'No notes match your search.' : 'No notes here yet.'}</small>}
    </div>

    {current ? <Editor key={current.id} note={current} /> : <Empty icon={FileText} title="Write your first DSA note"
      text="Concepts, patterns, templates and write-ups, linked to the problems they help with.">
      <button className="btn primary" onClick={() => create()}><Plus />New note</button></Empty>}
  </div>;
}
