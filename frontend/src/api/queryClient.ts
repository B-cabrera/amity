import { QueryClient } from '@tanstack/react-query';
import { isTransient } from './ApiError';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: (failureCount, error) => failureCount < 2 && isTransient(error) },
    mutations: { retry: false },
  },
});
