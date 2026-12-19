'use client';

import { useState } from 'react';
import {
  Archive, ArchiveRestore, ArrowDown, ArrowUp, ArrowUpDown, BookOpen, Check, ChevronRight, Clock3, Folder, Folders,
  GripVertical, Link2, ListTree, Pencil, Play, Plus, RefreshCw, X,
} from 'lucide-react';
import {
  arrange, colors, descendants, detach, duration, id, includes, keepDone, move, newLesson, parseYouTube, pathFor, plans,
  progress, removeCourse, stamp, type Category, type Course, type Meta,
} from '@/lib/study';
import { ChapterFields } from './chapters';
import { Cover } from './dashboard';
import { Spinner, useStudy } from './workspace';
import { CategorySelect, DeleteButton, Empty, Filter, FormFoot, Header, IconButton, Meter, Modal, NewCourse, Palette, tone } from './ui';

export function Courses() {
  const { data, route, show, go, change, notify } = useStudy();
  const [archived, toggle] = useState(false);
  const [query, setQuery] = useState('');
  const category = data.categories.find(k => k.id === route[1]);
  const nested = category && descendants(data.categories, category.id);
  const inScope = data.courses.filter(c => c.archived === archived && (!nested || nested.has(c.category)));
  const courses = inScope.filter(c => includes(query, c.name, c.creator, ...c.lessons.map(l => l.title)));
  // Inside a category the order is a learning path, so each course shows its step.
  const steps = !!category && !archived && !query && courses.length > 1;
  const upcoming = (key: string) => plans(data).find(p => p.course.id === key)?.blocks || 0;
  const keeps = 'Notes, DSA problems and completed study blocks are kept.';
  const filter = (id: string) => go(id ? `courses/${id}` : 'courses');
  return <div className="page"><Header title="My courses" subtitle="Your playlists and custom collections."
    actions={<><button className="btn" onClick={() => show({ kind: 'category' })}><Folders />Categories</button>
      <NewCourse category={category?.id} /></>} />
    <div className="toolbar"><div className="segmented"><button onClick={() => toggle(false)} className={!archived ? 'selected' : ''}>Active</button>
      <button onClick={() => toggle(true)} className={archived ? 'selected' : ''}>Archived</button></div>
      <Filter value={query} set={setQuery} placeholder="Search lectures and courses" />
      <CategorySelect value={category?.id || ''} set={filter} empty="All categories" />
      {!archived && inScope.length > 1 && <button className="btn" onClick={() => show({ kind: 'order', category: category?.id })}>
        <ArrowUpDown />Reorder</button>}
    </div>
    <div className="row wrap mb-5">
      {category && <button className="btn small" onClick={() => filter(category.parent)}>← Back</button>}
      {data.categories.filter(c => c.parent === (category?.id || '')).map(c => <button className="folder-btn" key={c.id} style={tone(c.color)} onClick={() => filter(c.id)}>
        <Folder />{c.name}</button>)}
    </div>
    <div className="course-grid">{courses.map((c, step) => {
      const p = progress(c);
      return <article className="card library-course" key={c.id}>
        <button className="art-btn" onClick={() => go(`learn/${c.id}`)} aria-label={`Open ${c.name}`}><Cover course={c} />
          {steps && <span className="step-tag">Step {step + 1}</span>}
          <span className="art-tag"><Clock3 />{p.remaining > 0 ? `${duration(p.remaining)} left` : p.percent === 100 ? 'Completed' : 'Self-paced'}</span></button>
        <div className="pad stack"><div><small className="muted cut block">{pathFor(data.categories, c.category) || 'Uncategorized'}</small>
          <h2 className="mt-1"><a href={`#learn/${c.id}`}>{c.name}</a></h2>{c.creator && <small className="muted">{c.creator}</small>}</div>
          <div><small className="row spread muted mb-2"><span>{p.done} of {p.total} {p.unit}</span>{p.percent}%</small>
            <Meter value={p.percent} /></div>
          <div className="row"><button className="btn tinted grow" onClick={() => go(`learn/${c.id}`)}><Play />{p.percent === 100 ? 'Revisit' : 'Open course'}</button>
            <IconButton label={`Edit ${c.name}`} icon={Pencil} onClick={() => show({ kind: 'course', id: c.id })} />
            <IconButton label={archived ? 'Restore course' : 'Archive course'} icon={archived ? ArchiveRestore : Archive}
              onClick={() => change(s => { s.courses.find(x => x.id === c.id)!.archived = !archived; })} />
            <DeleteButton label={`Delete ${c.name}`} title={`Delete “${c.name}”?`}
              detail={upcoming(c.id) ? `Its ${upcoming(c.id)} upcoming study block${upcoming(c.id) === 1 ? '' : 's'} will be removed too. ${keeps}` : keeps}
              onConfirm={() => {
                change(s => { removeCourse(s, c.id); });
                notify('Course deleted');
              }} /></div>
        </div></article>;
    })}</div>
    {!courses.length && <div className="card"><Empty icon={BookOpen} title={archived ? 'No archived courses' : 'No matching courses'}
      text={query ? 'Try another title or category.' : 'Import a playlist or combine videos from different channels.'}>
      {!archived && <NewCourse category={category?.id} />}</Empty></div>}
  </div>;
}

export function Categories() {
  const { data, change, notify } = useStudy();
  const empty = (): Category => ({ id: '', name: '', color: colors[data.categories.length % colors.length], parent: '' });
  const [item, set] = useState(empty);
  return <Modal title="Manage categories">
    <form className="stack" onSubmit={e => {
      e.preventDefault();
      if (!item.name.trim()) return;
      const saved = change(d => {
        if (item.id) Object.assign(d.categories.find(c => c.id === item.id)!, item);
        else d.categories.push({ ...item, id: id() });
      });
      if (!saved) return;
      notify(item.id ? 'Category updated' : 'Category created');
      set(empty());
    }}>
      <div className="pair"><label>Category name<input autoFocus required placeholder="e.g. Machine learning" value={item.name} maxLength={80}
        onChange={e => set({ ...item, name: e.target.value })} /></label>
        <label>Parent category<CategorySelect value={item.parent} exclude={item.id ? descendants(data.categories, item.id) : undefined}
          set={parent => set({ ...item, parent })} empty="Top level" /></label></div>
      <Palette value={item.color} choices={colors} set={color => set({ ...item, color })} />
      <div className="row"><button className="btn primary">{item.id ? 'Update category' : 'Create category'}</button>
        {item.id && <button type="button" className="btn" onClick={() => set(empty())}>Cancel edit</button>}</div>
    </form>
    <div className="scroll-box mt-4">{data.categories.map(c => <div key={c.id} className="row line-row"><Folder style={{ color: c.color }} />
      <span className="grow">{pathFor(data.categories, c.id)}</span>
      <IconButton icon={Pencil} label={`Edit ${c.name}`} onClick={() => set(c)} />
      <DeleteButton label={`Delete ${c.name}`} title={`Delete “${c.name}”?`}
        detail={`Its courses and links move to ${data.categories.find(k => k.id === c.parent)?.name ? `“${data.categories.find(k => k.id === c.parent)!.name}”` : 'the top level'}.`}
        onConfirm={() => {
          change(d => {
            d.categories = d.categories.filter(x => x.id !== c.id);
            d.categories.forEach(k => { if (k.parent === c.id) k.parent = c.parent; });
            [...d.courses, ...d.links].forEach(k => { if (k.category === c.id) k.category = c.parent; });
          });
          notify('Category deleted');
          set(empty());
        }} /></div>)}</div>
  </Modal>;
}

type PageResult = { items: Meta[]; next?: string; skipped?: number; title: string; creator: string };
export function CourseEditor() {
  const { data, config, change, call, notify, popup, show, route, go } = useStudy();
  const current = data.courses.find(c => c.id === popup?.id);
  const [draft, set] = useState<Course>(() => current || {
    name: '', creator: '', color: colors[data.courses.length % colors.length], category: popup?.category || '',
    lessons: [], current: '', archived: false, touched: Date.now(), id: id(), playlist: '',
  });
  const [url, setUrl] = useState('');
  const [whole, setWhole] = useState(true);
  const [manual, setManual] = useState(false);
  const [title, setTitle] = useState('');
  const [minutes, setMinutes] = useState('');
  const [drag, setDrag] = useState(-1);
  const [topicsFor, setTopicsFor] = useState('');
  const [busy, setBusy] = useState('');
  const [hint, setHint] = useState('');
  const [failure, setFailure] = useState('');
  const [newCategory, setCategory] = useState('');
  const [creating, startCategory] = useState(false);
  const parsed = parseYouTube(url);
  const patch = (values: Partial<Course>) => set(c => ({ ...c, ...values }));
  const reorder = (from: number, to: number) => {
    const lessons = [...draft.lessons];
    move(lessons, from, to);
    patch({ lessons });
  };
  async function load(refresh = false) {
    setHint('');
    setFailure('');
    const playlist = refresh ? draft.playlist : parsed.playlist && (!parsed.video || (whole && !manual)) ? parsed.playlist : '';
    if (!playlist && !parsed.video) return setFailure('Enter a valid YouTube video or playlist URL.');
    if (manual && !refresh && (!parsed.video || !title.trim())) return setFailure('Enter the video URL and title.');
    setBusy('Reading video details…');
    try {
      let token = '', name = '', creator = '', skipped = 0;
      const collected: Meta[] = [];
      if (manual && !refresh) {
        const seconds = Number(minutes) * 60;
        if (!Number.isFinite(seconds) || seconds < 0 || seconds > 864000) throw new Error('Enter a valid duration.');
        name = title.trim();
        collected.push({ video: parsed.video, title: name, seconds: Math.round(seconds) });
      } else {
        let pages = 0;
        do {
          if (++pages > 100) throw new Error('Playlist too large. Use a playlist with up to 5,000 entries.');
          const page = await call<PageResult>(playlist ? { action: 'playlist', playlist, token } : { action: 'video', video: parsed.video });
          name ||= page.title;
          creator ||= page.creator;
          collected.push(...page.items);
          skipped += page.skipped || 0;
          token = page.next || '';
          setBusy(`Read ${collected.length} lectures…`);
        } while (token);
      }
      const seen = new Set(draft.lessons.map(l => l.video));
      const fresh = collected.filter(l => {
        if (seen.has(l.video)) return false;
        seen.add(l.video);
        return true;
      });
      const lessons = [...draft.lessons, ...fresh.map(newLesson)];
      if (!lessons.length) throw new Error('No playable public lectures found.');
      patch({ name: draft.name || name, creator: draft.creator || creator, playlist: draft.playlist || playlist, lessons });
      const topics = fresh.reduce((n, l) => n + (l.chapters?.length || 0), 0);
      const long = fresh.find(l => !l.chapters?.length && (l.seconds >= 1800 || (!l.seconds && fresh.length === 1)));
      setHint(`${fresh.length} lecture${fresh.length === 1 ? '' : 's'} added${topics ? ` · ${topics} topics detected` : ''}${fresh.length < collected.length ? ' · duplicates skipped' : ''}${skipped ? ` · ${skipped} unavailable` : ''}${long && !topics ? ' · use Topics on a long video to split it into chapters' : ''}`);
      setUrl('');
      setTitle('');
      setMinutes('');
    } catch (e) {
      setFailure((e as Error).message);
    } finally { setBusy(''); }
  }
  function save() {
    if (url.trim()) return setFailure('Add the video to the list, or clear the link before saving.');
    if (!draft.name.trim() || !draft.lessons.length) return setFailure('Add at least one lecture and a course name.');
    if (creating && !newCategory.trim()) return setFailure('Name your new category.');
    if (draft.lessons.some(l => !l.title.trim())) return setFailure('Every lecture needs a title.');
    const category = creating ? id() : draft.category;
    const updated = { ...draft, name: draft.name.trim(), category };
    const removed = new Set(current?.lessons.filter(l => !draft.lessons.some(v => v.id === l.id)).map(l => l.id));
    if (removed.size && !confirm(`Remove ${removed.size} lectures? Linked notes will stay in Notes.`)) return;
    const saved = change(d => {
      if (creating) d.categories.push({ name: newCategory.trim(), id: category, color: draft.color, parent: '' });
      if (current) {
        detach(d, removed);
        const old = d.courses.find(c => c.id === current.id)!;
        const lessons = updated.lessons.map(l => {
          const latest = old.lessons.find(x => x.id === l.id);
          if (!latest) return l;
          const chapters = keepDone(l.chapters, latest.chapters).map(c => ({ ...c, done: c.done || latest.done }));
          return { ...latest, title: l.title, chapters };
        });
        Object.assign(old, updated, { lessons });
      } else d.courses.unshift(updated);
    });
    if (!saved) return;
    show();
    notify(current ? 'Course saved' : 'Course added');
    if (!current) go('courses');
  }
  return <Modal wide title={current ? 'Edit course' : 'Add course'}>
    <form className="stack" onSubmit={e => { e.preventDefault(); save(); }}>
      <div className="import-pane stack">
        <label>YouTube video or playlist<div className="row"><input aria-label="YouTube link" autoFocus type="text" value={url}
          placeholder="Paste a YouTube URL" disabled={!!busy} onChange={e => { setUrl(e.target.value); setFailure(''); }}
          onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); void load(); } }} />
          <button type="button" className="btn primary" disabled={!!busy || !url.trim()} onClick={() => load()}>{busy ? <Spinner /> : <Plus />}Add</button></div></label>
        {parsed.video && parsed.playlist && !manual && <label className="check"><input type="checkbox" checked={whole}
          onChange={e => setWhole(e.target.checked)} /> Import the entire playlist</label>}
        {manual && <div className="pair"><label>Lecture title<input value={title} maxLength={300} onChange={e => setTitle(e.target.value)} /></label>
          <label>Duration · minutes (optional)<input type="number" value={minutes} min="0" max="14400" onChange={e => setMinutes(e.target.value)} /></label></div>}
        <div className="row spread wrap"><small>{config.youtube ? 'Add more links to combine sources.' : 'Playlists need a free YouTube API key. Single videos work without one.'}</small>
          <button type="button" className="text-link" onClick={() => setManual(!manual)}>{manual ? 'Fetch automatically' : 'Enter title manually'}</button></div>
        {busy && <p className="muted" role="status">{busy}</p>}{hint && <small className="success">{hint}</small>}
      </div>
      <div className="pair"><label>Course name<input value={draft.name} maxLength={300} onChange={e => patch({ name: e.target.value })} placeholder="e.g. Algorithms" /></label>
        <label>Creator<input value={draft.creator} maxLength={160} onChange={e => patch({ creator: e.target.value })} placeholder="Optional" /></label></div>
      <div className="row"><label className="grow">{creating ? 'New category' : 'Category'}
        {creating ? <input value={newCategory} maxLength={80} onChange={e => setCategory(e.target.value)} /> :
          <CategorySelect value={draft.category} set={category => patch({ category })} />}</label>
        <button type="button" className="btn self-end" onClick={() => startCategory(!creating)}>{creating ? 'Cancel' : '+ Category'}</button></div>
      <Palette choices={colors} value={draft.color} set={color => patch({ color })} />
      {!!draft.lessons.length && <div><div className="row spread mb-2"><b>Lectures · {draft.lessons.length}</b>
        {draft.playlist && <button type="button" className="text-link" disabled={!!busy} onClick={() => load(true)}><RefreshCw />Sync new lectures</button>}</div>
        <div className="scroll-box tall">{draft.lessons.map((l, i) => <div key={l.id}><div className="row lesson-editor" draggable
          onDragStart={() => setDrag(i)} onDragEnd={() => setDrag(-1)} onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); reorder(drag, i); }}>
          <GripVertical /><input aria-label={`Lecture ${i + 1} title`} maxLength={400} value={l.title}
            onChange={e => patch({ lessons: draft.lessons.map(x => x === l ? { ...l, title: e.target.value } : x) })} />
          <small>{l.seconds ? stamp(l.seconds) : '—'}</small>
          <button type="button" className={`topics-btn ${topicsFor === l.id ? 'active' : ''}`} aria-expanded={topicsFor === l.id}
            onClick={() => setTopicsFor(topicsFor === l.id ? '' : l.id)}><ListTree />{l.chapters.length ? `${l.chapters.length} topics` : 'Topics'}</button>
          <IconButton label="Move up" disabled={!i} icon={ArrowUp} onClick={() => reorder(i, i - 1)} />
          <IconButton label="Move down" disabled={i + 1 === draft.lessons.length} icon={ArrowDown} onClick={() => reorder(i, i + 1)} />
          <IconButton label="Remove lecture" icon={X} onClick={() => patch({ lessons: draft.lessons.filter(x => x !== l) })} />
        </div>{topicsFor === l.id && <div className="chapter-pane"><ChapterFields lesson={l} value={l.chapters}
          onChange={chapters => patch({ lessons: draft.lessons.map(x => x.id === l.id ? { ...x, chapters } : x) })} /></div>}</div>)}</div></div>}
      {failure && <p className="error" role="alert">{failure}</p>}
      <FormFoot save={current ? 'Save course' : 'Create course'} disabled={!!busy} removeLabel="Delete this course"
        removeDetail={current && `“${current.name}” will be deleted, along with its upcoming study blocks. Notes, DSA problems and completed study blocks are kept.`}
        remove={current ? () => {
        change(d => { removeCourse(d, current.id); });
        notify('Course deleted');
        if (route[0] === 'learn') go('courses');
      } : undefined} />
    </form>
  </Modal>;
}

export function CourseOrder() {
  const { data, popup, change, show, notify } = useStudy();
  const category = data.categories.find(k => k.id === popup?.category);
  const [ids, setIds] = useState(() => {
    const nested = category && descendants(data.categories, category.id);
    return data.courses.filter(c => !c.archived && (!nested || nested.has(c.category))).map(c => c.id);
  });
  const [drag, setDrag] = useState(-1);
  const courses = ids.flatMap(key => data.courses.filter(c => c.id === key));
  const reposition = (from: number, to: number) => {
    const next = [...ids];
    move(next, from, to);
    setIds(next);
  };
  return <Modal title={category ? `Course order · ${category.name}` : 'Course order'}>
    <form className="stack" onSubmit={e => {
      e.preventDefault();
      if (!change(d => { arrange(d, ids); })) return;
      notify('Course order saved');
      show();
    }}>
      <p className="muted">Drag the courses or use the arrows to set the order you’ll study them in. Your library{category ? ' numbers them as steps' : ' follows it'}, and Auto-plan lists them in this order.</p>
      <ol className="order-list">{courses.map((c, i) => <li key={c.id} className={`order-row ${drag === i ? 'dragging' : ''}`} style={tone(c.color)} draggable
        onDragStart={() => setDrag(i)} onDragEnd={() => setDrag(-1)} onDragOver={e => e.preventDefault()}
        onDrop={e => { e.preventDefault(); if (drag >= 0) reposition(drag, i); setDrag(-1); }}>
        <GripVertical aria-hidden /><span className="order-step">{i + 1}</span>
        <div className="grow min-w-0"><b className="cut block">{c.name}</b>
          <small className="muted cut block">{pathFor(data.categories, c.category) || 'Uncategorized'} · {progress(c).percent}% done</small></div>
        <IconButton label={`Move ${c.name} up`} icon={ArrowUp} disabled={!i} onClick={() => reposition(i, i - 1)} />
        <IconButton label={`Move ${c.name} down`} icon={ArrowDown} disabled={i === courses.length - 1} onClick={() => reposition(i, i + 1)} />
      </li>)}</ol>
      <FormFoot save="Save order" />
    </form>
  </Modal>;
}
