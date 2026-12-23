import { focusManager, QueryClient } from '@tanstack/react-query';
import { AppState } from 'react-native';
import { isTransient } from './ApiError';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: (failureCount, error) => failureCount < 2 && isTransient(error) },
    mutations: { retry: false },
  },
});

// React Native has no window focus, so coming back to the foreground counts as focus: stale
// queries on screen (home's pod, for one) refetch, since the pod may have ended in the meantime
focusManager.setEventListener((setFocused) => {
  const subscription = AppState.addEventListener('change', (state) =>
    setFocused(state === 'active'),
  );
  return () => subscription.remove();
});
