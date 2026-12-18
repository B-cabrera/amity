import type { ProfileResponse } from '@amity/validation';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/api/profile', () => ({ useProfileQuery: vi.fn() }));
vi.mock('./AuthProvider', () => ({ useAuth: vi.fn() }));

const { sessionRouteFor } = await import('./useSessionRoute');

const profile = (profileComplete: boolean): ProfileResponse => ({
  id: 'u1',
  firstName: profileComplete ? 'Sam' : null,
  bio: null,
  avatar: null,
  birthdate: null,
  gender: null,
  genderSelfDescribed: null,
  interests: [],
  energy: null,
  traits: [],
  location: null,
  onboardingStep: profileComplete ? null : 'about',
  profileComplete,
});

describe('sessionRouteFor', () => {
  it('waits while the stored session is read', () => {
    expect(sessionRouteFor('loading', { isError: false })).toBe('loading');
  });

  it('sends signed-out users to the public screens whatever the cached profile says', () => {
    expect(sessionRouteFor('signedOut', { data: profile(true), isError: false })).toBe('public');
  });

  it('waits for the first profile load', () => {
    expect(sessionRouteFor('signedIn', { isError: false })).toBe('loading');
  });

  it('routes on whether the profile is complete', () => {
    expect(sessionRouteFor('signedIn', { data: profile(false), isError: false })).toBe(
      'onboarding',
    );
    expect(sessionRouteFor('signedIn', { data: profile(true), isError: false })).toBe('app');
  });

  it('shows the error screen only when there is no profile at all', () => {
    expect(sessionRouteFor('signedIn', { isError: true })).toBe('error');
  });

  it('keeps routing on the last profile when a background refetch fails', () => {
    expect(sessionRouteFor('signedIn', { data: profile(true), isError: true })).toBe('app');
    expect(sessionRouteFor('signedIn', { data: profile(false), isError: true })).toBe('onboarding');
  });
});
