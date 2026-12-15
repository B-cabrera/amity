/** Supabase sends at most one code per number every 60 seconds. */
export const RESEND_COOLDOWN_MS = 60_000;

export const secondsUntil = (deadline: number, now: number) =>
  Math.max(0, Math.ceil((deadline - now) / 1000));
