// The AI mentor: what it is asked, what is sent with the question, and what may come back.
// Shared by the server route (which talks to Cloudflare Workers AI) and the screens. The requests are built here, from
// the records on screen, so it is plain to see what leaves the browser: the problem, your notes on it, the code or
// question you chose to send, and for the coach a summary of your numbers. Nothing else.
import { z } from 'zod';
import { dueCards, dueProblems, settingsOf, type Attempt, type Dsa, type Problem, type Solution } from './dsa';
import { analyse, dsaStreak, listed, masteryBy } from './dsa-insights';
import { nextOnSheets } from './dsa-sheets';

export const mentorModes = ['hints', 'review', 'ask', 'coach'] as const;
export type MentorMode = (typeof mentorModes)[number];
export const mentorRequest = z.object({ action: z.literal('mentor'), mode: z.enum(mentorModes), text: z.string().trim().min(3).max(12000) });
// How long an answer may get, in tokens.
export const mentorTokens: Record<MentorMode, number> = { hints: 600, review: 1100, ask: 1100, coach: 1100 };
export const mentorPrompts: Record<MentorMode, string> = {
  hints: 'You are a patient mentor for data structures and algorithms. The learner is stuck and wants to solve the problem themselves. Give exactly three hints of rising strength. Hint 1: a question or observation that points at the key idea, without naming the technique. Hint 2: name the technique and say why it fits this problem. Hint 3: the outline of the solution in a few steps, with its time and space complexity. Never write code. Keep each hint under 70 words. If you do not recognise the problem and no statement is given, say so in hint 1 and ask the learner to paste the statement into the notes of the problem. Return only JSON: {"hints":["...","...","..."]}.',
  review: 'You are a careful reviewer of solutions to data structures and algorithms problems. Judge the learner\'s solution to the stated problem. Be specific and brief, and do not rewrite the whole solution. Return only JSON: {"verdict":"correct" or "bug" or "incomplete" or "unsure","summary":"two or three sentences","time":"O(...)","space":"O(...)","issues":["a concrete bug or missed case, with an input that shows it"],"improvements":["one specific way to make it simpler or faster"],"tests":["an edge case worth running"]}. Use "unsure" when you cannot tell without the full statement. List an issue only when you are sure of it and can name an input and what goes wrong for it: an empty list is better than a guess. Keep every string on one line, and write code only as short fragments inside a sentence.',
  ask: 'You are a patient mentor for data structures and algorithms. Answer the learner\'s question directly, in plain text, in under 220 words, with short paragraphs and no headings. Be exact about what each structure or algorithm can and cannot do, and say so when you are not sure. Include code only when the question asks how to write something: then give one short block, in the learner\'s language, between two lines that hold only three backticks. If the question is about a problem they are still solving, guide them without handing over the full solution unless they ask for it. If the question is not about programming or studying it, say that this is all you can help with.',
  coach: 'You are a study coach for data structures and algorithms. From the learner\'s own numbers below, say what to work on this week. Speak to the learner as "you". Be concrete: name topics, counts and habits, and base every point on a number you were given, quoted exactly. Reviews and flashcards that are waiting come first. Do not invent facts and do not praise. Return only JSON: {"summary":"two sentences on where they stand","focus":[{"title":"a short name","why":"the number behind it","steps":["one specific action for this week"]}],"habit":"one small habit to keep"}. Give two to four focus items, each with one to three steps. Keep every string on one line.',
};

// Models drift from the letter of an instruction: a list one item too long, a verdict in other words. The shapes below
// tidy what can be tidied and reject only an answer that is unusable.
const words = (max: number) => z.string().transform(value => value.trim().slice(0, max));
const list = (most: number, each: number) => z.array(z.string()).default(() => [])
  .transform(items => items.map(item => item.trim().slice(0, each)).filter(Boolean).slice(0, most));
export const verdicts = ['correct', 'bug', 'incomplete', 'unsure'] as const;
const verdict = z.string().default('unsure').transform((value): (typeof verdicts)[number] => {
  const said = value.toLowerCase();
  return /bug|incorrect|wrong/.test(said) ? 'bug' : said.includes('incomplete') ? 'incomplete' : said.replace(/[^a-z]/g, '') === 'correct' ? 'correct' : 'unsure';
});
export const mentorShapes = {
  hints: z.object({ hints: list(3, 900).refine(hints => hints.length > 0) }),
  review: z.object({
    verdict, summary: words(1500).refine(text => text.length > 0), time: words(120).default(''), space: words(120).default(''),
    issues: list(6, 700), improvements: list(5, 700), tests: list(6, 400),
  }),
  coach: z.object({
    summary: words(1500).refine(text => text.length > 0),
    focus: z.array(z.object({ title: words(160), why: words(700).default(''), steps: list(4, 500) })).min(1).transform(items => items.filter(item => item.title).slice(0, 4))
      .refine(items => items.length > 0),
    habit: words(700).default(''),
  }),
};
export type Hints = z.infer<typeof mentorShapes.hints>;
export type Review = z.infer<typeof mentorShapes.review>;
export type Coaching = z.infer<typeof mentorShapes.coach>;
export type Answer = { answer: string };
// Reads the model's reply for a mode. JSON is taken from the first brace to the last, since models like to wrap it in a sentence.
export function readMentor(mode: MentorMode, reply: unknown): Hints | Review | Coaching | Answer {
  if (mode === 'ask') {
    const answer = typeof reply === 'string' ? reply.trim().slice(0, 8000) : '';
    if (!answer) throw new Error('empty answer');
    return { answer };
  }
  const value = typeof reply === 'string' ? JSON.parse(reply.slice(reply.indexOf('{'), reply.lastIndexOf('}') + 1)) : reply;
  return mentorShapes[mode].parse(value);
}
// An answer cut into prose and code, for showing code as code.
export function answerParts(answer: string) {
  return answer.split(/^```[^\n]*$/m).map((text, i) => ({ code: i % 2 === 1, text: text.replace(/^\n+|\s+$/g, '') })).filter(part => part.text);
}

// ---------- What is sent ----------
const clip = (text: string, max: number) => text.trim().length > max ? `${text.trim().slice(0, max)}…` : text.trim();
const share = (value: number | null) => value === null ? 'no attempts yet' : `${Math.round(value * 100)}%`;
export function problemBrief(p: Problem) {
  return [
    `Problem: ${p.title.trim()}${[p.platform, p.number].filter(Boolean).length ? ` (${[p.platform, p.number].filter(Boolean).join(' ')})` : ''}`,
    `Difficulty: ${p.difficulty}`, p.url && `Link: ${p.url}`, p.topics.length > 0 && `Topics: ${p.topics.join(', ')}`,
    p.notes.trim() && `The learner's notes on it (may hold the statement):\n${clip(p.notes, 2500)}`,
  ].filter(Boolean).join('\n');
}
// For hints: the problem, and what was tried last, so a hint does not repeat it.
export function hintsRequest(p: Problem, attempts: Attempt[]) {
  const last = attempts.find(a => a.tried.trim() || a.stuck.trim());
  return [problemBrief(p), last?.tried.trim() && `What the learner tried:\n${clip(last.tried, 1200)}`, last?.stuck.trim() && `Where they got stuck:\n${clip(last.stuck, 1200)}`]
    .filter(Boolean).join('\n\n');
}
export function reviewRequest(p: Problem, s: Solution) {
  return [problemBrief(p), `Language: ${s.language || 'not stated'}`, s.approach.trim() && `The approach in the learner's words:\n${clip(s.approach, 1500)}`,
    `The learner's code:\n${clip(s.code, 7000)}`].filter(Boolean).join('\n\n');
}
export function askRequest(question: string, language: string, p?: Problem) {
  return [`Question: ${clip(question, 2000)}`, language && `The learner writes ${language}.`, p && `The question is about this problem.\n${problemBrief(p)}`].filter(Boolean).join('\n\n');
}
// For the coach: numbers only. No code, no notes, no problem names except the next one on the list being followed.
export function coachRequest(d: Dsa, today: string) {
  const rows = listed(d);
  const month = analyse(d, today, 'month');
  const goals = settingsOf(d).goals;
  const topics = masteryBy(rows, p => p.topics).slice(0, 14);
  const open = Object.values(d.mistakes).filter(m => !m.resolved);
  const kinds = new Map<string, number>();
  for (const m of open) kinds.set(m.kind, (kinds.get(m.kind) ?? 0) + m.count);
  const list = nextOnSheets(d);
  const t = month.totals;
  return clip([
    `Today is ${today}.`,
    `Problems tracked: ${rows.length}. Where they stand now: ${month.statuses.filter(status => status.count).map(status => `${status.count} ${status.name}`).join(', ') || 'none yet'}.`,
    `By difficulty (solved of tracked): ${month.difficulty.map(level => `${level.name} ${level.solved}/${level.total}`).join(', ')}.`,
    `In the last 30 days: ${t.solved} problems solved for the first time; ${t.attempts} attempts logged over ${t.days} days of practice; ${Math.round(t.seconds / 3600 * 10) / 10} hours. Share of attempts that ended solved: ${share(t.rate)}. Share of those solved without help: ${share(t.unaided)}.`,
    `Timed attempts: ${t.timed}, solved inside the limit: ${t.inTime}. Reviews done: ${t.reviews}, remembered well: ${share(t.retention)}.`,
    `Streak: ${dsaStreak(d, today)} days. Goals: ${goals.solved || 'no'} problems a day, ${goals.minutes || 'no'} minutes a day, ${goals.weekly || 'no'} problems a week.`,
    `Waiting today: ${dueProblems(d, today).length} problem reviews due, ${dueCards(d, today).length} flashcards due, ${rows.filter(row => row.p.status === 'Stuck' || row.p.status === 'Attempting').length} problems started but not finished.`,
    topics.length ? `Topics (mastery out of 100, solved of tracked, share of attempts solved):\n${topics.map(topic =>
      `- ${topic.name}: ${topic.score}, ${topic.solved}/${topic.total}, ${share(topic.rate)}`).join('\n')}` : 'No topics on the problems yet.',
    kinds.size ? `Open mistakes by type: ${[...kinds].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([kind, n]) => `${kind} ${n}`).join(', ')}.` : 'No open mistakes written down.',
    list ? `Following the list "${list.sheet.name}": ${list.progress.solved} of ${list.progress.total} solved, next is "${list.progress.next!.item.title}"${
      list.sheet.kind === 'roadmap' ? ` in stage ${list.progress.stage + 1} of ${list.sheet.sections.length} (${list.sheet.sections[list.progress.stage].name})` : ''}.` : 'Not following a roadmap or sheet.',
  ].join('\n'), 11000);
}
