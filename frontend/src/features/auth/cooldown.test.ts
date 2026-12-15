import { describe, expect, it } from 'vitest';
import { secondsUntil } from './cooldown';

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
