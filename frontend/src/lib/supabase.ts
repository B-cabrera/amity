import { createClient, type SupabaseClient } from '@supabase/supabase-js';

import { getAccessToken, onTokensSaved } from '@/api/tokens';
import { sampleData } from '@/sampleData/enabled';

// Expo only inlines EXPO_PUBLIC_* vars that are read as process.env.NAME directly
const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const publishableKey = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

/**
 * Only used for Realtime. Sign-in goes through our backend, so this client has no auth session of
 * its own: Realtime reads our access token on connect and on every heartbeat, and gets the new one
 * right away when the session refreshes. Null when the env vars are missing; chat then works
 * without live updates.
 */
export const supabase: SupabaseClient | null =
  url && publishableKey && !sampleData
    ? createClient(url, publishableKey, {
        accessToken: getAccessToken,
        auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      })
    : null;

/**
 * Hands Realtime our current access token. Call it before subscribing: the `accessToken` option
 * alone is read asynchronously, so a channel can join before it lands and be treated as anonymous,
 * which row-level security then filters every event out for.
 */
export async function authorizeRealtime(client: SupabaseClient) {
  const accessToken = await getAccessToken();
  if (accessToken) await client.realtime.setAuth(accessToken);
}

if (supabase) {
  onTokensSaved((accessToken) => void supabase.realtime.setAuth(accessToken));
} else if (!sampleData) {
  console.warn(
    'EXPO_PUBLIC_SUPABASE_URL or EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY is not set; chat has no live updates.',
  );
}
