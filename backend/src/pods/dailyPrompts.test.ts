import { describe, expect, it } from 'vitest';
import { localDay, podsCloseAt } from '../drops/schedule.ts';
import {
  DAILY_PROMPTS,
  dailyPromptDue,
  dailyPromptFor,
  EASY_DAILY_PROMPTS,
  nextDailyPrompt,
  prefersEasyPrompts,
  type PodForPrompts,
} from './dailyPrompts.ts';

const at = (iso: string) => new Date(iso);

// Thu Dec 24 2026, 7pm PST; closes Thu Dec 31, 6pm PST
const FORMED = at('2026-12-25T03:00:00Z');
const CLOSES = podsCloseAt(FORMED);

const pod = (overrides: Partial<PodForPrompts> = {}): PodForPrompts => ({
  id: 'pod-1',
  createdAt: FORMED,
  closesAt: CLOSES,
  energies: ['in_between', 'outgoing', 'in_between'],
  posted: [],
  ...overrides,
});

describe('dailyPromptDue', () => {
  it('starts at 10am Pacific the day after the pod formed', () => {
    expect(dailyPromptDue(pod(), at('2026-12-25T07:00:00Z'))).toBe(false); // Thu 11pm, formed today
    expect(dailyPromptDue(pod(), at('2026-12-25T17:59:00Z'))).toBe(false); // Fri 9:59am
    expect(dailyPromptDue(pod(), at('2026-12-25T18:00:00Z'))).toBe(true); // Fri 10am
    expect(dailyPromptDue(pod(), at('2026-12-26T06:00:00Z'))).toBe(true); // Fri 10pm, still today
  });

  it('posts once a day', () => {
    const posted = [{ body: DAILY_PROMPTS[0], createdAt: at('2026-12-25T18:05:00Z') }];
    expect(dailyPromptDue(pod({ posted }), at('2026-12-25T23:00:00Z'))).toBe(false);
    expect(dailyPromptDue(pod({ posted }), at('2026-12-26T07:59:00Z'))).toBe(false); // Fri 11:59pm
    expect(dailyPromptDue(pod({ posted }), at('2026-12-26T17:59:00Z'))).toBe(false); // Sat 9:59am
    expect(dailyPromptDue(pod({ posted }), at('2026-12-26T18:00:00Z'))).toBe(true); // Sat 10am
  });

  it('posts on the close day only if 10am is before the close', () => {
    expect(dailyPromptDue(pod(), at('2026-12-31T18:00:00Z'))).toBe(true); // Thu 10am, closes 6pm
    const early = pod({ closesAt: at('2026-12-31T17:00:00Z') }); // closes 9am
    expect(dailyPromptDue(early, at('2026-12-31T18:00:00Z'))).toBe(false);
    expect(dailyPromptDue(pod(), at('2027-01-01T18:00:00Z'))).toBe(false); // after close
  });

  it('keeps 10am local across the spring DST change', () => {
    // formed Thu Mar 11 2027, 7pm PST; DST starts Sun Mar 14
    const spring = pod({
      createdAt: at('2027-03-12T03:00:00Z'),
      closesAt: at('2027-03-19T01:00:00Z'),
    });
    expect(dailyPromptDue(spring, at('2027-03-13T17:59:00Z'))).toBe(false); // Sat 9:59am PST
    expect(dailyPromptDue(spring, at('2027-03-13T18:00:00Z'))).toBe(true); // Sat 10am PST
    expect(dailyPromptDue(spring, at('2027-03-14T16:59:00Z'))).toBe(false); // Sun 9:59am PDT
    expect(dailyPromptDue(spring, at('2027-03-14T17:00:00Z'))).toBe(true); // Sun 10am PDT
  });

  it('keeps 10am local across the fall DST change', () => {
    // formed Thu Oct 29 2026, 7pm PDT; DST ends Sun Nov 1
    const fall = pod({
      createdAt: at('2026-10-30T02:00:00Z'),
      closesAt: at('2026-11-06T02:00:00Z'),
    });
    // Saturday's prompt went out at 10am PDT; Sunday 9:30am PST is 24.5 hours later but too early
    const posted = [{ body: DAILY_PROMPTS[0], createdAt: at('2026-10-31T17:00:00Z') }];
    expect(dailyPromptDue({ ...fall, posted }, at('2026-11-01T17:30:00Z'))).toBe(false);
    expect(dailyPromptDue({ ...fall, posted }, at('2026-11-01T18:00:00Z'))).toBe(true);
  });

  it('skips a missed day instead of catching up', () => {
    // nothing posted Friday; Saturday still gets just one
    const posted = [{ body: DAILY_PROMPTS[0], createdAt: at('2026-12-26T18:00:00Z') }];
    expect(dailyPromptDue(pod({ posted }), at('2026-12-26T19:00:00Z'))).toBe(false);
  });
});

describe('prefersEasyPrompts', () => {
  it('is true when more than half the members are warm_up', () => {
    expect(prefersEasyPrompts(['warm_up', 'warm_up', 'in_between'])).toBe(true);
    expect(prefersEasyPrompts(['warm_up', 'warm_up', 'in_between', 'in_between'])).toBe(false);
    expect(prefersEasyPrompts(['warm_up', null, 'outgoing'])).toBe(false);
    expect(prefersEasyPrompts([])).toBe(false);
  });
});

describe('nextDailyPrompt', () => {
  it('uses the generic list, skipping what the pod has seen', () => {
    const first = nextDailyPrompt(pod())!;
    expect(DAILY_PROMPTS).toContain(first);
    const second = nextDailyPrompt(pod({ posted: [{ body: first, createdAt: FORMED }] }))!;
    expect(DAILY_PROMPTS).toContain(second);
    expect(second).not.toBe(first);
  });

  it('uses the easy list for mostly warm_up pods', () => {
    const prompt = nextDailyPrompt(pod({ energies: ['warm_up', 'warm_up', 'in_between'] }));
    expect(EASY_DAILY_PROMPTS).toContain(prompt);
  });

  it('starts at different places for different pods', () => {
    const firsts = new Set(
      Array.from({ length: 30 }, (_, i) => nextDailyPrompt(pod({ id: `p${i}` }))),
    );
    expect(firsts.size).toBeGreaterThan(5);
  });

  it('is null once every prompt has been posted', () => {
    const posted = DAILY_PROMPTS.map((body) => ({ body, createdAt: FORMED }));
    expect(nextDailyPrompt(pod({ posted }))).toBeNull();
  });

  it('has no duplicate prompts in either list', () => {
    expect(new Set(DAILY_PROMPTS).size).toBe(DAILY_PROMPTS.length);
    expect(new Set(EASY_DAILY_PROMPTS).size).toBe(EASY_DAILY_PROMPTS.length);
    expect(DAILY_PROMPTS.length).toBeGreaterThanOrEqual(20);
  });
});

describe('dailyPromptFor over a whole pod', () => {
  it('posts one new prompt each day at 10am, Friday through the close day, with a job every 5 minutes', () => {
    const state = pod();
    const step = 5 * 60 * 1000;
    for (let t = FORMED.getTime(); t < CLOSES.getTime() + 2 * 86_400_000; t += step) {
      const now = new Date(t);
      const body = dailyPromptFor(state, now);
      if (body) state.posted.push({ body, createdAt: now });
    }
    expect(state.posted.map((p) => localDay(p.createdAt))).toEqual([
      '2026-12-25',
      '2026-12-26',
      '2026-12-27',
      '2026-12-28',
      '2026-12-29',
      '2026-12-30',
      '2026-12-31',
    ]);
    expect(state.posted.every((p) => p.createdAt.getUTCHours() === 18)).toBe(true);
    expect(new Set(state.posted.map((p) => p.body)).size).toBe(7);
  });
});
