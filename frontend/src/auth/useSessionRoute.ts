import { useProfileQuery } from '@/api/profile';
import { useAuth } from './AuthProvider';

export type SessionRoute = 'loading' | 'error' | 'public' | 'onboarding' | 'app';

/** Where the signed-in state and profile say the user belongs. */
export function useSessionRoute() {
  const { status } = useAuth();
  const profile = useProfileQuery({ enabled: status === 'signedIn' });

  const route: SessionRoute = (() => {
    if (status === 'loading') return 'loading';
    if (status === 'signedOut') return 'public';
    if (profile.isPending) return 'loading';
    if (profile.isError) return 'error';
    return profile.data.profileComplete ? 'app' : 'onboarding';
  })();

  return { route, profile };
}
