import { INTERESTS_MAX } from '@amity/validation';
import { describe, expect, it } from 'vitest';
import {
  availablePicks,
  canContinueInterests,
  canContinueTraits,
  INTERESTS_NUDGE,
  INTERESTS_PREVIEW,
  interestsNudge,
  isPickDisabled,
  togglePick,
  visibleInterests,
} from './picks';

const slugs = (n: number) => Array.from({ length: n }, (_, i) => `s${i}`);

describe('togglePick', () => {
  it('adds an unpicked slug and removes a picked one', () => {
    expect(togglePick(['a'], 'b', 3)).toEqual(['a', 'b']);
    expect(togglePick(['a', 'b'], 'a', 3)).toEqual(['b']);
  });

  it('adds nothing once the max is reached, but still removes', () => {
    const full = slugs(INTERESTS_MAX);
    expect(togglePick(full, 'extra', INTERESTS_MAX)).toEqual(full);
    expect(togglePick(full, 's0', INTERESTS_MAX)).toHaveLength(INTERESTS_MAX - 1);
  });
});

describe('isPickDisabled', () => {
  it('disables only unpicked choices at the max', () => {
    expect(isPickDisabled(['a', 'b'], 'c', 3)).toBe(false);
    expect(isPickDisabled(['a', 'b', 'c'], 'd', 3)).toBe(true);
    expect(isPickDisabled(['a', 'b', 'c'], 'a', 3)).toBe(false);
  });
});

describe('availablePicks', () => {
  it('drops picks the catalog no longer offers, keeping order', () => {
    expect(availablePicks(['b', 'gone', 'a'], ['a', 'b', 'c'])).toEqual(['b', 'a']);
  });
});

describe('visibleInterests', () => {
  const items = slugs(INTERESTS_PREVIEW + 4).map((slug) => ({ slug, name: slug }));

  it('shows the first few when collapsed and all when expanded', () => {
    expect(visibleInterests(items, [], false)).toHaveLength(INTERESTS_PREVIEW);
    expect(visibleInterests(items, [], true)).toHaveLength(items.length);
  });

  it('keeps picks from further down visible when collapsed', () => {
    const last = items[items.length - 1].slug;
    const shown = visibleInterests(items, [last], false).map((i) => i.slug);
    expect(shown).toHaveLength(INTERESTS_PREVIEW + 1);
    expect(shown.at(-1)).toBe(last);
  });
});

describe('interests rules', () => {
  it('nudges below 5 picks only', () => {
    expect(interestsNudge(0)).toBe(INTERESTS_NUDGE);
    expect(interestsNudge(4)).toBe(INTERESTS_NUDGE);
    expect(interestsNudge(5)).toBeNull();
  });

  it('allows continuing from 3 to 10 picks', () => {
    expect([2, 3, 4, 10, 11].map(canContinueInterests)).toEqual([false, true, true, true, false]);
  });
});

describe('canContinueTraits', () => {
  it('needs an energy and 1 to 3 style traits', () => {
    expect(canContinueTraits(null, 2)).toBe(false);
    expect(canContinueTraits('outgoing', 0)).toBe(false);
    expect(canContinueTraits('outgoing', 1)).toBe(true);
    expect(canContinueTraits('warm_up', 3)).toBe(true);
    expect(canContinueTraits('warm_up', 4)).toBe(false);
  });
});
