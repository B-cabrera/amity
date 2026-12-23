import { MESSAGE_MAX } from '@amity/validation';

/** The counter shows once this few characters are left. */
export const SHOW_REMAINING_AT = 100;

export function composerState(text: string) {
  const length = text.trim().length;
  const remaining = MESSAGE_MAX - length;
  return {
    canSend: length > 0 && remaining >= 0,
    remaining,
    showRemaining: remaining <= SHOW_REMAINING_AT,
  };
}
