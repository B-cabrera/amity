import { createClient } from '@supabase/supabase-js';
import { env } from '../env.ts';

// A supabase-js client remembers the last session it saw, so a shared client would act as whoever
// signed in last. Every request gets its own.
const STATELESS_AUTH = {
  persistSession: false,
  autoRefreshToken: false,
  detectSessionInUrl: false,
};

export const createAuthClient = () =>
  createClient(env.SUPABASE_URL, env.SUPABASE_PUBLISHABLE_KEY, { auth: STATELESS_AUTH });

export const createUserClient = (verifiedAccessToken: string) =>
  createClient(env.SUPABASE_URL, env.SUPABASE_PUBLISHABLE_KEY, {
    auth: STATELESS_AUTH,
    global: { headers: { Authorization: `Bearer ${verifiedAccessToken}` } },
  });
