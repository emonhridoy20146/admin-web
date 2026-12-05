import { useMemo } from 'react';
import type { MapMarker } from '@/shared/map/map-view';
import { placeDetail, placeLook } from '@/features/places';
import { usePlaces } from '../api/hooks';

/**
 * The places as small square markers for another Microfinance map (members, live staff). Names show when zoomed in,
 * like the Howlader maps. `prefix` keeps their ids apart from the map's own markers.
 */
export function usePlaceMarkers(opts: { on: boolean; zoom?: number | null; prefix?: string }): MapMarker[] {
  const res = usePlaces();
  const items = res.data?.items;
  const detail = placeDetail(opts.zoom);
  return useMemo(() => {
    if (!opts.on || !items || detail === 'none') return [];
    return items.map((p) => {
      const look = placeLook({ icon: p.icon as never, pendingMove: null as never });
      return { id: `${opts.prefix ?? 'pl:'}${p.id}`, lat: p.location.lat, lng: p.location.lng, token: look.fill, title: p.name, label: detail === 'label' ? p.name : undefined, tile: look, passive: true, z: 1 } satisfies MapMarker;
    });
  }, [items, detail, opts.on, opts.prefix]);
}
