import type { Config } from './study';

// Accept only keys that are safe in a browser: publishable keys or legacy JWT keys with the anon role.
function browserSafe(key: string) {
  if (key.startsWith('sb_publishable_')) return true;
  try {
    return JSON.parse(Buffer.from(key.split('.')[1], 'base64url').toString()).role === 'anon';
  } catch {
    return false;
  }
}

// Only public values and capabilities are ever serialized into the client bundle.
export function config(): Config {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() || '';
  const publishable = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim() || '';
  const cloud = !!(url || publishable);
  if (cloud && (!browserSafe(publishable) || !/^https:\/\/[a-zA-Z0-9-]+\.supabase\.co\/?$/.test(url))) {
    throw new Error('Set both Supabase connection values. Use the publishable (or legacy anon) key, never a secret key.');
  }
  return { url, publishable, cloud, youtube: !!process.env.YOUTUBE_API_KEY,
    ai: !!(process.env.CLOUDFLARE_ACCOUNT_ID && process.env.CLOUDFLARE_AI_TOKEN) };
}
