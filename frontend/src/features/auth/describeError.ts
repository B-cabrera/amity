import { ApiError } from '@/api/ApiError';

export function describeError(error: unknown) {
  if (!error) return null;
  return error instanceof ApiError ? error.message : 'Something went wrong. Please try again.';
}
