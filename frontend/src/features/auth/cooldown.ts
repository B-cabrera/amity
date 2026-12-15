/** Supabase sends at most one code per number every 60 seconds. */
export const RESEND_COOLDOWN_MS = 60_000;

export const secondsUntil = (deadline: number, now: number) =>
  Math.max(0, Math.ceil((deadline - now) / 1000));

const codeSentAt = new Map<string, number>();

export function markCodeSent(phoneNumber: string, now = Date.now()) {
  codeSentAt.set(phoneNumber, now);
}

/** When this number can be sent another code; already passed if none was sent this session. */
export function resendAvailableAt(phoneNumber: string) {
  return (codeSentAt.get(phoneNumber) ?? -Infinity) + RESEND_COOLDOWN_MS;
}

/** Asking again this soon would be rejected, so the code already sent is the one to enter. */
export function wasCodeSentRecently(phoneNumber: string, now = Date.now()) {
  return resendAvailableAt(phoneNumber) > now;
}
