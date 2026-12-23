import { describe, expect, it } from 'vitest';
import { introDeadlineFor, podEnding, revealEligible, type PodForEnding } from './rules.ts';

const FORMED = new Date('2026-12-25T03:00:00Z');
const CLOSES = new Date('2027-01-01T02:00:00Z');
const DEADLINE = introDeadlineFor(FORMED, CLOSES);
const POSTED = new Date('2026-12-25T04:00:00Z');
const LEFT = new Date('2026-12-26T00:00:00Z');

const member = (introPosted: boolean, left = false) => ({
  introPostedAt: introPosted ? POSTED : null,
  leftAt: left ? LEFT : null,
});

const pod = (members: PodForEnding['members']): PodForEnding => ({
  introDeadline: DEADLINE,
  closesAt: CLOSES,
  members,
});

const beforeDeadline = new Date(DEADLINE.getTime() - 1);

describe('introDeadlineFor', () => {
  it('is 48 hours after the pod formed', () => {
    expect(DEADLINE.toISOString()).toBe('2026-12-27T03:00:00.000Z');
  });

  it('is the close time when the pod closes within 48 hours', () => {
    const closesSoon = new Date('2026-12-26T19:00:00Z');
    expect(introDeadlineFor(FORMED, closesSoon)).toEqual(closesSoon);
  });
});

describe('podEnding', () => {
  it('leaves a healthy pod alone', () => {
    expect(podEnding(pod([member(true), member(true), member(false)]), DEADLINE)).toBeNull();
  });

  it('waits for the intro deadline before dissolving for few intros', () => {
    const quiet = pod([member(true), member(false), member(false)]);
    expect(podEnding(quiet, beforeDeadline)).toBeNull();
    expect(podEnding(quiet, DEADLINE)).toEqual({ status: 'dissolved', reason: 'few_intros' });
  });

  it('does not count intros from members who left', () => {
    const p = pod([member(true), member(true, true), member(false), member(false)]);
    expect(podEnding(p, DEADLINE)).toEqual({ status: 'dissolved', reason: 'few_intros' });
  });

  it('dissolves as soon as fewer than 3 members remain, before any deadline', () => {
    const p = pod([member(true), member(true), member(true, true)]);
    expect(podEnding(p, FORMED)).toEqual({ status: 'dissolved', reason: 'too_few_members' });
  });

  it('keeps a pod with exactly 3 members left', () => {
    const p = pod([member(true), member(true), member(false), member(true, true)]);
    expect(podEnding(p, DEADLINE)).toBeNull();
  });

  it('closes at its close time', () => {
    const p = pod([member(true), member(true), member(true)]);
    expect(podEnding(p, new Date(CLOSES.getTime() - 1))).toBeNull();
    expect(podEnding(p, CLOSES)).toEqual({ status: 'closed' });
  });

  it('reports dissolving over closing when both apply', () => {
    expect(podEnding(pod([member(true), member(false), member(false)]), CLOSES)).toEqual({
      status: 'dissolved',
      reason: 'few_intros',
    });
    expect(podEnding(pod([member(true), member(true)]), CLOSES)).toEqual({
      status: 'dissolved',
      reason: 'too_few_members',
    });
  });
});

describe('revealEligible', () => {
  it('is the members who posted an intro and stayed', () => {
    expect(
      revealEligible([
        { userId: 'a', ...member(true) },
        { userId: 'b', ...member(false) },
        { userId: 'c', ...member(true, true) },
        { userId: 'd', ...member(true) },
      ]),
    ).toEqual(['a', 'd']);
  });
});
