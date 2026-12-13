import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, unwrap } from '@/shared/api/client';
import { MAP_CONFIG_KEY } from '@/shared/map/use-tiles';
import type { MapProviderId } from '../model/maps';

/** What each client draws now (contract 1.95.0): the owner's choice, or OSM with the reason. */
export function useMapConfigOf(client: 'web' | 'app') {
  return useQuery({
    queryKey: ['maps', 'config', client],
    queryFn: () => unwrap(api.GET('/maps/config', { params: { query: { client } } })),
    staleTime: 30_000,
    retry: false,
  });
}

/** POST /maps/test-key (settings.manage): loads one tile with the key typed (or the saved one); the key never comes back. */
export function useTestMapKey() {
  return useMutation({
    mutationFn: (body: { provider: MapProviderId; key?: string; url?: string }) => unwrap(api.POST('/maps/test-key', { body })),
  });
}

/** After a save: every map on the page (and the preview) reads the new choice. */
export function useRefreshMaps() {
  const qc = useQueryClient();
  return () => {
    void qc.invalidateQueries({ queryKey: ['maps', 'config'] });
    void qc.invalidateQueries({ queryKey: [...MAP_CONFIG_KEY] });
  };
}
