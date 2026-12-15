import { Redirect } from 'expo-router';

import { useSessionRoute } from '@/auth/useSessionRoute';

const HOME = {
  public: '/welcome',
  onboarding: '/complete-profile',
  app: '/home',
} as const;

export default function Index() {
  const { route } = useSessionRoute();

  if (route === 'loading' || route === 'error') return null;

  return <Redirect href={HOME[route]} />;
}
