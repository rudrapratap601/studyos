import { createClient } from '@supabase/supabase-js';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { config } from '@/lib/config';
import { mentorPrompts, mentorRequest, mentorTokens, readMentor, type MentorMode } from '@/lib/dsa-mentor';
import { parseChapters, planSuggestion, questionSchema, videoID, type Meta } from '@/lib/study';

export const maxDuration = 55;
const error = (message: string, status = 400) => NextResponse.json({ message }, { status });
const quizSchema = z.object({ questions: z.array(questionSchema).min(1).max(8) });
const imports = z.discriminatedUnion('action', [
  z.object({ action: z.literal('video'), video: videoID }),
  z.object({ action: z.literal('playlist'), playlist: z.string().regex(/^[a-zA-Z0-9_-]{10,100}$/),
    token: z.string().regex(/^[a-zA-Z0-9_.=-]{0,300}$/).optional() }),
  z.object({ action: z.literal('quiz'), text: z.string().trim().min(10).max(14000) }),
  z.object({ action: z.literal('plan'), text: z.string().trim().min(5).max(4000) }),
  mentorRequest,
]);

function sameOrigin(origin: string | null, host: string | null) {
  try {
    return !!origin && !!host && new URL(origin).host === host;
  } catch {
    return false;
  }
}
async function admitted(request: NextRequest) {
  const cfg = config();
  const host = request.headers.get('host');
  if (!sameOrigin(request.headers.get('origin'), host) || !request.headers.get('content-type')?.startsWith('application/json')) return false;
  if (!cfg.cloud) {
    return !process.env.VERCEL && /^(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/.test(host || '');
  }
  const auth = request.headers.get('authorization');
  if (!auth?.startsWith('Bearer ')) return false;
  const db = createClient(cfg.url, cfg.publishable, { global: { headers: { Authorization: auth } },
    auth: { persistSession: false, autoRefreshToken: false } });
  const { data: { user } } = await db.auth.getUser(auth.slice(7));
  if (!user) return false;
  const { data } = await db.from('study_members').select('user_id').eq('user_id', user.id).maybeSingle();
  return !!data;
}

function duration(value: string) {
  const match = value.match(/^P(?:(\d+)D)?T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/);
  return match ? [86400, 3600, 60, 1].reduce((n, factor, i) => n + Number(match[i + 1] || 0) * factor, 0) : 0;
}
async function youtube(path: string, params: Record<string, string>) {
  const query = new URLSearchParams({ ...params, key: process.env.YOUTUBE_API_KEY! });
  const r = await fetch(`https://www.googleapis.com/youtube/v3/${path}?${query}`, {
    signal: AbortSignal.timeout(12000), cache: 'no-store',
  });
  if (!r.ok) throw new Error('YouTube request failed');
  return r.json();
}
type Video = { id: string; snippet: { title: string; channelTitle: string; description?: string }; contentDetails: { duration: string }; status: { embeddable: boolean } };
async function metadata(input: Extract<z.infer<typeof imports>, { action: 'video' | 'playlist' }>) {
  const isList = input.action === 'playlist';
  if (!config().youtube) {
    if (isList) return error('A free YouTube Data API key is needed for playlist imports. You can still add individual videos.');
    const link = `https://www.youtube.com/watch?v=${input.video}`;
    const res = await fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(link)}`, { signal: AbortSignal.timeout(7000) });
    if (!res.ok) return error('Could not find this public video. Check its link or add the title manually.');
    const info = await res.json();
    return NextResponse.json({ title: info.title, creator: info.author_name, items: [{ video: input.video, title: info.title, seconds: 0 }] });
  }
  let title = '', creator = '', next = '';
  let ids: string[];
  if (isList) {
    if (!input.token) {
      const info = (await youtube('playlists', { part: 'snippet', id: input.playlist })).items[0]?.snippet;
      if (!info) return error('No public playlist found at this URL.');
      title = info.title;
      creator = info.channelTitle;
    }
    const page = await youtube('playlistItems', { part: 'contentDetails', maxResults: '50',
      playlistId: input.playlist, ...(input.token ? { pageToken: input.token } : {}) });
    ids = page.items.map((v: {contentDetails: {videoId: string}}) => v.contentDetails.videoId);
    next = page.nextPageToken || '';
  } else {
    ids = [input.video];
  }
  const results: Video[] = ids.length ? (await youtube('videos', { id: ids.join(','), part: 'snippet,contentDetails,status' })).items : [];
  const items: Meta[] = [];
  for (const video of ids) {
    const v = results.find(item => item.id === video);
    if (!v || !v.status.embeddable) continue;
    const seconds = duration(v.contentDetails.duration);
    // Chapters come from the timestamp list creators put in the video description.
    items.push({ video, title: v.snippet.title, seconds, chapters: parseChapters(v.snippet.description || '', seconds) });
    if (!isList) { title = v.snippet.title; creator = v.snippet.channelTitle; }
  }
  return NextResponse.json({ title, creator, items, next, skipped: ids.length - items.length });
}

// Models put the right answer in the same few positions; shuffling the options keeps its position from giving it away.
function shuffleOptions(question: z.infer<typeof questionSchema>) {
  const order = question.options.map((_, i) => i);
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return { ...question, options: order.map(i => question.options[i]), answer: order.indexOf(question.answer) };
}
// One question to the free model. Returns null when it cannot be reached or its daily allowance is used up.
async function generate(instructions: string, text: string, tokens: number): Promise<unknown> {
  const res = await fetch(`https://api.cloudflare.com/client/v4/accounts/${process.env.CLOUDFLARE_ACCOUNT_ID}/ai/run/@cf/meta/llama-3.3-70b-instruct-fp8-fast`, {
    method: 'POST', cache: 'no-store', signal: AbortSignal.timeout(45000),
    headers: { Authorization: `Bearer ${process.env.CLOUDFLARE_AI_TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ messages: [{ role: 'system', content: instructions }, { role: 'user', content: text }], temperature: 0.25, max_tokens: tokens }),
  });
  return res.ok ? (await res.json()).result?.response ?? '' : null;
}
const unavailable = () => error('Free AI is unavailable or its quota is exhausted. No paid fallback was used.', 503);
// The DSA mentor: hints, a review of a solution, an answer to a question, or advice from the learner's numbers.
async function mentor(mode: MentorMode, text: string) {
  if (!config().ai) return error('The mentor needs the free AI, which is off on this installation.');
  const reply = await generate(mentorPrompts[mode], text, mentorTokens[mode]);
  return reply === null ? unavailable() : NextResponse.json(readMentor(mode, reply));
}
async function suggest(action: 'plan' | 'quiz', text: string) {
  if (!config().ai) return error('AI is off. Use the built-in planner or create a quiz manually.');
  const instructions = action === 'quiz' ?
    `Write 5 clear practice questions strictly from the supplied text. Give four distinct options and an explanation for each. Each option must stand on its own: never write options such as "All of the above", "None of the above" or "Both A and B". Return only JSON with shape {"questions":[{"question":"...","options":["a","b","c","d"],"answer":0,"why":"..."}]}. The answer is a zero-based index.` :
    `Translate the user's schedule preferences into a feasible suggestion. Return only JSON with {"minutes":75,"weekdays":[1,3,5,6],"days":42,"revision":4,"reason":"..."}. weekdays: exactly the days the user says they can study, 0 Sunday to 6 Saturday. Never add a day the user did not mention: "weekdays" is [1,2,3,4,5], "weekdays and Saturday" is [1,2,3,4,5,6], "weekends" is [0,6], "every day" is [0,1,2,3,4,5,6]. minutes: one integer daily study budget from 10 to 720; if the user gives different amounts for different days, use the average over their study days. days: the total length of the whole plan in calendar days from the selected start (1 to 365), with the revision days counted inside it, so "finish in 4 weeks with 3 revision days" is days 28 and revision 3. revision: how many final study days are reserved for revision. reason: one short sentence that mentions anything you had to simplify.`;
  const answer = await generate(instructions, text, 1650);
  if (answer === null) return unavailable();
  const value = typeof answer === 'string' ? JSON.parse(answer.slice(answer.indexOf('{'), answer.lastIndexOf('}') + 1)) : answer;
  if (action === 'plan') return NextResponse.json(planSuggestion.parse(value));
  return NextResponse.json({ questions: quizSchema.parse(value).questions.map(shuffleOptions) });
}

export async function POST(request: NextRequest) {
  let ai = false;
  try {
    if (!(await admitted(request))) return error('Use an approved account or run in local mode on this computer.', 403);
    if (Number(request.headers.get('content-length')) > 80000) return error('Please shorten this request.', 413);
    const result = imports.safeParse(await request.json().catch(() => null));
    if (!result.success) return error('Invalid input. Check your YouTube link or the length of your text.');
    const input = result.data;
    if (input.action === 'playlist' || input.action === 'video') return await metadata(input);
    ai = true;
    return input.action === 'mentor' ? await mentor(input.mode, input.text) : await suggest(input.action, input.text);
  } catch {
    return error(ai ? 'The AI service did not return a valid response. Your work is unchanged.' :
      'YouTube could not be reached. Check access, API configuration and quota, or use manual entry.', 502);
  }
}
