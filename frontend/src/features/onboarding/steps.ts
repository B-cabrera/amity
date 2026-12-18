import { ONBOARDING_STEPS, type OnboardingStep } from '@amity/validation';
import { router } from 'expo-router';

export const STEP_ROUTES = {
  photo: '/photo',
  about: '/about',
  interests: '/interests',
  traits: '/traits',
  location: '/location',
} as const satisfies Record<OnboardingStep, `/${string}`>;

export const TOTAL_STEPS = ONBOARDING_STEPS.length;

export const stepNumber = (step: OnboardingStep) => ONBOARDING_STEPS.indexOf(step) + 1;

/** Where onboarding resumes for a profile that isn't complete. */
export const resumeRoute = (step: OnboardingStep | null) => STEP_ROUTES[step ?? 'photo'];

/** Back to an earlier step, even when onboarding resumed past it and it isn't in the history. */
export function backToStep(step: OnboardingStep) {
  if (router.canGoBack()) router.back();
  else router.replace(STEP_ROUTES[step]);
}
