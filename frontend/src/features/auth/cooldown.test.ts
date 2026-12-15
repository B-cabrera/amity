import { describe, expect, it } from 'vitest';
import {
  markCodeSent,
  RESEND_COOLDOWN_MS,
  resendAvailableAt,
  secondsUntil,
  wasCodeSentRecently,
} from './cooldown';

describe('secondsUntil', () => {
  it.each([
    [60_000, 60],
    [59_001, 60],
    [59_000, 59],
    [1, 1],
    [0, 0],
    [-5_000, 0],
  ])('with %i ms left shows %i', (msLeft, seconds) => {
    expect(secondsUntil(10_000 + msLeft, 10_000)).toBe(seconds);
  });
});

describe('code sent tracking', () => {
  const number = '+13475550100';

  it('lets a number that was never sent a code ask right away', () => {
    expect(wasCodeSentRecently('+13475550199', 1_000)).toBe(false);
    expect(resendAvailableAt('+13475550199')).toBeLessThan(0);
  });

  it('holds a number for the cooldown after its code was sent', () => {
    markCodeSent(number, 100_000);

    expect(resendAvailableAt(number)).toBe(100_000 + RESEND_COOLDOWN_MS);
    expect(wasCodeSentRecently(number, 100_000 + RESEND_COOLDOWN_MS - 1)).toBe(true);
    expect(wasCodeSentRecently(number, 100_000 + RESEND_COOLDOWN_MS)).toBe(false);
  });

  it('tracks each number separately', () => {
    markCodeSent(number, 100_000);

    expect(wasCodeSentRecently('+13475550101', 100_001)).toBe(false);
  });
});
