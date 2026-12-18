import { api } from '@amity/validation';
import { useQuery } from '@tanstack/react-query';
import { call } from './client';
import { queryKeys } from './queryKeys';

// interests and traits only change with a deploy, so one fetch per session is plenty
const CATALOG_STALE_MS = 24 * 60 * 60 * 1000;

export const useCatalogQuery = () =>
  useQuery({
    queryKey: queryKeys.catalog,
    queryFn: () => call(api.catalog.get),
    staleTime: CATALOG_STALE_MS,
    gcTime: CATALOG_STALE_MS,
  });
