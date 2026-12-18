import { ONBOARDING_STEPS } from '@amity/validation';
import { describe, expect, it } from 'vitest';

import { resumeRoute, STEP_ROUTES, stepNumber, TOTAL_STEPS } from './steps';

describe('onboarding steps', () => {
  it('numbers the steps in the order the app asks for them', () => {
    expect(ONBOARDING_STEPS.map(stepNumber)).toEqual([1, 2, 3, 4, 5]);
    expect(TOTAL_STEPS).toBe(5);
  });

  it('gives every step its own route', () => {
    expect(new Set(Object.values(STEP_ROUTES)).size).toBe(ONBOARDING_STEPS.length);
  });

  it('resumes at the step the server reports', () => {
    expect(resumeRoute('interests')).toBe('/interests');
  });

  it('starts at the photo when the step is unknown', () => {
    expect(resumeRoute(null)).toBe('/photo');
  });
});
