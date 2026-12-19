'use client';

import { useEffect, useRef, useState } from 'react';
import { EditorContent, useEditor, useEditorState } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import { Markdown } from '@tiptap/markdown';
import { format } from 'date-fns';
import {
  ArrowLeft, ArrowUpRight, Bold, BookMarked, Bookmark, CalendarPlus, Check, CheckCircle2,
  ChevronLeft, ChevronRight, Circle, CirclePlay, Clock3, CodeXml, ExternalLink, FileText, Heading2,
  Italic, Link2, List, ListOrdered, ListTree, NotebookPen, PanelLeft, PanelRight, Pencil, Play,
  Plus, RotateCcw, Scissors, SkipBack, SkipForward, Timer, Trash, X, ChevronDown,
} from 'lucide-react';
import {
  chapterAt, chapterEnd, complete, completeChapter, id, includes, locate, plain, progress, resume, stamp, track,
  type Course, type Lesson, type Note,
} from '@/lib/study';
import { useStudy } from './workspace';
import { TopicList } from './chapters';
import { DeleteButton, Empty, Filter, FormFoot, Header, IconButton, LessonSelect, Meter, Modal } from './ui';

declare global { interface Window { onYouTubeIframeAPIReady?: () => void } }

let youtube: Promise<typeof YT> | undefined;
function iframeApi() {
  if (window.YT?.Player) return Promise.resolve(window.YT);
  if (!youtube) youtube = new Promise<typeof YT>((resolve, reject) => {
    const tag = document.createElement('script');
    const timeout = window.setTimeout(() => { youtube = undefined; reject(new Error('Player unavailable')); }, 16000);
    window.onYouTubeIframeAPIReady = () => { clearTimeout(timeout); resolve(window.YT); };
    tag.src = 'https://www.youtube.com/iframe_api';
    tag.onerror = () => { clearTimeout(timeout); youtube = undefined; reject(new Error('Cannot reach YouTube')); };
    document.head.appendChild(tag);
  });
  return youtube;
}
function Viewer({ courseId, lesson, player, start, onEnd, play }: {
  courseId: string; lesson: Lesson; player: React.RefObject<YT.Player | null>; start?: number; onEnd: () => void; play: boolean;
}) {
  const { change, focusing, data } = useStudy();
  const section = useRef<HTMLDivElement>(null);
  const focus = useRef(focusing);
  focus.current = focusing;
  const latest = useRef({ onEnd, speed: data.speed, lesson });
  latest.current = { onEnd, speed: data.speed, lesson };
  const [failure, fail] = useState(false);
  useEffect(() => {
    let disposed = false;
    let created: YT.Player | null = null;
    let tick = 0, last = 0, watched = 0, counted = 0, playing = false, began = false, position = -1;
    const container = section.current!;
    const child = document.createElement('div');
    container.replaceChildren(child);
    const save = (ended = false) => {
      if (!began || !player.current?.getCurrentTime) return;
      const seconds = Math.floor(player.current.getCurrentTime() || 0);
      const elapsed = Math.floor(watched), overlap = Math.min(elapsed, Math.floor(counted));
      watched -= elapsed;
      counted -= overlap;
      change(s => {
        const course = s.courses.find(c => c.id === courseId);
        const target = course?.lessons.find(l => l.id === lesson.id);
        if (!target || !course) return;
        if (elapsed > overlap) track(s, elapsed - overlap, 'watch', false, courseId);
        if (overlap) track(s, overlap, 'watch', true, courseId);
        target.position = ended ? 0 : seconds;
        if (ended) complete(s, target, true);
        else if (elapsed) s.tasks.forEach(t => {
          if (t.lesson === target.id && t.end > 0 && seconds >= t.end && t.type === 'Lesson') t.done = true;
        });
        course.current = target.id;
        course.touched = Date.now();
      });
    };
    const updateWatch = () => {
      const now = performance.now();
      if (playing) {
        const seconds = Math.min((now - last) / 1000, 10);
        watched += seconds;
        if (focus.current) counted += seconds;
      }
      last = now;
    };
    // A topic is ticked off when continuous playback crosses its end; seeking past it does not count.
    const checkTopics = () => {
      const p = player.current;
      const current = latest.current.lesson;
      if (!p?.getCurrentTime || !current.chapters.length) return;
      const time = p.getCurrentTime() || 0;
      const rate = p.getPlaybackRate?.() || 1;
      if (position >= 0 && time > position && time - position <= 3 * rate + 1.5) {
        const crossed = current.chapters.flatMap((c, i) => {
          const end = chapterEnd(current, i);
          return !c.done && end > position && end <= time + 0.5 ? [i] : [];
        });
        if (crossed.length) change(s => {
          const target = locate(s, lesson.id).lesson;
          if (target) crossed.forEach(i => completeChapter(s, target, i, true));
        });
      }
      position = time;
    };
    const visibility = () => { if (document.hidden && playing) { updateWatch(); save(); } };
    document.addEventListener('visibilitychange', visibility);
    iframeApi().then(api => {
      if (disposed) return;
      created = new api.Player(child, {
        videoId: lesson.video, width: '100%', height: '100%',
        playerVars: { playsinline: 1, autoplay: play ? 1 : 0, start: start ?? lesson.position, rel: 0, origin: location.origin },
        events: {
          onReady: event => {
            if (disposed) return;
            player.current = event.target;
            event.target.setPlaybackRate(latest.current.speed);
            const seconds = Math.round(event.target.getDuration());
            if (seconds > 0 && seconds !== lesson.seconds) change(s => {
              const v = locate(s, lesson.id).lesson;
              if (v) v.seconds = seconds;
            });
          },
          onError: () => { if (!disposed) fail(true); },
          onStateChange: e => {
            if (disposed) return;
            updateWatch();
            const wasPlaying = playing;
            playing = e.data === api.PlayerState.PLAYING;
            if (playing) began = true;
            else position = -1;
            if (e.data === api.PlayerState.ENDED) {
              save(true);
              began = false;
              latest.current.onEnd();
            }
            else if (wasPlaying && !playing) save();
          },
        },
      });
      tick = window.setInterval(() => {
        updateWatch();
        if (playing) checkTopics();
        if (playing && watched >= 20) save();
      }, 1000);
    }).catch(() => { if (!disposed) fail(true); });
    return () => {
      disposed = true;
      clearInterval(tick);
      document.removeEventListener('visibilitychange', visibility);
      updateWatch();
      if (playing) save();
      player.current = null;
      created?.destroy();
    };
  }, [lesson.id, start, courseId, change, player]);
  return <><div className="video-box" ref={section} />
    {failure && <p className="notice">Playback unavailable. This video may restrict embedding. <a className="text-link" target="_blank" rel="noreferrer"
      href={`https://www.youtube.com/watch?v=${lesson.video}&t=${start ?? lesson.position}s`}>Open on YouTube <ExternalLink /></a></p>}</>;
}

function Editor({ note, jump }: { note: Note; jump?: (time: number) => void }) {
  const { change, go, show, data, notify } = useStudy();
  const [raw, setRaw] = useState(false);
  const amend = (values: Partial<Note>) => change(s => {
    const found = s.notes.find(n => n.id === note.id);
    if (found) Object.assign(found, values, { updated: Date.now() });
  });
  const editor = useEditor({
    immediatelyRender: false,
    extensions: [StarterKit.configure({ link: { openOnClick: false } }), Markdown],
    content: note.text, contentType: 'markdown',
    editorProps: { attributes: { 'aria-label': 'Note text', role: 'textbox', spellcheck: 'true' } },
    onUpdate: ({ editor: view }) => amend({ text: view.getMarkdown() }),
  }, [note.id]);
  const enabled = useEditorState({ editor, selector: ctx => ['bold', 'italic', 'heading', 'bulletList', 'orderedList', 'codeBlock'].map(k => !!ctx.editor?.isActive(k)) });
  useEffect(() => {
    if (editor && !raw && editor.getMarkdown() !== note.text) editor.commands.setContent(note.text, { contentType: 'markdown', emitUpdate: false });
  }, [note.text, editor, raw]);
  const { lesson, course } = locate(data, note.lesson);
  return <div className="note-editor stack">
    <div className="row spread"><button className="text-link cut" disabled={!lesson} onClick={() => {
      if (jump) jump(note.at);
      else if (course) go(`learn/${course.id}/${note.lesson}/${note.at}`);
    }}>{lesson ? <><CirclePlay /><span className="cut">{stamp(note.at)} {jump ? '' : `· ${lesson.title}`}</span></> : 'Standalone note'}</button>
      <div className="row note-actions"><IconButton icon={Pencil} label="Edit note details" onClick={() => show({ kind: 'note', id: note.id })} />
        <DeleteButton label={`Delete ${note.title}`} title={`Delete “${note.title}”?`} onConfirm={() => {
          change(s => { s.notes = s.notes.filter(n => n.id !== note.id); });
          notify('Note deleted');
          if (!jump) go('notes');
        }} /></div></div>
    <input className="note-title" aria-label="Note title" maxLength={190} value={note.title} onChange={e => amend({ title: e.target.value.trimStart() || 'Untitled' })} />
    <div className="editor-tools">
      {editor && !raw && [
        { label: 'Bold', icon: Bold, act: () => editor.chain().focus().toggleBold().run() },
        { label: 'Italic', icon: Italic, act: () => editor.chain().focus().toggleItalic().run() },
        { label: 'Heading', icon: Heading2, act: () => editor.chain().focus().toggleHeading({ level: 2 }).run() },
        { label: 'List', icon: List, act: () => editor.chain().focus().toggleBulletList().run() },
        { label: 'Numbered list', icon: ListOrdered, act: () => editor.chain().focus().toggleOrderedList().run() },
        { label: 'Code block', icon: CodeXml, act: () => editor.chain().focus().toggleCodeBlock().run() },
      ].map((t, i) => <IconButton className={enabled?.[i] ? 'active' : ''} icon={t.icon} label={t.label} key={t.label} onClick={t.act} />)}
      <button className="icon-btn source-toggle" title="Toggle Markdown source" onClick={() => setRaw(!raw)}>{raw ? 'Rich text' : 'MD'}</button>
    </div>
    {raw ? <textarea className="mono" rows={12} aria-label="Markdown" value={note.text} maxLength={250000}
      onChange={e => amend({ text: e.target.value })} /> : <EditorContent editor={editor} />}
    <small className="muted">Auto-save · {format(note.updated, 'MMM d, h:mm a')}</small>
  </div>;
}
export function NoteDialog() {
  const { popup, data, change, go, route, show, notify } = useStudy();
  const initial = data.notes.find(n => n.id === popup?.id);
  const [item, set] = useState<Note>(() => initial ?? { id: id(), title: '', text: '', at: popup?.at ?? 0, lesson: popup?.lesson || '', updated: Date.now() });
  return <Modal title={initial ? 'Note details' : 'New note'}><form className="stack" onSubmit={e => {
    e.preventDefault();
    if (!item.title.trim()) return;
    const saved = change(d => {
      if (initial) Object.assign(d.notes.find(n => n.id === item.id)!, { title: item.title, lesson: item.lesson, at: item.at });
      else d.notes.unshift(item);
    });
    if (!saved) return;
    show();
    if (route[0] === 'notes') go(`notes/${item.id}`);
  }}>
    <label>Title<input autoFocus required maxLength={190} value={item.title} onChange={e => set({ ...item, title: e.target.value })} /></label>
    <LessonSelect value={item.lesson} set={lesson => set({ ...item, lesson })} />
    {item.lesson && <label>Timestamp in seconds · {stamp(item.at)}<input type="number" required min={0} max={864000} value={item.at} onChange={e => set({ ...item, at: +e.target.value })} /></label>}
    <FormFoot removeLabel="Delete this note" remove={initial ? () => {
      change(s => { s.notes = s.notes.filter(n => n.id !== item.id); });
      notify('Note deleted');
    } : undefined} />
  </form></Modal>;
}
export function Notes() {
  const { data, route, go, show } = useStudy();
  const [q, set] = useState('');
  const [course, choose] = useState('');
  const notes = data.notes.filter(n => includes(q, n.title, n.text) && (!course || locate(data, n.lesson).course?.id === course));
  const current = notes.find(n => n.id === route[1]) || notes[0];
  return <div className="page"><Header title="Notes" subtitle="Timestamped ideas and your own Markdown notebook."
    actions={<button className="btn primary" onClick={() => { set(''); choose(''); show({ kind: 'note' }); }}><Plus />New note</button>} />
    <div className="notebook card"><div className="note-list stack"><Filter value={q} set={set} placeholder="Search notes" />
      <select value={course} aria-label="Filter by course" onChange={e => choose(e.target.value)}><option value="">All courses</option>
        {data.courses.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
      <div>{notes.map(n => <button className={`note-item ${n === current ? 'selected' : ''}`} key={n.id} onClick={() => go(`notes/${n.id}`)}>
        <b className="cut block">{n.title}</b><span className="muted cut block">{plain(n.text) || 'Empty note'}</span>
        <small>{format(n.updated, 'MMM d')}{n.lesson ? ` · ${stamp(n.at)}` : ''}</small></button>)}</div>
    </div>
    {current ? <Editor key={current.id} note={current} /> : <Empty title="No matching notes" icon={FileText} text="Write a standalone note or capture one while watching." />}
    </div></div>;
}

export function Classroom() {
  const { data, route, go } = useStudy();
  const course = data.courses.find(c => c.id === route[1]);
  const [fallback] = useState(() => course && resume(course)?.id);
  const lesson = course?.lessons.find(l => l.id === (route[2] || fallback)) || (course && resume(course));
  if (!course || !lesson) return <Empty title="Course unavailable"><button className="btn" onClick={() => go('courses')}>My courses</button></Empty>;
  return <LessonView course={course} lesson={lesson} />;
}
function LessonView({ course: c, lesson: l }: { course: Course; lesson: Lesson }) {
  const { data, change, show, go, route, notify } = useStudy();
  const player = useRef<YT.Player | null>(null);
  const [left, showLeft] = useState(true);
  const [right, showRight] = useState(true);
  const [tab, switchTab] = useState('Lectures');
  const [q, search] = useState('');
  const [active, pick] = useState('');
  const start = /^\d{1,7}$/.test(route[3] || '') ? Number(route[3]) : undefined;
  const [now, setNow] = useState(start ?? l.position);
  const p = progress(c);
  const i = c.lessons.indexOf(l);
  const related = data.notes.filter(n => n.lesson === l.id).sort((a, b) => a.at - b.at);
  const note = related.find(n => n.id === active) || related.find(n => n.at === start) || related[0];
  const links = data.links.filter(link => link.course === c.id);
  const [autoNext, setAutoNext] = useState(false);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const topic = l.chapters.length ? Math.max(0, chapterAt(l, now)) : -1;
  const open = (item?: Lesson, auto = false) => {
    if (!item) return;
    setAutoNext(auto);
    go(`learn/${c.id}/${item.id}`);
  };
  const ended = () => {
    if (data.autoplay && c.lessons[i + 1]) {
      notify('Lecture complete. Starting the next one…');
      open(c.lessons[i + 1], true);
    }
  };
  const seek = (s: number) => {
    if (player.current) {
      player.current.seekTo(s, true);
      player.current.playVideo();
    } else go(`learn/${c.id}/${l.id}/${s}`);
    setNow(s);
  };
  const tick = (item: Lesson, index: number) =>
    change(d => completeChapter(d, locate(d, item.id).lesson!, index, !item.chapters[index].done));
  const toggle = (k: 'saved' | 'revise') => change(d => { locate(d, l.id).lesson![k] = !l[k]; });
  const mark = (item: Lesson) => change(d => complete(d, locate(d, item.id).lesson!, !item.done));
  const newNote = () => {
    const at = Math.floor(player.current?.getCurrentTime() ?? now);
    const n = { id: id(), title: `Note at ${stamp(at)}`, at, text: '', lesson: l.id, updated: Date.now() };
    change(d => { d.notes.unshift(n); });
    pick(n.id);
    showRight(true);
    switchTab('Notes');
    setTimeout(() => (document.querySelector('.note-editor .tiptap') as HTMLElement)?.focus(), 120);
  };
  useEffect(() => {
    setNow(start ?? l.position);
    const tick = window.setInterval(() => {
      if (player.current) setNow(Math.floor(player.current.getCurrentTime() || 0));
    }, 1000);
    return () => window.clearInterval(tick);
  }, [l.id, start]);
  return <div className="classroom">
    <div className="classbar row spread"><div className="row min-w-0"><IconButton label="Back to courses" icon={ArrowLeft} onClick={() => go('courses')} />
      <strong className="cut">{c.name}</strong><IconButton icon={Pencil} label="Edit course" onClick={() => show({ kind: 'course', id: c.id })} /></div>
      <div className="row"><IconButton label="Toggle lectures" className="class-toggle" icon={PanelLeft} onClick={() => showLeft(!left)} />
        <IconButton label="Focus timer" icon={Timer} onClick={() => show({ kind: 'timer' })} />
        <IconButton label="Toggle notes" className="class-toggle" icon={PanelRight} onClick={() => showRight(!right)} /></div></div>
    <div className={`class-grid ${left ? '' : 'no-left'} ${right ? '' : 'no-right'}`} data-tab={tab}>
      <section className="lecture-pane">
        <div className="stack"><div className="row spread"><h3>Lectures</h3><small>{p.done} / {p.total} {p.unit}</small></div><Meter value={p.percent} />
          <Filter value={q} set={search} placeholder="Find a lecture or topic" /></div>
        <div className="lesson-list">{c.lessons.map((item, j) => {
          const titleMatch = includes(q, item.title);
          const topicMatch = !titleMatch && item.chapters.some(ch => includes(q, ch.title));
          if (!titleMatch && !topicMatch) return null;
          const current = item === l;
          const shown = expanded[item.id] ?? (current || topicMatch);
          return <div key={item.id} className={`lesson-item ${current ? 'current' : ''}`}>
            <div className="row">
              <IconButton label={`Mark ${item.title} ${item.done ? 'incomplete' : 'complete'}`} className={item.done ? 'success' : ''} icon={item.done ? CheckCircle2 : Circle} onClick={() => mark(item)} />
              <button onClick={() => open(item)}><span>{j + 1}. {item.title}</span><small>{item.seconds ? stamp(item.seconds) : 'Video'} {item.saved && ' · Saved'}</small></button>
            </div>
            {item.chapters.length > 0 && <>
              <button className="topic-toggle" aria-expanded={shown} onClick={() => setExpanded({ ...expanded, [item.id]: !shown })}>
                <ListTree />{item.chapters.length} topics · {item.chapters.filter(ch => ch.done).length} done<ChevronDown className={shown ? 'flip' : ''} /></button>
              {shown && <TopicList lesson={item} now={now} current={current} query={topicMatch ? q : ''} toggle={k => tick(item, k)}
                pick={s => current ? seek(s) : go(`learn/${c.id}/${item.id}/${s}`)} />}
            </>}
            {current && !item.chapters.length && item.seconds >= 1800 && <button className="topic-toggle hint" onClick={() => show({ kind: 'chapters', id: item.id })}>
              <Scissors />Long video? Split it into topics</button>}
          </div>;
        })}</div>
      </section>
      <section className="video-pane stack"><Viewer key={l.id} courseId={c.id} lesson={l} player={player} start={start} onEnd={ended} play={autoNext} />
        <div><div className="row spread"><small className="muted">Lesson {i + 1} of {c.lessons.length} · {stamp(now)}</small><div className="row">
          <select className="speed" aria-label="Playback speed" title="Playback speed" value={data.speed} onChange={e => {
            const speed = +e.target.value;
            change(d => { d.speed = speed; });
            player.current?.setPlaybackRate(speed);
          }}>{[0.75, 1, 1.25, 1.5, 1.75, 2].map(n => <option key={n} value={n}>{n}×</option>)}</select>
          <IconButton icon={Bookmark} label={l.saved ? 'Remove bookmark' : 'Bookmark'} className={l.saved ? 'active' : ''} onClick={() => toggle('saved')} />
          <IconButton icon={RotateCcw} label={l.revise ? 'Remove from revision' : 'Flag for revision'} className={l.revise ? 'active' : ''} onClick={() => toggle('revise')} />
          <IconButton icon={Scissors} label={l.chapters.length ? 'Edit topics' : 'Split into topics'} onClick={() => show({ kind: 'chapters', id: l.id })} />
          <IconButton icon={CalendarPlus} label="Schedule study" onClick={() => show({ kind: 'task', lesson: l.id, at: now })} />
          <a className="icon-btn" aria-label="Watch on YouTube" title="Watch on YouTube" href={`https://www.youtube.com/watch?v=${l.video}&t=${now}s`} target="_blank" rel="noreferrer"><ExternalLink /></a>
        </div></div><h2>{l.title}</h2><small className="muted">{c.creator}</small>
          {topic >= 0 && <div className="now-topic row"><ListTree /><span className="grow min-w-0 cut">Topic {topic + 1} of {l.chapters.length} · <b>{l.chapters[topic].title}</b></span>
            <IconButton icon={SkipBack} label="Previous topic" disabled={topic === 0} onClick={() => seek(l.chapters[topic - 1].start)} />
            <IconButton icon={SkipForward} label="Next topic" disabled={topic === l.chapters.length - 1} onClick={() => seek(l.chapters[topic + 1].start)} /></div>}</div>
        <div className="row spread wrap"><div className="row"><IconButton className="mini-square" label="Previous lecture" icon={ChevronLeft} disabled={!i} onClick={() => open(c.lessons[i - 1])} />
          <button className="btn" disabled={i === c.lessons.length - 1} onClick={() => open(c.lessons[i + 1])}>Next <ChevronRight /></button></div>
          <button className={`btn ${l.done ? 'complete' : 'primary'}`} onClick={() => mark(l)}><Check />{l.done ? 'Completed' : 'Mark complete'}</button></div>
        <div className="tabs-mobile segmented">{['Lectures', 'Notes', 'Resources'].map(t => <button key={t} className={t === tab ? 'selected' : ''} onClick={() => switchTab(t)}>{t}</button>)}</div>
        <div className="lesson-links stack"><div className="row spread"><h3>Course resources</h3><IconButton label="Link resource" icon={Plus} onClick={() => show({ kind: 'resource', course: c.id })} /></div>
          {links.map(link => <a key={link.id} target="_blank" rel="noreferrer" className="row text-link" href={link.url}><Link2 />{link.title}<ArrowUpRight /></a>)}
          {!links.length && <small className="muted">Add documentation or a repository for this course.</small>}
        </div>
      </section>
      <section className="class-notes"><div className="row spread"><h3>Notes</h3>
        <button className="btn tinted small" onClick={newNote}><Plus />Note at {stamp(now)}</button></div>
        <div className="note-chips">{related.map(n => <button className={note === n ? 'selected' : ''} title={n.title} key={n.id} onClick={() => { pick(n.id); seek(n.at); }}>{stamp(n.at)}</button>)}</div>
        {note ? <Editor key={note.id} note={note} jump={seek} /> : <Empty icon={NotebookPen} title="Remember this moment" text="Add a timestamped note. Select its time to jump back here." />}
      </section>
    </div>
  </div>;
}
export function Saved() {
  const { data, change, go, show } = useStudy();
  const [revision, toggle] = useState(false);
  const rows = data.courses.flatMap(c => c.lessons.filter(l => revision ? l.revise : l.saved).map(l => ({ c, l })));
  return <div className="page"><Header title="Bookmarks" subtitle="Saved lectures and your revision queue." />
    <div className="segmented mb-5"><button className={!revision ? 'selected' : ''} onClick={() => toggle(false)}>Saved</button>
      <button className={revision ? 'selected' : ''} onClick={() => toggle(true)}>Revision</button></div>
    <div className="card pad">{rows.map(({ c, l }) => <div key={l.id} className="row line-row">
      <button className="row grow min-w-0 text-left" onClick={() => go(`learn/${c.id}/${l.id}`)}><CirclePlay /><div className="min-w-0">
        <b className="cut block">{l.title}</b><small className="muted">{c.name} · {stamp(l.seconds)}</small></div></button>
      <IconButton icon={CalendarPlus} label="Schedule revision" onClick={() => show({ kind: 'task', lesson: l.id, id: 'review' })} />
      <IconButton label="Remove" icon={X} onClick={() => change(s => { locate(s, l.id).lesson![revision ? 'revise' : 'saved'] = false; })} />
    </div>)}{!rows.length && <Empty title="Nothing here yet" icon={BookMarked} text="Bookmark a lecture or flag it for revision in the classroom." />}</div>
  </div>;
}
