import { useQuery } from '@tanstack/react-query';
import { api, unwrap } from '@/shared/api/client';
import { isApiError } from '@/shared/api/problem';

/** Tile layer config from field-api `/meta/app-config` (03 §map): switching provider needs no rebuild. */
export function useTileProvider(enabled = true) {
  return useQuery({
    queryKey: ['meta', 'app-config'],
    queryFn: () => unwrap(api.GET('/meta/app-config')),
    staleTime: 60 * 60_000,
    select: (d) => d.tileProvider ?? null,
    enabled,
  });
}

export const MAP_CONFIG_KEY = ['maps', 'config', 'web'] as const;

/**
 * The map the owner chose for the admin panel (contract 1.95.0 `GET /maps/config?client=web`, FR-SET-005). A field-api
 * that does not have it yet answers 404: the panel then uses `/meta/app-config` as before (and OpenStreetMap when
 * that has nothing), so an older server keeps working.
 */
export function useMapConfig() {
  const q = useQuery({
    queryKey: MAP_CONFIG_KEY,
    queryFn: () => unwrap(api.GET('/maps/config', { params: { query: { client: 'web' } } })),
    staleTime: 10 * 60_000,
    // a 404 means "older server", not a failure worth retrying
    retry: (n, e) => !(isApiError(e) && e.status === 404) && n < 2,
  });
  const older = q.isError && isApiError(q.error) && q.error.status === 404;
  const legacy = useTileProvider(older);
  return { config: q, older, legacy };
}
