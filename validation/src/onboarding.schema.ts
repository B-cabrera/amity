import { z } from 'zod';
import { NEIGHBORHOODS } from './neighborhoods.ts';
import { ENERGY_LEVELS, GENDERS } from './profile.enums.ts';
import { bioSchema, firstNameSchema } from './user.schema.ts';

/** In the order the app asks for them. */
export const ONBOARDING_STEPS = ['photo', 'about', 'interests', 'traits', 'location'] as const;
export type OnboardingStep = (typeof ONBOARDING_STEPS)[number];

export const MIN_AGE = 18;
export const MAX_AGE = 100;
export const GENDER_SELF_DESCRIBED_MAX = 40;
export const INTERESTS_MIN = 3;
export const INTERESTS_MAX = 10;
/** Below this many picks the app suggests adding more; it isn't enforced. */
export const INTERESTS_SUGGESTED = 5;
export const STYLE_TRAITS_MIN = 1;
export const STYLE_TRAITS_MAX = 3;
export const WAITLIST_CITY_MAX = 60;

/** Whole years between an ISO date (YYYY-MM-DD) and today's calendar date. */
export function ageOn(birthdate: string, today: Date): number {
  const [year, month, day] = birthdate.split('-').map(Number);
  const hadBirthday =
    today.getMonth() + 1 > month || (today.getMonth() + 1 === month && today.getDate() >= day);
  return today.getFullYear() - year - (hadBirthday ? 0 : 1);
}

const birthdateSchema = z.iso
  .date({ error: 'Enter your birthday.' })
  .refine((value) => ageOn(value, new Date()) >= MIN_AGE, {
    message: `You must be ${MIN_AGE} or older to use Amity.`,
  })
  .refine((value) => ageOn(value, new Date()) <= MAX_AGE, {
    message: 'Check your birthday and try again.',
  });

export const saveAboutSchema = z.object({
  firstName: firstNameSchema,
  birthdate: birthdateSchema,
  gender: z.enum(GENDERS, { error: 'Choose a gender.' }),
  /** Shown instead of `gender` if set; `gender` is still the group the user is matched as. */
  genderSelfDescribed: z
    .string()
    .trim()
    .max(GENDER_SELF_DESCRIBED_MAX, `Keep it to ${GENDER_SELF_DESCRIBED_MAX} characters.`)
    .optional(),
  bio: bioSchema.optional(),
});
export type SaveAboutRequest = z.input<typeof saveAboutSchema>;

const slugList = (min: number, max: number, noun: string) =>
  z
    .array(z.string().min(1))
    .min(min, `Pick at least ${min} ${noun}.`)
    .max(max, `Pick up to ${max} ${noun}.`)
    .refine((slugs) => new Set(slugs).size === slugs.length, `Each pick can only appear once.`);

export const saveInterestsSchema = z.object({
  interests: slugList(INTERESTS_MIN, INTERESTS_MAX, 'interests'),
});
export type SaveInterestsRequest = z.input<typeof saveInterestsSchema>;

export const saveTraitsSchema = z.object({
  energy: z.enum(ENERGY_LEVELS, { error: 'Choose one.' }),
  traits: slugList(STYLE_TRAITS_MIN, STYLE_TRAITS_MAX, 'traits'),
});
export type SaveTraitsRequest = z.input<typeof saveTraitsSchema>;

const neighborhoodSlugs = NEIGHBORHOODS.map((n) => n.slug) as [string, ...string[]];

export const saveLocationSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('neighborhood'),
    neighborhood: z.enum(neighborhoodSlugs, { error: 'Choose your neighborhood.' }),
  }),
  z.object({
    kind: z.literal('waitlist'),
    city: z
      .string({ error: 'Enter your city.' })
      .trim()
      .min(1, 'Enter your city.')
      .max(WAITLIST_CITY_MAX, `Keep it to ${WAITLIST_CITY_MAX} characters.`),
  }),
]);
export type SaveLocationRequest = z.input<typeof saveLocationSchema>;
export type Location = z.output<typeof saveLocationSchema>;

export type CatalogItem = { slug: string; name: string };

export type CatalogResponse = {
  /** Interests within each category come most popular first. */
  categories: (CatalogItem & { emoji: string; interests: CatalogItem[] })[];
  traits: CatalogItem[];
};
