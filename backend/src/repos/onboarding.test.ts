import { describe, expect, it } from 'vitest';
import { onboardingStepFor, type OnboardingProgress } from './onboarding.ts';

const done: OnboardingProgress = {
  avatarPath: 'u/avatar/x.jpg',
  firstName: 'Sam',
  birthdate: '1995-06-01',
  gender: 'woman',
  interestCount: 3,
  energy: 'in_between',
  traitCount: 1,
  neighborhood: 'ballard',
  waitlistCity: null,
  profileCompletedAt: null,
};

describe('onboardingStepFor', () => {
  it('is null once the profile is complete, whatever is missing', () => {
    expect(
      onboardingStepFor({
        ...done,
        birthdate: null,
        interestCount: 0,
        profileCompletedAt: new Date(),
      }),
    ).toBeNull();
  });

  it.each([
    ['photo', { avatarPath: null, firstName: null }],
    ['about', { firstName: null }],
    ['about', { birthdate: null }],
    ['about', { gender: null }],
    ['interests', { interestCount: 2, energy: null }],
    ['traits', { energy: null }],
    ['traits', { traitCount: 0 }],
  ] as const)('goes to %s first when %o', (step, missing) => {
    expect(onboardingStepFor({ ...done, ...missing })).toBe(step);
  });

  it('stays on location until the location step completes the profile', () => {
    expect(onboardingStepFor({ ...done, neighborhood: null })).toBe('location');
    expect(onboardingStepFor(done)).toBe('location');
  });
});
