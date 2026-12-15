import type { ProfileResponse } from '@amity/validation';

import { useProfileQuery } from '@/api/profile';
import { useAuth, type AuthStatus } from './AuthProvider';

export type SessionRoute = 'loading' | 'error' | 'public' | 'onboarding' | 'app';

export function sessionRouteFor(
  status: AuthStatus,
  profile: { data?: ProfileResponse; isError: boolean },
): SessionRoute {
  if (status === 'loading') return 'loading';
  if (status === 'signedOut') return 'public';
  // a failed background refetch keeps the last profile, which is still good enough to route on
  if (profile.data) return profile.data.profileComplete ? 'app' : 'onboarding';
  return profile.isError ? 'error' : 'loading';
}

/** Where the signed-in state and profile say the user belongs. */
export function useSessionRoute() {
  const { status } = useAuth();
  const profile = useProfileQuery({ enabled: status === 'signedIn' });

  return { route: sessionRouteFor(status, profile), profile };
}
