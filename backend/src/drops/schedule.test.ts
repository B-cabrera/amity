import { describe, expect, it } from 'vitest';
import { atLocalHour, localDay, nextDropAt, podsCloseAt } from './schedule.ts';

const at = (iso: string) => new Date(iso);

describe('nextDropAt', () => {
  it('finds this Thursday 7pm Pacific (PST, UTC-8)', () => {
    // Mon Dec 21 2026
    expect(nextDropAt(at('2026-12-21T12:00:00Z')).toISOString()).toBe('2026-12-25T03:00:00.000Z');
  });

  it('is strictly after: at the drop moment it gives next week', () => {
    expect(nextDropAt(at('2026-12-25T03:00:00Z')).toISOString()).toBe('2027-01-01T03:00:00.000Z');
  });

  it('gives today when it is Thursday before 7pm', () => {
    // Thu Dec 24 2026, 6:59pm PST
    expect(nextDropAt(at('2026-12-25T02:59:00Z')).toISOString()).toBe('2026-12-25T03:00:00.000Z');
  });

  it('uses PDT (UTC-7) in summer', () => {
    // Mon Jul 6 2026 → Thu Jul 9, 7pm PDT
    expect(nextDropAt(at('2026-07-06T12:00:00Z')).toISOString()).toBe('2026-07-10T02:00:00.000Z');
  });

  it('keeps 7pm local across the spring DST change', () => {
    // Thu Mar 5 2026 7pm PST → Thu Mar 12 7pm PDT (DST began Sun Mar 8)
    expect(nextDropAt(at('2026-03-06T03:00:00Z')).toISOString()).toBe('2026-03-13T02:00:00.000Z');
  });

  it('keeps 7pm local across the fall DST change', () => {
    // Thu Oct 29 2026 7pm PDT → Thu Nov 5 7pm PST (DST ended Sun Nov 1)
    expect(nextDropAt(at('2026-10-30T02:00:00Z')).toISOString()).toBe('2026-11-06T03:00:00.000Z');
  });

  it('uses the Pacific date, not the UTC date', () => {
    // Fri Dec 25 2026 01:00 UTC is still Thursday 5pm in Seattle
    expect(nextDropAt(at('2026-12-25T01:00:00Z')).toISOString()).toBe('2026-12-25T03:00:00.000Z');
  });
});

describe('podsCloseAt', () => {
  it('closes pods an hour before the next drop', () => {
    expect(podsCloseAt(at('2026-12-25T03:00:00Z')).toISOString()).toBe('2027-01-01T02:00:00.000Z');
  });

  it('closes a week later when the drop runs inside the hour before the next one', () => {
    // Thu Dec 24 6:50pm Pacific: this week's close (6pm) has passed
    expect(podsCloseAt(at('2026-12-25T02:50:00Z')).toISOString()).toBe('2027-01-01T02:00:00.000Z');
    expect(podsCloseAt(at('2026-12-25T02:00:00Z')).toISOString()).toBe('2027-01-01T02:00:00.000Z');
  });

  it("keeps this week's close just before it", () => {
    expect(podsCloseAt(at('2026-12-25T01:59:00Z')).toISOString()).toBe('2026-12-25T02:00:00.000Z');
  });

  it('closes at 6pm local across a DST change', () => {
    expect(podsCloseAt(at('2026-10-30T02:00:00Z')).toISOString()).toBe('2026-11-06T02:00:00.000Z');
  });
});

describe('localDay', () => {
  it('is the Pacific calendar day', () => {
    expect(localDay(at('2026-12-25T03:00:00Z'))).toBe('2026-12-24');
    expect(localDay(at('2026-12-25T08:00:00Z'))).toBe('2026-12-25');
  });
});

describe('atLocalHour', () => {
  it('is that hour on the same Pacific day, in PST and PDT', () => {
    expect(atLocalHour(at('2026-12-25T03:00:00Z'), 10).toISOString()).toBe(
      '2026-12-24T18:00:00.000Z',
    );
    expect(atLocalHour(at('2026-07-10T02:00:00Z'), 10).toISOString()).toBe(
      '2026-07-09T17:00:00.000Z',
    );
  });

  it('handles the DST change days', () => {
    expect(atLocalHour(at('2027-03-14T12:00:00Z'), 10).toISOString()).toBe(
      '2027-03-14T17:00:00.000Z',
    );
    expect(atLocalHour(at('2026-11-01T12:00:00Z'), 10).toISOString()).toBe(
      '2026-11-01T18:00:00.000Z',
    );
  });
});
