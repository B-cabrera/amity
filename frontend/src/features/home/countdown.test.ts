import { describe, expect, it } from 'vitest';
import {
  ELAPSED_RETRY_MS,
  formatClosesIn,
  formatDropsIn,
  formatDropWeekday,
  formatIntroDue,
  formatDropTime,
  formatDuration,
  msUntil,
  nextTickDelay,
  TICK_MS,
} from './countdown';

const minutes = (n: number) => n * 60_000;
const hours = (n: number) => minutes(n * 60);
const days = (n: number) => hours(n * 24);

describe('formatDuration', () => {
  it.each([
    [0, 'less than a minute'],
    [59_999, 'less than a minute'],
    [minutes(1), '1m'],
    [minutes(59) + 59_999, '59m'],
    [hours(1), '1h 0m'],
    [hours(4) + minutes(12), '4h 12m'],
    [days(1) - 1, '23h 59m'],
    [days(1), '1d 0h'],
    [days(3) + hours(4) + minutes(59), '3d 4h'],
  ])('shows %i ms as "%s"', (ms, text) => {
    expect(formatDuration(ms)).toBe(text);
  });
});

describe('formatClosesIn', () => {
  it('prefixes the duration', () => {
    expect(formatClosesIn(days(3) + hours(4))).toBe('Closes in 3d 4h');
  });

  it('handles the last minute and the deadline', () => {
    expect(formatClosesIn(30_000)).toBe('Closes in less than a minute');
    expect(formatClosesIn(0)).toBe('Closing now');
    expect(formatClosesIn(-5_000)).toBe('Closing now');
  });
});

describe('formatIntroDue', () => {
  it('prefixes the duration', () => {
    expect(formatIntroDue(days(1) + hours(20))).toBe('Intro due in 1d 20h');
  });

  it('handles the last minute and the deadline', () => {
    expect(formatIntroDue(30_000)).toBe('Intro due in less than a minute');
    expect(formatIntroDue(0)).toBe('Intro due now');
    expect(formatIntroDue(-1)).toBe('Intro due now');
  });
});

describe('formatDropWeekday', () => {
  it('names just the weekday', () => {
    expect(formatDropWeekday('2027-01-08T03:00:00.000Z')).toMatch(/^(Thursday|Friday)$/);
  });
});

describe('formatDropsIn', () => {
  it('prefixes the duration', () => {
    expect(formatDropsIn(hours(5) + minutes(30))).toBe('Drops in 5h 30m');
  });

  it('handles the last minute and the deadline', () => {
    expect(formatDropsIn(30_000)).toBe('Drops in less than a minute');
    expect(formatDropsIn(0)).toBe('Dropping now');
    expect(formatDropsIn(-1)).toBe('Dropping now');
  });
});

describe('formatDropTime', () => {
  it('names the weekday and the hour', () => {
    // 2027-01-08 03:00 UTC is Thursday 7 PM in Los Angeles
    const text = formatDropTime('2027-01-08T03:00:00.000Z');
    expect(text).toMatch(/^(Thursday|Friday) at \d{1,2}(:\d{2})? (AM|PM)$/);
  });

  it('drops ":00" but keeps other minutes', () => {
    expect(formatDropTime('2027-01-08T03:00:00.000Z')).not.toContain(':00');
    expect(formatDropTime('2027-01-08T03:30:00.000Z')).toContain(':30');
  });
});

describe('msUntil', () => {
  it('is negative once the deadline has passed', () => {
    expect(msUntil('2027-01-01T00:00:10.000Z', Date.parse('2027-01-01T00:00:00.000Z'))).toBe(
      10_000,
    );
    expect(msUntil('2027-01-01T00:00:00.000Z', Date.parse('2027-01-01T00:00:10.000Z'))).toBe(
      -10_000,
    );
  });
});

describe('nextTickDelay', () => {
  it('ticks every minute while the deadline is far', () => {
    expect(nextTickDelay(days(2))).toBe(TICK_MS);
  });

  it('wakes at the deadline when it is sooner than the next tick', () => {
    expect(nextTickDelay(12_000)).toBe(12_000);
  });

  it('retries on a slower beat once the deadline has passed', () => {
    expect(nextTickDelay(0)).toBe(ELAPSED_RETRY_MS);
    expect(nextTickDelay(-1)).toBe(ELAPSED_RETRY_MS);
  });
});
