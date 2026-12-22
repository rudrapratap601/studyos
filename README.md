<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="public/brand/studyos-logo-dark.svg">
    <img src="public/brand/studyos-logo.svg" alt="StudyOS" height="56">
  </picture>
</p>

# StudyOS

A private learning workspace for AI/ML, DSA and software development. It turns YouTube playlists and individual videos into trackable courses, with a distraction-reduced classroom, timestamped Markdown notes, a study planner, a DSA problem tracker, a resource library, quizzes and analytics.

Everything runs on free tiers: **Vercel Hobby** (hosting), **Supabase Free** (login + database), **YouTube Data API** (playlist import) and, optionally, **Cloudflare Workers AI Free** (quiz generation and plan suggestions). No paid fallback exists anywhere in the code.

## Features

| Area | What you get |
| --- | --- |
| Courses | Import playlists or single videos, combine videos from different channels, rename and drag-reorder lectures, archive, sync new playlist videos |
| Categories | Unlimited nested categories (e.g. AI & ML → Machine learning → Deep learning) with colours |
| Subjects | College subjects beside the video courses: paste a syllabus as it is printed and it is cut into units and topics, tick topics as you cover them, rate your confidence per unit, and see the days left to each exam on the subject and the dashboard. “Plan for the exam” spreads what is left over the days you have, keeps the last ones for revision, and puts the blocks in the planner; any task can be linked to a subject and a unit |
| Classroom | Lecture list · video · notes layout, collapsible panels, resume position, auto-complete on finish, optional autoplay of the next lecture, saved playback speed, bookmarks and revision flags, mobile tabs |
| Topics | Split long videos into chapters (“topics”): detected from the video’s YouTube description timestamps, pasted, or split evenly. Click a topic to jump, see which one is playing, and topics tick off automatically as you watch through them |
| Notes | Rich-text/Markdown notes with code blocks, linked to an exact video second (click to jump back); notebook view with search |
| Planner | Manual tasks with calendar (month/week, drag to move, topic ranges for split videos), plus an automatic planner that schedules topics or splits long lectures across days, packs around your existing tasks, spreads work evenly to a deadline and reserves revision days. A task you could not finish can be marked **not completed**: it stays on its day as a record, stops showing as overdue, and its lecture is planned again the next time you auto-plan |
| DSA | Overview with daily and weekly goals and suggestions worked out from your own records; problem tracker with saved views, filters, chosen columns and bulk actions; several solutions per problem with highlighted code; every attempt kept, timed by a stopwatch that survives a refresh; spaced revision (1, 3, 7, 14, 30, 60 days) with a review mode that hides the solution; mastery criteria; a pattern library of 25 patterns (when to use each, steps, pitfalls and a C++ template that is compiled and run by the tests), which you can edit and extend; 28 code templates (Fenwick and segment trees, trie, LCA, KMP, sieve and more), compiled and run the same way, plus your own in any language; a 16-stage roadmap of 117 problems, Blind 75, and any sheet you paste in, all reading their progress from the tracker; flashcards on the same revision ladder, with a 40-card starter deck and cards made from your patterns, mistakes and problems; practice sessions by mode (random, weak topics, unfinished, without help, one topic or pattern), optionally against the clock and with tags hidden; analytics with mastery by topic and pattern; 16 achievements with 77 levels, worked out from the records; a mistake notebook; a DSA notebook with folders, templates, tags, links and a trash |
| Quizzes | Manual or AI-generated multiple-choice quizzes with scores and explanations |
| Library | Resource manager for docs, repositories, papers and links with tags, favourites, course links |
| Insight | Bento dashboard: today's task table with live status, Gantt-style schedule, learning time split by category, focus dial, GitHub/LeetCode-style activity calendar (year or 30 weeks, streaks, tooltips), plus study/focus/video analytics |
| Weekly review | Beside the analytics overview: the week's tasks done, left waiting and not completed, study time against your goal day by day, and up to three plain observations (a pattern in what was not done, an exam coming up, reviews piling up). What was left can be planned again for the coming week in one click, and your notes and three priorities are saved per week; the dashboard reminds you on the review day (Sunday unless you change it) and shows the priorities through the week |
| Pomodoro | Custom focus, short and long break lengths, presets, long break after N sessions, ±5 min, skip, auto-start, chime, optional desktop notification, floating mini timer, survives refresh; focus time counts toward goals |
| Study session | “Start studying” on the dashboard asks how long you have (25, 50 or 90 minutes, or a length of your own) and lays the time out: the DSA reviews and flashcards that are due, then the task planned for now (or a course or subject under way, or free study), a practice problem from your weakest topic when there is room, and a break in a long session. A bar then walks you through the steps on the Pomodoro clock and opens the right screen for each. A step whose time is up waits for you instead of moving on by itself; you can add five minutes, move on early, pause, or end the session, and fold the bar down to a small clock in the corner (it starts that way in a short window and on a phone). The wrap-up tells each step in a line, asks how the planned task went, and keeps the session with a note of your own, listed in the weekly review |
| Design | Warm Paper (light) and Matte Carbon (dark) themes with an animated circular theme switch, serif display type, signature terracotta accent (or your own), no theme flash on load |
| Everywhere | Ctrl/⌘ + K quick access (lectures, topics, notes, problems…), JSON backup/restore |
| SPARK OS | A link in the sidebar and in quick access opens [SPARK OS](https://sparkos-iota.vercel.app/), the companion app for goals, habits and planning the day, in a new tab. The address is one constant at the top of `app/shell.tsx` |

Intentionally left out from SyncStudy: payments and plans, public explore catalogue, exam syllabus trackers, course sharing.

## Run locally (no accounts needed)

Requires Node.js 22.13 or newer.

```bash
npm install
npm run dev
```

Open http://127.0.0.1:3000 for the home page, or http://127.0.0.1:3000/app to go straight to the workspace. Without any keys StudyOS runs in **local mode**: data is stored in this browser (IndexedDB). It opens a demo workspace first; use **Demo · Start fresh** on the dashboard (or Settings) to switch to your own empty workspace. Both are kept separately.

Local mode already supports single YouTube videos (title fetched from YouTube, duration detected on first play), manual lectures, planning, notes, DSA tracking, resources, manual quizzes, analytics and backups.

## Free integrations

Copy `.env.example` to `.env.local` and fill in only what you want to enable. Restart `npm run dev` after editing it. Never commit `.env.local`.

### 1. YouTube Data API — playlist import

1. Google Cloud Console → create a project → APIs & Services → Library → enable **YouTube Data API v3**.
2. Credentials → Create credentials → **API key**. Edit the key → API restrictions → restrict it to **YouTube Data API v3**. Leave application restrictions empty (the key is only used by the server).
3. Set `YOUTUBE_API_KEY`.

The default quota is 10,000 units/day without billing. Importing 50 lectures costs about 2 units. With the key, StudyOS also reads each video's description and turns its timestamp list (e.g. `00:02:40 - What is an API?`) into topics automatically, for playlists and single videos. For videos imported earlier, use **Split into topics → Detect from YouTube**.

Without a key, open a long video in the classroom, choose **Split into topics** (scissors icon), and paste the timestamps from the video's YouTube description, or split it evenly every N minutes.

### 2. Supabase — private login and cloud sync (required for the deployed site)

1. Create a free project at supabase.com.
2. SQL Editor → run the whole of [`supabase.sql`](supabase.sql).
3. Authentication → Sign In / Providers → turn **off** “Allow new users to sign up”.
4. Authentication → Users → Add user → Create new user (your email + a strong password, auto-confirm).
5. Run the two commented membership lines at the bottom of `supabase.sql` with your email. Only members can open a workspace, even if someone else manages to create an account.
6. Copy the **Project URL** and the **publishable key** (`sb_publishable_…`) into `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. Never use the secret/service-role key; the app refuses it.

To give someone access later, repeat steps 4–5 with their email. Each member gets a completely separate workspace protected by row-level security.

**Upgrading an existing project.** The DSA system stores each problem, attempt and note as its own row in a table called `study_records`. If your project was set up before it existed, run `supabase.sql` again (it is safe to run more than once), or open the DSA page: it shows the same SQL with a copy button. Problems from the old tracker move over on their own the first time the table is there, with their solutions, review dates and lecture links; no attempt history is invented for them.

Free-tier notes: 500 MB database (StudyOS stores one compact JSON document per member, plus one small row per DSA record); the project pauses after a week without activity (resume it from the dashboard; data is kept); there are no automatic backups, so use **Settings → Export backup** now and then. The backup file includes the DSA records.

To move local data to the cloud: Settings → Export backup in local mode, then sign in to the cloud version → Settings → Import JSON.

### 3. Cloudflare Workers AI — optional AI quizzes and plan suggestions

1. Create a free Cloudflare account and stay on the **Workers Free** plan. On that plan, requests simply fail once the daily free allocation (10,000 neurons) is used. Do not add the Workers Paid plan if you want a hard ₹0 limit.
2. Dashboard → AI → Workers AI → Use REST API → create a Workers AI API token, and copy your Account ID.
3. Set `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_AI_TOKEN`.

The model is `@cf/meta/llama-3.3-70b-instruct-fp8-fast`; one quiz uses very roughly 400 neurons, so about 20 generations a day fit in the free allocation. Only the note text or prompt you choose is sent. AI output is a suggestion; check answers before saving. If the free quota is exhausted, AI buttons show a message and everything else keeps working.

## Deploy free on Vercel

1. Push this folder to a **private** GitHub repository.
2. Vercel → Add New → Project → import the repository (framework: Next.js, no extra settings).
3. Add the same environment variables as in `.env.local` (Supabase is required for the deployed site; YouTube and Cloudflare are optional).
4. Deploy and open `https://<your-project>.vercel.app`. Redeploy after changing environment variables.

For safety, a deployed site without Supabase configured disables the server import/AI endpoint, so nobody can use your API keys through it.

## Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Development server on http://127.0.0.1:3000 |
| `npm run build` / `npm start` | Production build and local production server |
| `npm run check:env` | Tests the keys in `.env.local` (YouTube, Supabase, Cloudflare) without printing them |
| `npm run typecheck` | TypeScript check |
| `npm test` | Planner, link parsing, streak, data-schema and DSA rule tests (revision ladder, mastery, migration, planner blocks, goals, analytics, suggestions, practice queues, roadmap matching and list parsing, flashcard scheduling, achievements). The C++ in the pattern library and the code templates is compiled and run when `g++` is installed, and skipped otherwise |
| `npm run test:browser` | End-to-end smoke test against a running local-mode server (`BASE_URL`, uses installed Edge or Chrome) |
| `npm run test:cloud` | End-to-end test of the signed-in path with Supabase replaced by a stand-in inside the test (needs a build made with the stand-in's address; see the comment at the top of `tests/cloud.mjs`) |
| `npm run test:live` | Pre-deploy check with your real keys: playlist and video import, AI quiz and plan, through the API and the UI (needs a local-mode production server; see the comment at the top of `tests/live.mjs`) |

## Project structure

```
app/
  page.tsx            entry; reads server config
  workspace.tsx       data loading, validation, versioned saving, sync, login
  shell.tsx           navigation, Ctrl+K, settings, focus timer, dialogs
  dashboard.tsx       dashboard and analytics
  courses.tsx         library, course editor, YouTube import, categories
  classroom.tsx       player, timestamped notes, notes page, bookmarks
  planner.tsx         calendar, tasks and automatic planner
  chapters.tsx        topic editor and topic list for split videos
  timer.tsx           Pomodoro timer, floating widget and settings
  autopilot.tsx       study session: the plan for the time you have, the bar that walks through it, the wrap-up
  subjects.tsx        college subjects: syllabus, units and topics, exam plan
  review.tsx          weekly review, and its strip on the dashboard
  practice.tsx        resources, quizzes
  editor.tsx          rich text editor shared by lecture notes and the DSA notebook
  dsa/                the DSA section, loaded on first use
    store.tsx         loads and saves DSA records, one row each; old-tracker migration; planner blocks
    stopwatch.tsx     practice stopwatch and its floating widget
    index.tsx         section tabs, DSA settings, one-time database update screen
    overview.tsx      goals, suggestions, topic mastery, recent activity
    problems.tsx      problem list: views, filters, columns, bulk actions
    problem.tsx       one problem: solutions, attempts, revision, mastery
    forms.tsx         problem, solution, attempt and mistake dialogs
    revision.tsx      review queue and review session
    patterns.tsx      pattern library, one pattern, pattern editor
    templates.tsx     code templates, one template, template editor
    roadmaps.tsx      roadmaps and sheets, one list, the editor for a list of your own
    cards.tsx         flashcards: decks, the study session, card editor
    awards.tsx        achievements page, and the watcher that records a newly reached level
    practice.tsx      practice session: setup, timed solving, hints, summary
    analytics.tsx     DSA analytics, charts and mastery tables
    notebook.tsx      DSA notebook
    mistakes.tsx      mistake notebook
    code.tsx          highlighted code view and editor
  ui.tsx              shared UI pieces
  globals.css         design system (light/dark, accent colour, responsive)
  api/study/route.ts  server-only YouTube and AI calls (keys never reach the browser)
lib/
  study.ts            data schema, scheduling algorithm, helpers
  dsa.ts              DSA record shapes and rules: revision, mastery, status, filters, planner blocks
  dsa-patterns.ts     the built-in pattern library and the rules for editing it
  dsa-templates.ts    the built-in code templates and the rules for editing them
  dsa-sheets.ts       the roadmap and Blind 75, matching a list to the tracker, reading a pasted list
  dsa-cards.ts        the starter flashcards, cards made from your records, deck numbers
  dsa-awards.ts       achievements: the number behind each one and the levels reached
  dsa-insights.ts     mastery, goals, analytics, suggestions and practice queues, all derived from the records
  dsa-sql.ts          the study_records table (the same text as in supabase.sql)
  subjects.ts         subject shape, syllabus reading, progress and the exam plan
  review.ts           a week in numbers, what stood out in it, carrying tasks over
  autopilot.ts        the steps of a study session for the time you have
  session.ts          the record of a finished study session
  sample.ts           demo workspace
public/brand/         logo, mark and app icons (SVG + PNG)
supabase.sql          tables and row-level security
tests/                unit and browser tests
```

## Notes and limits

- Videos play through YouTube's official embedded player, so YouTube still controls ads and end-screen suggestions inside the player. Some videos disallow embedding; the classroom then offers an “Open on YouTube” link.
- Watch time is counted while a video plays inside StudyOS; focus time counts while the timer runs.
- A study session under way is kept in the browser it was started in, so it survives a refresh but does not follow you to another device. Once saved, it is a record like any other.
- A topic is ticked off automatically when playback runs continuously past its end. Jumping ahead does not tick it; you can always tick topics by hand.
- Saves are version-checked. If the same workspace was changed in another tab or device, StudyOS stops and lets you export your edits before reloading, instead of overwriting.
