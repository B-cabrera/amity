import { describe, expect, it } from 'vitest';
import {
  CATEGORY_INTROS,
  categoryPhrase,
  GENERIC_INTROS,
  INTEREST_INTROS,
  interestPhrase,
  introPromptFor,
} from './introPrompt.ts';
import { hashSeed, pickBySeed } from './seed.ts';

const fill = (templates: readonly string[], key: string, value: string) =>
  templates.map((t) => t.replace(`{${key}}`, value));

describe('interestPhrase', () => {
  it('lowercases the first word where natural', () => {
    expect(interestPhrase('Hiking')).toBe('hiking');
    expect(interestPhrase('Rock climbing')).toBe('rock climbing');
    expect(interestPhrase('Hip-hop')).toBe('hip-hop');
  });
  it('keeps acronyms, letter-led names and proper nouns', () => {
    expect(interestPhrase('AI')).toBe('AI');
    expect(interestPhrase('K-pop')).toBe('K-pop');
    expect(interestPhrase('3D printing')).toBe('3D printing');
    expect(interestPhrase('DJing')).toBe('DJing');
    expect(interestPhrase('Nintendo')).toBe('Nintendo');
    expect(interestPhrase('R&B / soul')).toBe('R&B / soul');
  });
  it('keeps later words as they are and drops a trailing parenthetical', () => {
    expect(interestPhrase('Supporting Black-owned businesses')).toBe(
      'supporting Black-owned businesses',
    );
    expect(interestPhrase('Soccer (watching)')).toBe('soccer');
    expect(interestPhrase('Card games (MTG, Pokémon)')).toBe('card games');
  });
});

describe('categoryPhrase', () => {
  it('lowercases title-case words but keeps acronyms', () => {
    expect(categoryPhrase('Outdoors')).toBe('outdoors');
    expect(categoryPhrase('Food & Drink')).toBe('food & drink');
    expect(categoryPhrase('Books, Film & TV')).toBe('books, film & TV');
  });
});

describe('introPromptFor', () => {
  it('asks interest pods about one of their shared interests', () => {
    const prompt = introPromptFor({
      seed: 'pod-1',
      overlap: 'interests',
      interests: ['Hiking', 'Board games'],
      categories: ['Outdoors'],
    });
    expect([
      ...fill(INTEREST_INTROS, 'interest', 'hiking'),
      ...fill(INTEREST_INTROS, 'interest', 'board games'),
    ]).toContain(prompt);
  });

  it('asks category-only pods about the category', () => {
    const prompt = introPromptFor({
      seed: 'pod-1',
      overlap: 'category',
      interests: [],
      categories: ['Food & Drink'],
    });
    expect(fill(CATEGORY_INTROS, 'category', 'food & drink')).toContain(prompt);
  });

  it('falls back to the category when an interest pod ends up sharing no interest', () => {
    const prompt = introPromptFor({
      seed: 'pod-1',
      overlap: 'interests',
      interests: [],
      categories: ['Outdoors'],
    });
    expect(fill(CATEGORY_INTROS, 'category', 'outdoors')).toContain(prompt);
  });

  it('gives wildcard pods a generic prompt even if they happen to share something', () => {
    const prompt = introPromptFor({
      seed: 'pod-1',
      overlap: 'none',
      interests: ['Hiking'],
      categories: ['Outdoors'],
    });
    expect(GENERIC_INTROS).toContain(prompt);
  });

  it('gives a generic prompt when nothing is shared', () => {
    expect(GENERIC_INTROS).toContain(
      introPromptFor({ seed: 'pod-1', overlap: 'interests', interests: [], categories: [] }),
    );
  });

  it('is stable for a pod and varies across pods', () => {
    const input = (seed: string) => ({
      seed,
      overlap: 'interests' as const,
      interests: ['Hiking', 'Coffee', 'Chess'],
      categories: [],
    });
    expect(introPromptFor(input('pod-1'))).toBe(introPromptFor(input('pod-1')));
    const prompts = new Set(Array.from({ length: 40 }, (_, i) => introPromptFor(input(`p${i}`))));
    expect(prompts.size).toBeGreaterThan(4);
  });
});

describe('pickBySeed', () => {
  it('is deterministic and in range', () => {
    expect(hashSeed('abc')).toBe(hashSeed('abc'));
    expect(hashSeed('abc')).not.toBe(hashSeed('abd'));
    expect(['x', 'y', 'z']).toContain(pickBySeed(['x', 'y', 'z'], 'seed'));
  });
  it('throws on an empty list', () => {
    expect(() => pickBySeed([], 'seed')).toThrow();
  });
});
