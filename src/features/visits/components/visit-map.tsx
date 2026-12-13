'use client';
import { useMemo } from 'react';
import Link from 'next/link';
import { useTranslation } from 'react-i18next';
import { Maximize2 } from 'lucide-react';
import { useGate } from '@/shared/feature/useGate';
import { formatNumber, pickText } from '@/shared/lib/format';
import { useUi } from '@/shared/lib/ui-store';
import { MapView, type MapMarker } from '@/shared/map/map-view';
import type { Visit } from '../api/visits';
import { bigMapHref, geoState, visitPlace, type GeoState } from '../model/visit';

const POINT_TOKEN: Record<GeoState, string> = { ok: '--success-fg', far: '--warning-fg', nopin: '--fg-secondary', uncertain: '--warning-fg', mock: '--st-mock-fg', none: '--fg-secondary' };

/**
 * FR-VIS-007: where the staff member was when they recorded the visit, next to the customer's pin, with the distance
 * between them as text (the map is a visual aid; the same facts are in the drawer as text) and a link to the big map.
 */
export function VisitMap({ visit }: { visit: Visit }) {
  const { t } = useTranslation('visits');
  const locale = useUi((s) => s.locale);
  const gate = useGate();
  const place = useMemo(() => visitPlace(visit), [visit]);
  const markers = useMemo<MapMarker[]>(() => {
    if (!place) return [];
    const name = pickText(visit.customer?.name, locale);
    return [
      ...(place.pin ? [{ id: 'pin', ...place.pin, token: '--fg-secondary', title: t('map.pin', { name }), hollow: true, strong: true, passive: true }] : []),
      ...(place.point ? [{ id: 'visit', ...place.point, token: POINT_TOKEN[geoState(visit)], title: t('map.point', { name: visit.user?.name ?? '' }), strong: true, z: 1, passive: true }] : []),
    ];
  }, [place, visit, locale, t]);
  if (!place) return null;
  const href = bigMapHref(visit, place, {
    routes: gate.flag('module.location') && gate.can('location.history.view'),
    customerMap: gate.flag('module.customers') && gate.can('customer.view'),
  });
  const center = place.point ?? place.pin!;
  return (
    <section aria-labelledby="visit-map-title" data-testid="visit-map">
      <h3 id="visit-map-title" className="mb-2 text-sm font-semibold text-fg-secondary">{t('map.title')}</h3>
      <div className="h-56 overflow-hidden rounded-md border border-line">
        <MapView
          key={`${visit.id}`}
          label={t('map.label', { name: pickText(visit.customer?.name, locale) })}
          center={center}
          zoom={17}
          initialBounds={place.point && place.pin ? place.fit : null}
          markers={markers}
          lines={place.point && place.pin ? [[place.point, place.pin]] : undefined}
          className="h-full min-h-0 w-full rounded-none border-0"
        />
      </div>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-fg-secondary" data-testid="visit-map-caption">
          {place.point && place.pin && place.distanceM != null
            ? t('map.distance', { n: formatNumber(place.distanceM) })
            : !place.point
              ? t('map.noPoint')
              : t('map.noPin')}
        </p>
        {href && (
          <Link href={href} className="inline-flex min-h-11 items-center gap-1.5 rounded-sm px-2 text-sm font-medium text-primary hover:bg-surface-hover sm:min-h-9">
            <Maximize2 className="size-4" aria-hidden />
            {t('map.open')}
          </Link>
        )}
      </div>
      <ul className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-fg-tertiary" aria-label={t('map.legend')}>
        {place.point && (
          <li className="inline-flex items-center gap-1.5">
            <span className="size-2.5 rounded-full" style={{ background: `var(${POINT_TOKEN[geoState(visit)]})` }} aria-hidden />
            {t('map.legendPoint')}
          </li>
        )}
        {place.pin && (
          <li className="inline-flex items-center gap-1.5">
            <span className="size-2.5 rounded-full border-2 border-fg-secondary" aria-hidden />
            {t('map.legendPin')}
          </li>
        )}
      </ul>
    </section>
  );
}
