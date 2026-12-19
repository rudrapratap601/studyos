'use client';

import { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Circle, Scissors, Wand2 } from 'lucide-react';
import {
  chapterAt, chapterEnd, chapterText, duration, includes, keepDone, locate, parseChapters, splitEvenly, stamp,
  type Chapter, type Lesson, type Meta,
} from '@/lib/study';
import { Spinner, useStudy } from './workspace';
import { FormFoot, Modal } from './ui';

export const topicLength = (seconds: number) =>
  seconds < 3600 ? `${Math.floor(seconds / 60)}m ${String(Math.round(seconds % 60)).padStart(2, '0')}s` : duration(seconds);

// Edits the topics of one video: paste the description's timestamps, read them from YouTube, or split evenly.
export function ChapterFields({ lesson, value, onChange }: {
  lesson: Pick<Lesson, 'video' | 'seconds'>; value: Chapter[]; onChange: (chapters: Chapter[]) => void;
}) {
  const { call, config } = useStudy();
  const [text, setText] = useState(() => chapterText(value));
  const [every, setEvery] = useState(30);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const replace = (next: Chapter[]) => {
    const kept = keepDone(next, value);
    onChange(kept);
    setText(chapterText(kept));
  };
  async function detect() {
    setBusy(true);
    setMessage('');
    try {
      const result = await call<{ items: Meta[] }>({ action: 'video', video: lesson.video });
      const found = result.items[0]?.chapters ?? [];
      if (found.length) {
        replace(found);
        setMessage(`Found ${found.length} topics in the video description.`);
      } else {
        setMessage(config.youtube ? 'This video’s description has no timestamp list. Paste one or split the video evenly.' :
          'Automatic detection needs the free YouTube API key (see README). Until then, copy the timestamps from the video description and paste them above.');
      }
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return <div className="stack chapter-fields">
    <label>Topics · one per line, “time title”
      <textarea rows={7} className="mono" spellCheck={false} maxLength={60000} value={text}
        placeholder={'0:00 Introduction\n2:40 What is an API?\n1:02:30 Deployment'} onChange={e => {
          setText(e.target.value);
          onChange(keepDone(parseChapters(e.target.value, lesson.seconds), value));
        }} /></label>
    <div className="row wrap">
      <button type="button" className="btn small" disabled={busy} onClick={detect}>{busy ? <Spinner /> : <Wand2 />}Detect from YouTube</button>
      <span className="row split-every"><button type="button" className="btn small" disabled={!lesson.seconds || !(every >= 5)}
        onClick={() => replace(splitEvenly(lesson.seconds, every))}><Scissors />Split every</button>
        <input aria-label="Minutes per part" type="number" min={5} max={240} value={every || ''} onChange={e => setEvery(+e.target.value)} />min</span>
      {!!value.length && <button type="button" className="btn small ghost" onClick={() => { setText(''); onChange([]); }}>Clear</button>}
    </div>
    <small className="muted">{value.length ? `${value.length} topics${lesson.seconds ? ` across ${duration(lesson.seconds)}` : ''}` :
      'Tip: most long courses list chapter timestamps in their YouTube description.'}{!lesson.seconds && ' · Even splitting unlocks once the video length is known (play it once).'}</small>
    {message && <small className="notice" role="status">{message}</small>}
  </div>;
}

export function ChapterDialog() {
  const { popup, data, change, show, notify } = useStudy();
  const { lesson } = locate(data, popup?.id || '');
  const [chapters, set] = useState<Chapter[]>(() => lesson?.chapters ?? []);
  if (!lesson) return null;
  return <Modal wide title="Split into topics"><form className="stack" onSubmit={e => {
    e.preventDefault();
    const saved = change(s => {
      const target = locate(s, lesson.id).lesson!;
      target.chapters = keepDone(chapters, target.chapters).map(c => ({ ...c, done: c.done || target.done }));
    });
    if (!saved) return;
    show();
    notify(chapters.length ? `${chapters.length} topics saved` : 'Topics removed');
  }}>
    <p className="muted cut">{lesson.title}</p>
    <ChapterFields lesson={lesson} value={chapters} onChange={set} />
    <FormFoot save="Save topics" />
  </form></Modal>;
}

export function TopicList({ lesson, now, current, query, pick, toggle }: {
  lesson: Lesson; now: number; current: boolean; query: string; pick: (seconds: number) => void; toggle: (index: number) => void;
}) {
  const playing = current ? chapterAt(lesson, now) : -1;
  const active = useRef<HTMLLIElement>(null);
  // Keep the playing topic visible inside the scrolling lecture panel without moving the page.
  useEffect(() => {
    const item = active.current;
    const pane = item?.closest<HTMLElement>('.lecture-pane');
    if (!item || !pane || pane.scrollHeight <= pane.clientHeight) return;
    const top = item.getBoundingClientRect().top - pane.getBoundingClientRect().top + pane.scrollTop;
    if (top < pane.scrollTop || top + item.offsetHeight > pane.scrollTop + pane.clientHeight) {
      pane.scrollTo({ top: Math.max(0, top - pane.clientHeight / 3), behavior: 'smooth' });
    }
  }, [playing]);
  return <ol className="topics">{lesson.chapters.map((c, i) => includes(query, c.title) && <li key={`${c.start}-${i}`}
    ref={i === playing ? active : undefined} className={i === playing ? 'playing' : ''}>
    <button className={`topic-check ${c.done ? 'done' : ''}`} aria-label={`Mark ${c.title} ${c.done ? 'not done' : 'done'}`}
      onClick={() => toggle(i)}>{c.done ? <CheckCircle2 /> : <Circle />}</button>
    <button className="topic-main" title={`Jump to ${stamp(c.start)}`} onClick={() => pick(c.start)}>
      <span className="topic-title"><small>{String(i + 1).padStart(2, '0')}</small><span>{c.title}</span></span>
      <span className="topic-meta"><span>{topicLength(chapterEnd(lesson, i) - c.start)}</span>
        {i === playing ? <b className="playing-badge">Playing</b> : <span className="mono">{stamp(c.start)}</span>}</span>
    </button>
  </li>)}</ol>;
}
