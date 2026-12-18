import { INTERESTS_MIN, STYLE_TRAITS_MIN, type OnboardingStep } from '@amity/validation';

export type OnboardingProgress = {
  avatarPath: string | null;
  firstName: string | null;
  birthdate: string | null;
  gender: string | null;
  interestCount: number;
  energy: string | null;
  traitCount: number;
  neighborhood: string | null;
  waitlistCity: string | null;
  profileCompletedAt: Date | null;
};

/** The first step still to do, or null once the profile is complete. */
export function onboardingStepFor(progress: OnboardingProgress): OnboardingStep | null {
  if (progress.profileCompletedAt) return null;
  if (!progress.avatarPath) return 'photo';
  if (!progress.firstName || !progress.birthdate || !progress.gender) return 'about';
  if (progress.interestCount < INTERESTS_MIN) return 'interests';
  if (!progress.energy || progress.traitCount < STYLE_TRAITS_MIN) return 'traits';
  return 'location';
}
