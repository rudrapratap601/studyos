// Verifies the services configured in .env.local without printing any secret values.
// Usage: npm run check:env
import { existsSync } from 'node:fs';
import { config } from '../lib/config';
import { parseChapters } from '../lib/study';

const file = '.env.local';
if (!existsSync(file)) {
  console.log('No .env.local found. Copy .env.example to .env.local and fill in the values.');
  process.exit(1);
}
process.loadEnvFile(file);
const env = (name: string) => process.env[name]?.trim() || '';
let problems = 0;
const ok = (label: string, detail: string) => console.log(`✓ ${label}: ${detail}`);
const off = (label: string, detail: string) => console.log(`- ${label}: ${detail}`);
const warn = (label: string, detail: string) => console.log(`! ${label}: ${detail}`);
const bad = (label: string, detail: string) => {
  problems++;
  console.log(`✗ ${label}: ${detail}`);
};
const json = async (response: Response) => response.json().catch(() => ({}));

async function youtube() {
  const key = env('YOUTUBE_API_KEY');
  if (!key) return off('YouTube', 'not set, so playlist import and automatic topics stay off');
  const query = new URLSearchParams({ part: 'snippet', id: 'pGQfWLN2tMY', key });
  const response = await fetch(`https://www.googleapis.com/youtube/v3/videos?${query}`);
  const body = await json(response);
  if (!response.ok) {
    return bad('YouTube', `${body.error?.message || `HTTP ${response.status}`} Check that YouTube Data API v3 is enabled for this key's project.`);
  }
  const video = body.items?.[0];
  if (!video) return bad('YouTube', 'the key works, but the test video was not returned');
  ok('YouTube', `key works; test video found with ${parseChapters(video.snippet.description || '').length} topics in its description`);
}

async function supabase() {
  const url = env('NEXT_PUBLIC_SUPABASE_URL').replace(/\/$/, '');
  const key = env('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY');
  if (!url && !key) return off('Supabase', 'not set, so StudyOS stays in local browser mode');
  if (key.startsWith('sb_secret_')) {
    return bad('Supabase', 'this is a SECRET key. Use the publishable key (sb_publishable_...) and rotate the secret key in Supabase.');
  }
  try {
    config();
  } catch (error) {
    return bad('Supabase', (error as Error).message);
  }
  const headers = { apikey: key };
  const settings = await fetch(`${url}/auth/v1/settings`, { headers });
  if (!settings.ok) return bad('Supabase', `could not reach the project (HTTP ${settings.status}). Check the URL and key, and that the project is not paused.`);
  const auth = await json(settings);
  if (auth.disable_signup) ok('Supabase sign-ups', 'public sign-up is off');
  else warn('Supabase sign-ups', 'still open. Turn off Authentication > Sign In / Providers > "Allow new users to sign up".');
  const table = await fetch(`${url}/rest/v1/study_workspaces?select=user_id&limit=1`, { headers });
  const body = await json(table);
  if (table.status === 404 || body.code === 'PGRST205' || body.code === '42P01') {
    return bad('Supabase database', 'StudyOS tables are missing. Run supabase.sql in the SQL Editor.');
  }
  if (table.status === 401 || table.status === 403 || body.code === '42501') ok('Supabase database', 'tables exist and are closed to anonymous access');
  else if (table.ok) warn('Supabase database', 'tables exist; re-run supabase.sql to remove anonymous read access (row-level security still protects data)');
  else return bad('Supabase database', body.message || `HTTP ${table.status}`);
  // The DSA system keeps each record in its own row; projects set up before it need the table added.
  const records = await fetch(`${url}/rest/v1/study_records?select=id&limit=1`, { headers });
  const recordsBody = await json(records);
  if (records.status === 404 || recordsBody.code === 'PGRST205' || recordsBody.code === '42P01') {
    bad('Supabase DSA table', 'study_records is missing. Run supabase.sql again in the SQL Editor (safe to re-run), or use Copy SQL on the DSA page.');
  } else if (records.status === 401 || records.status === 403 || recordsBody.code === '42501') {
    ok('Supabase DSA table', 'study_records exists and is closed to anonymous access');
  } else if (records.ok) warn('Supabase DSA table', 'study_records exists; re-run supabase.sql to remove anonymous read access');
  else bad('Supabase DSA table', recordsBody.message || `HTTP ${records.status}`);
  console.log('  Membership is confirmed when you sign in to StudyOS with the user you created.');
}

async function cloudflare() {
  const account = env('CLOUDFLARE_ACCOUNT_ID');
  const token = env('CLOUDFLARE_AI_TOKEN');
  if (!account && !token) return off('Cloudflare AI', 'not set, so AI buttons stay hidden (optional)');
  if (!account || !token) return bad('Cloudflare AI', 'set both CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_AI_TOKEN');
  const response = await fetch(`https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(account)}/ai/run/@cf/meta/llama-3.3-70b-instruct-fp8-fast`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ messages: [{ role: 'user', content: 'Reply with OK.' }], max_tokens: 3 }),
  });
  const body = await json(response);
  if (!response.ok || !body.success) {
    return bad('Cloudflare AI', `${body.errors?.[0]?.message || `HTTP ${response.status}`}. Check the account ID and that the token has Workers AI permissions.`);
  }
  ok('Cloudflare AI', 'account and token work (this test used a tiny part of the free daily allowance)');
}

async function main() {
  for (const check of [youtube, supabase, cloudflare]) {
    try {
      await check();
    } catch (error) {
      bad(check.name, `request failed: ${(error as Error).message}`);
    }
  }
  console.log(problems ? `\n${problems} problem(s) found.` : '\nAll configured services look good. Restart `npm run dev` if you just changed .env.local.');
  process.exit(problems ? 1 : 0);
}
void main();
