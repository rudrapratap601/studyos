import type { Metadata } from 'next';
import {
  ArrowDown, ArrowRight, CalendarDays, ChartNoAxesCombined, Check, CodeXml, Command, Database, Flame, ListTree,
  ListVideo, MonitorPlay, Server, ShieldCheck, Sparkles, Timer, type LucideIcon,
} from 'lucide-react';
import { config } from '@/lib/config';
import { SiteTheme } from './landing-client';

const title = 'StudyOS — Turn YouTube playlists into courses you finish';
const description = 'Import any YouTube playlist, split long videos into topics, plan your days, take notes, practise DSA and quiz yourself with free AI, all in one private study workspace.';
export const metadata: Metadata = {
  title, description,
  robots: { index: true, follow: true },
  openGraph: { title, description, type: 'website', siteName: 'StudyOS' },
  twitter: { card: 'summary_large_image', title, description },
};

// Runs before anything is painted: signed-in visitors and old "#dashboard"-style links go straight to the workspace.
// "/?home" keeps a signed-in visitor on this page.
const enter = `try{var h=location.hash,a=/^#(dashboard|courses|planner|notes|analytics|dsa|resources|quizzes|saved|settings|learn)(\\/|$)/.test(h),
s=Object.keys(localStorage).some(function(k){return/^sb-[a-z0-9]+-auth-token$/.test(k)});
if(a||(s&&!/[?&]home\\b/.test(location.search)))location.replace('/app'+(a?h:''))}catch(e){}`;

const steps = [
  {
    clip: 'import', title: 'Paste a playlist', alt: 'Adding a YouTube playlist: ten lectures and 196 topics are detected and the course appears in the library',
    text: 'Drop in any public YouTube playlist or video link. StudyOS reads every lecture and its length, then finds the chapter timestamps creators leave in descriptions, so a nine-hour video becomes forty short topics.',
    points: ['Up to 5,000 lectures per playlist', 'Topics detected automatically', 'Private or blocked videos are skipped and reported'],
  },
  {
    clip: 'classroom', title: 'Learn in a focused classroom', alt: 'The classroom: writing a timestamped note, bookmarking the lecture and marking it complete',
    text: 'One calm screen for the video, your lecture list and your notes. Every lecture resumes where you stopped, topics tick off as you watch, and each note remembers its timestamp.',
    points: ['0.75× to 2× playback', 'Markdown notes tied to the exact moment', 'Bookmarks and a revision queue'],
  },
  {
    clip: 'planner', title: 'Plan it, then keep the streak', alt: 'Auto-plan: a goal in plain English becomes plan settings and 34 study blocks on the calendar',
    text: 'Give Auto-plan a daily budget, your study days and a deadline, or just describe them in plain English. It spreads the lectures across your calendar, keeps revision days for the end and rebuilds the plan whenever you ask.',
    points: ['Fits around tasks you already have', 'Revision days before the deadline', 'Delete or rebuild a plan in one click'],
  },
];

const features: { icon: LucideIcon; title: string; points: string[] }[] = [
  { icon: ListVideo, title: 'Courses from YouTube', points: [
    'Import a whole playlist or a single video from its link', 'Up to 5,000 lectures per playlist, with their lengths',
    'Topics read from the timestamps in video descriptions', 'Split a long video evenly or with your own timestamps',
    'Combine videos from different channels in one course', 'Nested, colour-coded categories',
    'Put courses in study order as numbered steps', 'Archive, edit or delete at any time',
  ] },
  { icon: MonitorPlay, title: 'Focused classroom', points: [
    'Clean player with 0.75× to 2× speed', 'Resumes each lecture exactly where you stopped',
    'Topics tick off on their own as you watch', 'Plays the next lecture automatically',
    'Timestamped notes in a Markdown editor', 'Bookmarks and a revision queue', 'Course resources beside the video',
  ] },
  { icon: CalendarDays, title: 'Planning that adapts', points: [
    'Auto-plan from a daily budget, study days and a deadline', 'Accounts for playback speed and final revision days',
    'Spread lectures evenly or finish early', 'Month and week calendar; drag a task to move it',
    'Lesson, practice, revision and study tasks', 'Study plans listed per course', 'Overdue work stays in view',
  ] },
  { icon: Timer, title: 'Deep-focus timer', points: [
    'Pomodoro with your own focus and break lengths', 'Presets, auto-start and a long break every few sessions',
    'Chime and desktop notifications', 'Floating mini-timer on every page', 'Keeps running through a refresh',
    'Focus time counted in your stats',
  ] },
  { icon: CodeXml, title: 'Practice', points: [
    'DSA tracker with saved views, filters and the columns you choose', 'Several solutions per problem, and every attempt kept and timed',
    'A 16-stage roadmap, Blind 75, and any sheet you paste in', 'Spaced revision that hides the solution until you ask',
    'Flashcards on the same schedule, with a ready-made deck', 'Patterns and code templates, compiled and run before they ship',
    'Practice sessions, daily goals, and achievements that arrive on their own', 'Mistake and DSA notebooks; quizzes you write or generate with AI',
  ] },
  { icon: ChartNoAxesCombined, title: 'Progress you can see', points: [
    'Dashboard with Continue learning and today’s tasks', 'A timeline of today’s schedule',
    'Learning time split by category', 'Weekly goal and daily budget',
    'Activity calendar with current and longest streak', 'Analytics page for the long view',
  ] },
  { icon: Sparkles, title: 'Free AI help', points: [
    'A five-question quiz from any note or pasted text', 'Plan settings from a goal written in plain English',
    'A DSA mentor: hints without the answer, solution reviews, a plan for the week',
    'Answer positions shuffled so they give nothing away', 'Only the text you choose is sent',
    'No paid fallback: it pauses when the free limit is reached',
  ] },
  { icon: Command, title: 'Fast everywhere', points: [
    'Ctrl+K search across courses, lectures, topics, notes and problems', 'Light and dark themes with accent colours',
    'Works on phones, tablets and desktops', 'Installs like an app', 'Keyboard friendly and respects reduced motion',
  ] },
  { icon: ShieldCheck, title: 'Private and yours', points: [
    'Invite-only sign-in; public sign-up is off', 'Every row protected by row-level security',
    'API keys never leave the server', 'Syncs across your devices', 'Export or import a full backup',
    'No ads and no tracking',
  ] },
];

const limits: { icon: LucideIcon; name: string; limit: string; means: string; detail: string; reset: string }[] = [
  { icon: ListVideo, name: 'YouTube imports', limit: '10,000 units a day',
    means: 'About 650 large playlists, or 10,000 single videos, every day.',
    detail: 'A single video costs 1 unit. A playlist costs about 1 plus 2 for every 50 videos, so a 316-lecture playlist uses 15.',
    reset: 'Resets daily at midnight Pacific Time, about 1:30 PM IST.' },
  { icon: Sparkles, name: 'AI requests', limit: '10,000 neurons a day',
    means: 'About 75–110 quizzes or 590 plan suggestions a day; roughly 2,200–3,300 quizzes a month.',
    detail: 'Measured with StudyOS’s own prompts: a quiz uses 89–134 neurons and a plan suggestion 17.',
    reset: 'Resets daily at 00:00 UTC, 5:30 AM IST.' },
  { icon: Database, name: 'Your library', limit: '12 MB per workspace',
    means: 'Room for roughly 15,000–50,000 lectures, plus your notes.',
    detail: 'A 315-lecture course takes 73 KB. A lecture with its topics takes under 1 KB.',
    reset: 'The free database pauses after a week without use. One click restores it with your data intact.' },
  { icon: Server, name: 'Hosting', limit: '1,000,000 server calls a month',
    means: 'Far more than one learner needs.',
    detail: 'Only imports and AI requests use server calls. Watching, notes and planning do not.',
    reset: 'Counted per calendar month.' },
];

const questions = [
  ['Is StudyOS really free?', 'Yes. Hosting, the database, YouTube imports and AI all run on free tiers, and there is no paid fallback anywhere in the code. If a free limit is reached, that one feature pauses until it resets.'],
  ['Can anyone sign up?', 'No. StudyOS is invite-only: the owner creates accounts, and public sign-up is switched off. Each person sees only their own workspace.'],
  ['Which videos can I add?', 'Any public YouTube video or playlist that allows embedding. Private and non-embeddable videos are skipped, and the import tells you how many.'],
  ['What happens when the AI limit runs out?', 'AI buttons show a short message until the daily reset at 5:30 AM IST. Everything else keeps working, and nothing is ever charged.'],
  ['Does it work on my phone?', 'Yes. Every screen adapts to phones and tablets, and you can install StudyOS to your home screen like an app.'],
  ['Is my data private?', 'Your workspace is stored in a database protected by row-level security, API keys stay on the server, and there are no ads or trackers. You can export everything as a backup file at any time.'],
];

function Clip({ name, alt, eager = false }: { name: string; alt: string; eager?: boolean }) {
  return <figure className="lp-window">
    <div className="lp-window-bar" aria-hidden><i /><i /><i /><span>StudyOS</span></div>
    <picture>
      <source srcSet={`/landing/${name}-still.webp`} media="(prefers-reduced-motion: reduce)" />
      <img src={`/landing/${name}.webp`} alt={alt} width={1120} height={700} decoding="async"
        loading={eager ? 'eager' : 'lazy'} fetchPriority={eager ? 'high' : 'auto'} />
    </picture>
  </figure>;
}

export default function Home() {
  const enterLabel = config().cloud ? 'Sign in' : 'Open StudyOS';
  return <div className="lp" id="top">
    <script dangerouslySetInnerHTML={{ __html: enter }} />
    <header className="lp-nav">
      <a className="logo" href="#top" aria-label="StudyOS home">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="mark" src="/brand/studyos-mark.svg" width={32} height={32} alt="" />
        <span className="wordmark">Study<b>OS</b></span></a>
      <nav aria-label="Sections"><a href="#how">How it works</a><a href="#features">Features</a><a href="#ai">AI</a>
        <a href="#limits">Limits</a><a href="#faq">FAQ</a></nav>
      <span className="grow" /><SiteTheme />
      <a className="btn primary" href="/app">{enterLabel} <ArrowRight /></a>
    </header>

    <main>
      <section className="lp-hero lp-wrap">
        <span className="lp-eyebrow"><i />Free forever · Private · Built for self-learners</span>
        <h1>Turn YouTube playlists into courses you <em>finish</em>.</h1>
        <p className="lp-lead">StudyOS imports any playlist, splits long videos into topics, plans your days around a deadline and
          keeps notes, quizzes, DSA practice and a focus timer in one calm workspace.</p>
        <div className="lp-cta"><a className="btn primary lp-big" href="/app">{enterLabel} <ArrowRight /></a>
          <a className="btn lp-big" href="#how">See how it works <ArrowDown /></a></div>
        <ul className="lp-proof"><li><Check />₹0 a month</li><li><Check />No ads, no tracking</li><li><Check />Phone, tablet and desktop</li></ul>
        <div className="lp-stage">
          <Clip name="dashboard" eager alt="The StudyOS dashboard: continue learning, today’s tasks, learning time by category, schedule, focus timer and activity calendar" />
          <span className="lp-chip lp-chip-a"><Flame />7-day streak</span>
          <span className="lp-chip lp-chip-b"><ListTree />196 topics detected</span>
          <span className="lp-chip lp-chip-c"><Timer />Focus · 25:00</span>
        </div>
      </section>

      <section className="lp-wrap lp-stack" aria-label="What StudyOS runs on">
        <small>Runs entirely on free tiers</small>
        <ul><li>Next.js</li><li>Supabase</li><li>YouTube Data API</li><li>Cloudflare Workers AI</li><li>Vercel</li></ul>
      </section>

      <section className="lp-section lp-wrap" id="how">
        <div className="lp-head" data-reveal><span className="lp-kicker">How it works</span>
          <h2>From a link to a finished course, in three steps.</h2></div>
        {steps.map((step, i) => <div className={`lp-step ${i % 2 ? 'lp-step-flip' : ''}`} key={step.clip} data-reveal>
          <div><span className="lp-number">{i + 1}</span><h3>{step.title}</h3><p>{step.text}</p>
            <ul className="lp-ticks">{step.points.map(point => <li key={point}><Check />{point}</li>)}</ul></div>
          <Clip name={step.clip} alt={step.alt} />
        </div>)}
      </section>

      <section className="lp-section lp-wrap" id="features">
        <div className="lp-head" data-reveal><span className="lp-kicker">Features</span>
          <h2>Everything a self-taught course needs.</h2>
          <p className="lp-sub">Every feature below is in the app today. Nothing is locked behind a plan, because there are no plans.</p></div>
        <div className="lp-grid">{features.map(({ icon: Icon, title: name, points }) => <article className="lp-card" key={name} data-reveal>
          <span className="badge-icon"><Icon /></span><h3>{name}</h3>
          <ul>{points.map(point => <li key={point}>{point}</li>)}</ul>
        </article>)}</div>
      </section>

      <section className="lp-section lp-wrap">
        <div className="lp-step lp-step-flip" data-reveal>
          <div><span className="lp-kicker">Focus</span><h3>Deep work is built in, not bolted on.</h3>
            <p>Start a Pomodoro from any page and it follows you as a small floating timer. Press Ctrl+K to jump to any lecture, topic,
              note or problem without touching the mouse. Switch to dark mode when the evening session starts.</p>
            <ul className="lp-ticks"><li><Check />Custom focus and break lengths</li><li><Check />Search everything with Ctrl+K</li>
              <li><Check />Light and dark themes</li></ul></div>
          <Clip name="focus" alt="Switching to dark mode, starting the focus timer and using Ctrl+K search to open a lecture" />
        </div>
      </section>

      <section className="lp-section lp-wrap" id="ai">
        <div className="lp-step" data-reveal>
          <div><span className="lp-kicker">Free AI</span><h3>Quiz yourself on your own notes.</h3>
            <p>Pick a note or paste a passage and get five questions with four options each and an explanation for every answer.
              Describe your schedule in plain English and Auto-plan fills in the settings for you to review.</p>
            <ul className="lp-ticks"><li><Check />About eight seconds per quiz</li><li><Check />Llama 3.3 70B on Cloudflare’s free tier</li>
              <li><Check />Only the text you choose is sent</li></ul></div>
          <Clip name="quiz" alt="Generating a five-question quiz from a note with AI, then taking it and seeing the score with explanations" />
        </div>
      </section>

      <section className="lp-section lp-wrap" id="limits">
        <div className="lp-head" data-reveal><span className="lp-kicker">Limits</span>
          <h2>Honest numbers for every free tier.</h2>
          <p className="lp-sub">Nothing here costs money. When a free limit is reached, that one feature pauses until it resets.</p></div>
        <div className="lp-limits">{limits.map(({ icon: Icon, name, limit, means, detail, reset }) => <article className="lp-card" key={name} data-reveal>
          <div className="row"><span className="badge-icon"><Icon /></span><div><small className="muted">{name}</small><h3>{limit}</h3></div></div>
          <p className="lp-means">{means}</p><p>{detail}</p><small className="muted">{reset}</small>
        </article>)}</div>
        <p className="lp-note" data-reveal>One playlist import takes up to 5,000 videos. Figures were measured in December 2026 with the app’s own
          requests; each provider sets its free tier and can change it.</p>
      </section>

      <section className="lp-section lp-wrap lp-faq-section" id="faq">
        <div className="lp-head" data-reveal><span className="lp-kicker">FAQ</span><h2>Questions, answered.</h2></div>
        <div className="lp-faq">{questions.map(([question, answer]) => <details key={question} data-reveal>
          <summary>{question}</summary><p>{answer}</p></details>)}</div>
      </section>

      <section className="lp-wrap lp-final" data-reveal>
        <h2>Your next course starts with one link.</h2>
        <p>Paste a playlist, set a deadline and let StudyOS carry the plan.</p>
        <a className="btn lp-big" href="/app">{enterLabel} <ArrowRight /></a>
      </section>
    </main>

    <footer className="lp-footer lp-wrap">
      <a className="logo" href="#top" aria-label="Back to top">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="mark" src="/brand/studyos-mark.svg" width={28} height={28} alt="" />
        <span className="wordmark">Study<b>OS</b></span></a>
      <small className="muted">A private study workspace built with Next.js, Supabase, the YouTube Data API and Cloudflare Workers AI.</small>
      <nav aria-label="Footer"><a href="#features">Features</a><a href="#limits">Limits</a><a href="#faq">FAQ</a><a href="/app">{enterLabel}</a></nav>
    </footer>
  </div>;
}
