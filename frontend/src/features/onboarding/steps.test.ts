import { ONBOARDING_STEPS } from '@amity/validation';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const router = vi.hoisted(() => ({ canGoBack: vi.fn(), back: vi.fn(), replace: vi.fn() }));
vi.mock('expo-router', () => ({ router }));

const { backToStep, resumeRoute, STEP_ROUTES, stepNumber, TOTAL_STEPS } = await import('./steps');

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

describe('backToStep', () => {
  beforeEach(() => vi.clearAllMocks());

  it('goes back when there is history', () => {
    router.canGoBack.mockReturnValue(true);
    backToStep('photo');
    expect(router.back).toHaveBeenCalled();
    expect(router.replace).not.toHaveBeenCalled();
  });

  it('opens the step when onboarding resumed past it', () => {
    router.canGoBack.mockReturnValue(false);
    backToStep('photo');
    expect(router.replace).toHaveBeenCalledWith('/photo');
    expect(router.back).not.toHaveBeenCalled();
  });
});
