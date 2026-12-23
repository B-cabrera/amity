import { createClient, type SupabaseClient } from '@supabase/supabase-js';

import { getAccessToken, onTokensSaved } from '@/api/tokens';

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
  url && publishableKey
    ? createClient(url, publishableKey, {
        accessToken: getAccessToken,
        auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      })
    : null;

if (supabase) {
  onTokensSaved((accessToken) => void supabase.realtime.setAuth(accessToken));
} else {
  console.warn(
    'EXPO_PUBLIC_SUPABASE_URL or EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY is not set; chat has no live updates.',
  );
}
