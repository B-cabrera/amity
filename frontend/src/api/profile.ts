import { api } from '@amity/validation';
import { useQuery } from '@tanstack/react-query';
import { call } from './client';
import { queryKeys } from './queryKeys';

export const useProfileQuery = ({ enabled = true }: { enabled?: boolean } = {}) =>
  useQuery({
    queryKey: queryKeys.me.profile,
    queryFn: () => call(api.me.getProfile),
    enabled,
  });
