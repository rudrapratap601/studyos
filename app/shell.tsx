'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import dynamic from 'next/dynamic';
import { motion, MotionConfig } from 'motion/react';
import {
  ArrowUpRight, BookOpen, Bookmark, Braces, CalendarDays, ChartNoAxesCombined, Check, ChevronRight, ChevronsUpDown,
  CircleHelp, CodeXml, Command, Database, Download, FileText, Flame, FolderOpen, GraduationCap,
  LayoutGrid, Laptop, Layers, ListTree, Map as MapIcon, Moon, NotebookPen, PanelLeft, Play, Plus, RotateCcw, Search, Settings, Shapes,
  Sun, Timer, Upload, LogOut, Cloud, Menu, X, type LucideIcon,
} from 'lucide-react';
import { colors, includes, isSignature, schema, stamp, streak, waiting } from '@/lib/study';
import { editSettings, emptyDsa, exportDsa, importLegacy, parseDsa } from '@/lib/dsa';
import { backup, Logo, Spinner, useStudy } from './workspace';
import { Header, IconButton, Modal, Palette } from './ui';
import { Dashboard, Analytics } from './dashboard';
import { Courses, CourseEditor, CourseOrder, Categories } from './courses';
import { Classroom, Notes, NoteDialog, Saved } from './classroom';
import { Planner, PlanEditor, TaskEditor } from './planner';
import { SubjectEditor, SubjectPlanner, Subjects } from './subjects';
import { WeeklyReview } from './review';
import { AutopilotProvider, SessionBar, SessionStart } from './autopilot';
import { Resources, Quizzes, ResourceForm, QuizForm, Attempt } from './practice';
import { ChapterDialog } from './chapters';
import { TimerDialog, TimerFloat, TimerMini, TimerProvider } from './timer';
import { useThemeSwitch } from './theme';
import { WatchFloat } from './dsa/stopwatch';
import { useDsa, useDsaSummary } from './dsa/store';

// The DSA screens are a large part of the app that many sessions never open, so their code loads on first use.
const Dsa = dynamic(() => import('./dsa'), { ssr: false, loading: () =>
  <div className="page"><div className="card dsa-wait" role="status"><Spinner />Opening the DSA tracker…</div></div> });
// SPARK OS is the companion app for goals, habits and planning the day. Its link here opens it in its own tab, as its link to StudyOS does.
const sparkOS = 'https://sparkos-iota.vercel.app/';
// The sidebar, in order: six workspace pages, two for practice, two for the library, and settings at the foot.
const navigation: [string, string, LucideIcon][] = [
  ['dashboard', 'Dashboard', LayoutGrid], ['courses', 'My courses', BookOpen], ['subjects', 'Subjects', GraduationCap],
  ['planner', 'Study planner', CalendarDays], ['notes', 'Notes', FileText],
  ['analytics', 'Analytics', ChartNoAxesCombined], ['dsa', 'DSA tracker', CodeXml],
  ['quizzes', 'Quizzes', CircleHelp], ['resources', 'Resources', FolderOpen],
  ['saved', 'Bookmarks', Bookmark], ['settings', 'Settings', Settings],
];
function CommandMenu() {
  const { data, go, show } = useStudy();
  const { dsa, phase } = useDsa();
  const [q, setQ] = useState('');
  const [index, select] = useState(0);
  const active = useRef<HTMLButtonElement>(null);
  // The pattern, template and list libraries are sizeable text, so they are fetched when the menu first opens rather than shipped with every page.
  const [patterns, setPatterns] = useState<{ key: string; name: string; topics: string[] }[]>([]);
  const [templates, setTemplates] = useState<{ key: string; name: string; group: string }[]>([]);
  const [lists, setLists] = useState<{ key: string; name: string }[]>([]);
  useEffect(() => {
    let live = true;
    if (phase !== 'ready') return;
    void import('@/lib/dsa-patterns').then(({ library }) => live && setPatterns(library(dsa)));
    void import('@/lib/dsa-templates').then(({ templateLibrary }) => live && setTemplates(templateLibrary(dsa)));
    void import('@/lib/dsa-sheets').then(({ allSheets }) => live && setLists(allSheets(dsa)));
    return () => { live = false; };
  }, [dsa, phase]);
  // Until the DSA records are available, the old tracker's problems still lead to the DSA section.
  const problems = phase === 'ready' ? Object.values(dsa.problems).map(p => ({ name: p.title, icon: CodeXml, type: 'Problem',
    key: [...p.topics, ...p.patterns, p.platform, p.sheet].join(' '), run: () => go(`dsa/problems/${p.id}`) })) :
    data.problems.map(p => ({ name: p.title, icon: CodeXml, type: 'Problem', key: p.topics, run: () => go('dsa') }));
  const entries: { icon: LucideIcon; name: string; type: string; run: () => void; key?: string }[] = [
    { name: 'Add course', icon: Plus, type: 'Action', run: () => show({ kind: 'course' }) },
    { name: 'New task', icon: Plus, type: 'Action', run: () => show({ kind: 'task' }) },
    { name: 'Add subject', icon: Plus, type: 'Action', key: 'college syllabus exam semester', run: () => show({ kind: 'subject' }) },
    { name: 'Add DSA problem', icon: Plus, type: 'Action', key: 'new problem leetcode', run: () => go('dsa/problems/new') },
    { name: 'Start DSA revision', icon: RotateCcw, type: 'Action', key: 'review spaced repetition', run: () => go('dsa/revision') },
    { name: 'Start DSA practice', icon: Play, type: 'Action', key: 'practise session timed random weak topics', run: () => go('dsa/practice') },
    { name: 'Study flashcards', icon: Layers, type: 'Action', key: 'cards review spaced repetition deck', run: () => go('dsa/cards/review') },
    { name: 'Open Pomodoro timer', icon: Timer, type: 'Action', key: 'focus timer', run: () => show({ kind: 'timer' }) },
    { name: 'Start a study session', icon: Play, type: 'Action', key: 'autopilot focus studying session begin', run: () => show({ kind: 'session' }) },
    { name: 'Weekly review', icon: ChartNoAxesCombined, type: 'Page', key: 'week reflect priorities carry over planned done', run: () => go('analytics/review') },
    ...navigation.map(([key, name, icon]) => ({ name, icon, type: 'Page', run: () => go(key) })),
    { name: 'SPARK OS', icon: ArrowUpRight, type: 'Opens in a new tab', key: 'spark goals habits plan my day', run: () => { window.open(sparkOS, '_blank', 'noopener,noreferrer'); show(); } },
    ...(['Problems', 'Roadmaps', 'Notebook', 'Patterns', 'Templates', 'Revision', 'Analytics', 'Mistakes'] as const).map(name => ({ name: `DSA ${name.toLowerCase()}`,
      icon: CodeXml, type: 'Page', key: name === 'Roadmaps' ? 'sheets lists' : name === 'Templates' ? 'code snippets' : '', run: () => go(`dsa/${name.toLowerCase()}`) })),
    { name: 'DSA flashcards', icon: Layers, type: 'Page', key: 'cards decks', run: () => go('dsa/cards') },
    { name: 'DSA achievements', icon: CodeXml, type: 'Page', key: 'awards badges milestones', run: () => go('dsa/awards') },
    ...data.courses.map(c => ({ name: c.name, icon: BookOpen, type: 'Course', run: () => go(`learn/${c.id}`) })),
    ...Object.values(dsa.subjects).map(s => ({ name: s.name, icon: GraduationCap, type: 'Subject', key: `${s.code} ${s.term} ${s.units.map(u => u.title).join(' ')}`,
      run: () => go(`subjects/${s.id}`) })),
    ...data.courses.flatMap(c => c.lessons.map(l => ({ name: l.title, icon: Play, type: 'Lecture', run: () => go(`learn/${c.id}/${l.id}`) }))),
    ...data.courses.flatMap(c => c.lessons.flatMap(l => l.chapters.map(ch => ({ name: ch.title, icon: ListTree, type: `Topic · ${stamp(ch.start)}`,
      key: l.title, run: () => go(`learn/${c.id}/${l.id}/${ch.start}`) })))),
    ...data.notes.map(n => ({ name: n.title, icon: FileText, type: 'Note', key: n.text, run: () => go(`notes/${n.id}`) })),
    ...problems,
    ...Object.values(dsa.notes).filter(n => !n.trashed).map(n => ({ name: n.title, icon: NotebookPen, type: 'DSA note',
      key: `${n.tags.join(' ')} ${n.text.slice(0, 4000)}`, run: () => go(`dsa/notebook/${n.id}`) })),
    ...Object.values(dsa.mistakes).map(m => ({ name: m.title, icon: CodeXml, type: 'Mistake', key: `${m.kind} ${m.topics.join(' ')}`, run: () => go('dsa/mistakes') })),
    ...patterns.map(pattern => ({ name: pattern.name, icon: Shapes, type: 'Pattern', key: pattern.topics.join(' '), run: () => go(`dsa/patterns/${pattern.key}`) })),
    ...templates.map(template => ({ name: template.name, icon: Braces, type: 'Template', key: `code ${template.group}`, run: () => go(`dsa/templates/${template.key}`) })),
    ...lists.map(list => ({ name: list.name, icon: MapIcon, type: 'List', key: 'roadmap sheet', run: () => go(`dsa/roadmaps/${list.key}`) })),
    ...data.links.map(l => ({ name: l.title, icon: FolderOpen, type: 'Resource', key: l.tags, run: () => { window.open(l.url, '_blank', 'noopener,noreferrer'); show(); } })),
    ...data.tasks.map(t => ({ name: t.title, icon: CalendarDays, type: 'Task', run: () => show({ kind: 'task', id: t.id }) })),
    ...data.quizzes.map(a => ({ name: a.title, icon: CircleHelp, type: 'Quiz', run: () => show({ kind: 'attempt', id: a.id }) })),
    ...data.categories.map(c => ({ name: c.name, icon: FolderOpen, type: 'Category', run: () => go(`courses/${c.id}`) })),
  ];
  const results = entries.filter(e => includes(q, e.name, e.type, e.key)).slice(0, 60);
  useEffect(() => {
    active.current?.scrollIntoView({ block: 'nearest' });
  }, [index, q]);
  return <Modal title="Quick access" className="commands"><div className="row"><Search />
    <input autoFocus placeholder="Search courses, notes, problems, or actions…" aria-label="Quick access" value={q}
      onChange={e => { setQ(e.target.value); select(0); }} onKeyDown={e => {
        if (e.key === 'Enter') { e.preventDefault(); results[index]?.run(); }
        if (['ArrowDown', 'ArrowUp'].includes(e.key)) {
          e.preventDefault();
          const length = results.length || 1;
          select((index + (e.key === 'ArrowDown' ? 1 : -1) + length) % length);
        }
      }} /></div>
    <div className="command-list">{results.map(({ name, icon: Icon, type, run }, i) => <button key={i} ref={i === index ? active : null}
      className={`row ${index === i ? 'active' : ''}`} onClick={run}><Icon /><span className="cut grow">{name}</span><small>{type}</small></button>)}
      {!results.length && <p className="muted p-5">No results for “{q}”.</p>}
    </div></Modal>;
}
function SettingsPage() {
  const { data, config, change, leave, status, notify, email } = useStudy();
  const records = useDsa();
  const switchTheme = useThemeSwitch();
  const [name, setName] = useState(data.name);
  const [daily, setDaily] = useState(data.daily);
  const [weekly, setWeekly] = useState(data.weekly);
  const [reviewDay, setReviewDay] = useState(data.reviewDay);
  return <div className="page"><Header title="Settings" subtitle="Personalize your workspace and manage your data." />
    <div className="pair settings"><div className="stack">
      <form className="card pad stack" onSubmit={e => {
        e.preventDefault();
        if (!name.trim()) return;
        if (change(d => { d.name = name.trim(); d.daily = daily; d.weekly = weekly; d.reviewDay = reviewDay; })) notify('Profile updated');
      }}><h2>Profile & goals</h2><label>Display name<input required maxLength={60} value={name} onChange={e => setName(e.target.value)} /></label>
        <div className="pair"><label>Daily goal · minutes<input required type="number" min={1} max={1440} value={daily || ''} onChange={e => setDaily(+e.target.value)} /></label>
          <label>Weekly goal · hours<input required type="number" min={1} max={168} value={weekly || ''} onChange={e => setWeekly(+e.target.value)} /></label></div>
        <label>Weekly review day<select value={reviewDay} onChange={e => setReviewDay(+e.target.value)}>
          {[1, 2, 3, 4, 5, 6, 0].map(n => <option key={n} value={n}>{['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][n]}</option>)}</select></label>
        <div><button className="btn primary">Save profile</button></div>
      </form>
      <section className="card pad stack"><h2>Appearance</h2><div className="row wrap">
        {(['light', 'dark', 'system'] as const).map((v, i) => {
          const Icon = [Sun, Moon, Laptop][i];
          return <button key={v} className={`btn capitalize ${v === data.theme ? 'tinted' : ''}`} aria-pressed={v === data.theme}
            onClick={e => switchTheme(v, e)}><Icon />{v}</button>;
        })}</div><div><h3>Accent color</h3><small className="muted">Signature terracotta is tuned separately for light and dark.</small></div>
        <Palette choices={colors} value={isSignature(data.accent) ? colors[0] : data.accent} set={v => change(d => { d.accent = v; })} />
        <h3>Playback</h3><label className="check"><input type="checkbox" checked={data.autoplay} onChange={e => change(d => { d.autoplay = e.target.checked; })} />
          Play the next lecture automatically when one ends</label>
        <label>Default playback speed<select value={data.speed} onChange={e => change(d => { d.speed = +e.target.value; })}>
          {[0.75, 1, 1.25, 1.5, 1.75, 2].map(n => <option key={n} value={n}>{n}×</option>)}</select></label>
      </section>
    </div><div className="stack">
      <section className="card pad stack"><h2 className="row">{config.cloud ? <Cloud /> : <Database />} {config.cloud ? 'Private cloud' : data.sample ? 'Demo workspace' : 'My workspace'}</h2>
        <p className="muted">{config.cloud ? `${email} · ${status}` : 'This workspace is stored only in this browser. Demo and personal data stay separate. Export before clearing browser data or moving to cloud.'}</p>
        <div className="row wrap"><button className="btn" onClick={() => backup(records.phase === 'ready' ? { ...data, dsa: exportDsa(records.dsa) } : data)}><Download />Export backup</button>
          <label className="btn"><Upload /> Import JSON<input type="file" accept="application/json,.json" hidden onChange={async e => {
            const file = e.currentTarget.files?.[0];
            e.currentTarget.value = '';
            if (!file) return;
            try {
              if (file.size > 60000000) throw new Error();
              const raw = JSON.parse(await file.text());
              const imported = schema.parse(raw);
              if (JSON.stringify(imported).length > 9500000) throw new Error();
              // DSA records travel in the same file. A backup from before they existed carries the old problem list instead.
              const dsa = raw.dsa ? parseDsa(raw.dsa) : emptyDsa();
              if (!raw.dsa) importLegacy(dsa, imported.problems, Date.now());
              editSettings(dsa).legacy ||= Date.now();
              if (confirm('Replace this workspace, including your DSA records, with the imported backup? Export the current one first if you want to keep it.')) {
                if (records.phase === 'ready' && !records.replace(dsa)) return;
                change(() => ({ ...imported, sample: data.sample }));
                setName(imported.name);
                setDaily(imported.daily);
                setWeekly(imported.weekly);
                setReviewDay(imported.reviewDay);
                notify('Backup restored');
              }
            } catch { notify('Invalid StudyOS backup, or the file is too large'); }
          }} /></label></div>
        <div><button className="btn" onClick={leave}>{config.cloud ? <><LogOut />Sign out</> : data.sample ? 'Open my workspace' : 'View demo workspace'}</button></div>
      </section>
      <section className="card pad stack"><h2>Connections</h2>
        {[[config.cloud, 'Supabase sync'], [config.youtube, 'YouTube playlist import'], [config.ai, 'Cloudflare Workers AI']].map(([on, text]) =>
          <div key={String(text)} className="row spread"><span>{text}</span><span className={`pill ${on ? 'positive' : ''}`}>{on ? 'Configured' : 'Off'}</span></div>)}
        <small className="muted">Single videos, manual quizzes and automatic scheduling work without API keys. See the project setup guide to connect services.</small>
        <a className="text-link" href="/?home">About StudyOS: every feature and the free limits</a>
      </section>
    </div></div></div>;
}

function Dialogs() {
  const { popup } = useStudy();
  if (!popup) return null;
  const dialogs = { course: CourseEditor, category: Categories, plan: PlanEditor, task: TaskEditor,
    search: CommandMenu, resource: ResourceForm, quiz: QuizForm, attempt: Attempt, note: NoteDialog,
    chapters: ChapterDialog, order: CourseOrder, subject: SubjectEditor, examplan: SubjectPlanner, session: SessionStart, timer: null };
  const Component = dialogs[popup.kind];
  return Component ? <Component key={`${popup.kind}-${popup.id}`} /> : null;
}
export default function Shell() {
  const { data, change, go, route, today, status, show, config, leave, popup } = useStudy();
  const records = useDsa();
  const dsa = useDsaSummary();
  // One line for both stores: the workspace document and the DSA records.
  const saved = status === 'Synced' && records.phase === 'ready' && records.sync !== 'Synced' ? records.sync : status;
  const [slim, setSlim] = useState(false);
  const [mobile, setMobile] = useState(false);
  const page = route[0];
  const learning = page === 'learn';
  const active = learning ? 'courses' : page;
  const expanded = (!slim && !learning) || mobile;
  const title = navigation.find(([k]) => k === active)?.[1] || 'Dashboard';
  // Floating top bar: tightens once the page scrolls, slides away while scrolling down and returns on any scroll up.
  // The state lives in data attributes on the element, so scrolling never re-renders the shell.
  const mainShell = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const shell = mainShell.current;
    if (!shell) return;
    let lastY = window.scrollY;
    let turnY = lastY; // where the current scroll direction began
    let goingDown = false;
    let frame = 0;
    const update = () => {
      frame = 0;
      const y = Math.max(0, window.scrollY);
      if (y > document.documentElement.scrollHeight - window.innerHeight + 1) return; // overscroll bounce at the bottom
      if (y !== lastY && (y > lastY) !== goingDown) {
        goingDown = y > lastY;
        turnY = lastY;
      }
      lastY = y;
      shell.toggleAttribute('data-scrolled', y > 8);
      if (y < 90 || (!goingDown && turnY - y > 6)) shell.removeAttribute('data-bar-hidden');
      else if (goingDown && y - turnY > 18) shell.setAttribute('data-bar-hidden', '');
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      cancelAnimationFrame(frame);
    };
  }, []);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobile(false);
      if (e.key.toLowerCase() === 'k' && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        if (!document.querySelector('[role="dialog"]')) show({ kind: 'search' });
      }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [show]);
  useEffect(() => { setMobile(false); }, [page]);
  const switchTheme = useThemeSwitch();
  const dark = data.theme === 'dark' || (data.theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
  const nav = ([key, name, Icon]: typeof navigation[number]) => <a key={key} className={`nav-link ${key === active ? 'active' : ''}`}
    href={`#${key}`} onClick={() => setMobile(false)} title={name} aria-label={name} aria-current={key === active ? 'page' : undefined}>
    <Icon />{expanded && name}{key === 'planner' && expanded && data.tasks.some(t => waiting(t) && t.date === today) &&
      <small className="count">{data.tasks.filter(t => waiting(t) && t.date === today).length}</small>}
  </a>;
  const screens: Record<string, ReactNode> = {
    dashboard: <Dashboard />, courses: <Courses key={route[1]} />, planner: <Planner key={route[1]} />, notes: <Notes />,
    analytics: route[1] === 'review' ? <WeeklyReview /> : <Analytics />, dsa: <Dsa />, resources: <Resources />, quizzes: <Quizzes />, saved: <Saved />,
    settings: <SettingsPage />, learn: <Classroom key={route[1]} />, subjects: <Subjects />,
  };
  return <MotionConfig reducedMotion="user"><TimerProvider title={learning ? 'Classroom' : title}><AutopilotProvider>
    <div className={`app-shell ${expanded ? '' : 'slim'} ${mobile ? 'mobile-open' : ''}`}>
    {mobile && <button className="scrim" onClick={() => setMobile(false)} aria-label="Close navigation" />}
    <aside className="sidebar"><div className="brand-line"><a href="#dashboard" aria-label="StudyOS home"><Logo /></a>
      <IconButton icon={X} label="Close menu" className="mobile-only" onClick={() => setMobile(false)} /></div>
      <nav><div className="nav-label">Workspace</div>{navigation.slice(0, 6).map(nav)}
        <div className="nav-label">Practice</div>{navigation.slice(6, 8).map(nav)}
        <div className="nav-label">Library</div>{navigation.slice(8, 10).map(nav)}
        <a className="nav-link app-link" href={sparkOS} target="_blank" rel="noreferrer" title="Open SPARK OS in a new tab" aria-label="Open SPARK OS in a new tab"
          onClick={() => setMobile(false)}><img src="/brand/sparkos-mark.png" alt="" width={18} height={18} />{expanded && <>SPARK OS<ArrowUpRight /></>}</a></nav>
      <div className="side-end"><TimerMini expanded={expanded} />{nav(navigation[10])}</div>
      <button className="user" title={data.sample ? 'Open my workspace' : 'Account settings'} onClick={() => data.sample ? leave() : go('settings')}>
        <span className="avatar">{data.name.charAt(0).toUpperCase()}</span>
        {expanded && <><span className="grow min-w-0"><b className="cut block">{data.name}</b><small>{data.sample ? 'Demo workspace' : config.cloud ? saved : 'Local workspace'}</small></span><ChevronsUpDown /></>}
      </button>
    </aside>
    <div className="main-shell" ref={mainShell}><div className="topbar">
      <IconButton icon={Menu} label="Navigation" className="mobile-only" onClick={() => setMobile(true)} />
      <IconButton icon={PanelLeft} label={learning ? 'My courses' : 'Toggle sidebar'} className="desktop-only" onClick={() => learning ? go('courses') : setSlim(v => !v)} />
      <span className="divider desktop-only" /><div className="crumbs"><span>Workspace</span><ChevronRight />
        <b key={learning ? 'Classroom' : title}>{learning ? 'Classroom' : title}</b></div>
      <div className="grow" />
      <button className="global-search" aria-label="Search StudyOS" onClick={() => show({ kind: 'search' })}><Search /><span>Search StudyOS</span><kbd>Ctrl K</kbd></button>
      <span className="divider" /><button className="streak" title="Study streak" onClick={() => go('analytics')}><Flame />{streak(data, today, dsa.days)}<span> day streak</span></button>
      <IconButton key={dark ? 'dark' : 'light'} className="theme-toggle" label={dark ? 'Switch to light mode' : 'Switch to dark mode'}
        icon={dark ? Sun : Moon} onClick={e => switchTheme(dark ? 'light' : 'dark', e)} />
    </div>
    <motion.main key={page} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .19 }}>
      {screens[page] || screens.dashboard}
    </motion.main></div>
    <Dialogs />
    {popup?.kind === 'timer' && <TimerDialog />}
    <SessionBar idle={<TimerFloat />} />
    <WatchFloat />
  </div></AutopilotProvider></TimerProvider></MotionConfig>;
}
