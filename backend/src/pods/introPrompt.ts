import type { Overlap } from '../matching/types.ts';
import { pickBySeed } from './seed.ts';

/** What a new pod's members answer before the chat unlocks. */
export type IntroPromptInput = {
  /** Makes the choice stable; the pod id. */
  seed: string;
  /** What the pass that formed the pod required members to share. */
  overlap: Overlap['kind'];
  /** Display names of interests every member picked. */
  interests: string[];
  /** Display names of categories every member has an interest in. */
  categories: string[];
};

export const INTEREST_INTROS = [
  'What got you into {interest}?',
  "What's your best {interest} story?",
  'How did {interest} become your thing?',
  "What's one {interest} tip you'd give a beginner?",
] as const;

export const CATEGORY_INTROS = [
  "What's your go-to {category} thing?",
  "What's one {category} thing you'd love to try next?",
  "What's your favorite {category} memory?",
] as const;

export const GENERIC_INTROS = [
  "What's something you're excited about lately?",
  "What's the best thing you did last weekend?",
  "What's a small thing that always makes your day?",
  "What's something you've been wanting to try?",
] as const;

/** Names whose capital letter stays mid-sentence. */
const PROPER_NAMES = new Set(['Nintendo']);

/** "Hiking" → "hiking"; "AI", "K-pop" and "Nintendo" keep their capitals. */
function lowerWord(word: string): string {
  if (PROPER_NAMES.has(word) || !/^[A-Z][a-z]/.test(word)) return word;
  return word[0].toLowerCase() + word.slice(1);
}

/**
 * An interest name as it reads mid-sentence: the first word lowercased where natural and any
 * trailing "(…)" dropped ("Soccer (watching)" → "soccer"). Later words keep their case
 * ("Supporting Black-owned businesses").
 */
export function interestPhrase(name: string): string {
  const [first, ...rest] = name.replace(/\s*\(.*\)\s*$/, '').split(' ');
  return [lowerWord(first), ...rest].join(' ');
}

/** A title-case category name mid-sentence: "Books, Film & TV" → "books, film & TV". */
export function categoryPhrase(name: string): string {
  return name.split(' ').map(lowerWord).join(' ');
}

/**
 * Pods that share interests answer about one of them; pods that share only a category answer about
 * it; wildcard pods, and pods with nothing shared, get a generic prompt. Chosen from the seed, so
 * the same pod always gets the same prompt.
 */
export function introPromptFor({ seed, overlap, interests, categories }: IntroPromptInput): string {
  if (overlap === 'interests' && interests.length > 0) {
    const interest = interestPhrase(pickBySeed(interests, `${seed}:interest`));
    return pickBySeed(INTEREST_INTROS, `${seed}:template`).replace('{interest}', interest);
  }
  if (overlap !== 'none' && categories.length > 0) {
    const category = categoryPhrase(pickBySeed(categories, `${seed}:category`));
    return pickBySeed(CATEGORY_INTROS, `${seed}:template`).replace('{category}', category);
  }
  return pickBySeed(GENERIC_INTROS, `${seed}:template`);
}
