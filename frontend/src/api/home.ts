import { api } from '@amity/validation';
import { useQuery } from '@tanstack/react-query';
import { call } from './client';
import { queryKeys } from './queryKeys';

/** The current pod (with its members), the next drop time and whether the last drop missed the caller. */
export const useHomeQuery = () =>
  useQuery({
    queryKey: queryKeys.me.home,
    queryFn: () => call(api.me.getHome),
  });
