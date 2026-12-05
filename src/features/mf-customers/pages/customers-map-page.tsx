'use client';
import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslation } from 'react-i18next';
import { MfPage } from '@/features/mf-session';
import { PageHeader } from '@/shared/ui/page';
import { ErrorBanner, Skeleton } from '@/shared/ui/feedback';
import { boundsOf } from '@/shared/map/geo';
import { MapView, type MapMarker, type MapViewState } from '@/shared/map/map-view';
import { usePlaceMarkers } from '@/features/mf-places';
import { formatMoney } from '@/shared/lib/format';
import { useCustomerMap } from '../api/hooks';
import { PayBadge } from '../components/pay-badge';

/** Colour by pay state; the legend below says the same in words (never colour alone). */
const TOKEN: Record<string, string> = { bad: '--st-overdue-fg', missedMany: '--st-overdue-fg', missedOne: '--st-due-today-fg', dueToday: '--st-promised-fg', onTrack: '--st-current-fg', paidOff: '--st-paid-fg' };
const STATES = ['bad', 'missedMany', 'missedOne', 'dueToday', 'onTrack', 'paidOff'] as const;
const CENTER = { lat: 22.35, lng: 90.35 };

export function CustomersMapPage() {
  return <MfPage permission="mf.customer.view" flag="mf.module.customers"><Inner /></MfPage>;
}

function Inner() {
  const { t } = useTranslation('mf-customers');
  const router = useRouter();
  const res = useCustomerMap();
  const [view, setView] = useState<MapViewState | null>(null);
  const [showPlaces, setShowPlaces] = useState(true);
  const places = usePlaceMarkers({ on: showPlaces, zoom: view?.zoom });
  const pins = useMemo(() => res.data?.pins ?? [], [res.data]);
  const markers: MapMarker[] = useMemo(
    () => pins.map((p) => ({ id: p.id, lat: p.point.lat, lng: p.point.lng, token: TOKEN[p.payState] ?? '--fg-secondary', title: `${p.name} · ${formatMoney(p.outstandingPoisha)}`, z: p.payState === 'bad' ? 3 : p.payState === 'missedMany' ? 2 : 1 })),
    [pins],
  );
  const fit = useMemo(() => boundsOf(pins.map((p) => p.point), 0.01), [pins]);
  return (
    <>
      <PageHeader title={t('map.title')}><span>{t('map.subtitle', { n: pins.length })}</span></PageHeader>
      {res.error ? <ErrorBanner error={res.error} onRetry={() => res.refetch()} /> : null}
      {res.isLoading ? <Skeleton className="h-96 w-full" /> : (
        <>
          <div className="h-[60vh] min-h-80 overflow-hidden rounded-md border border-line shadow-e1">
            <MapView label={t('map.title')} center={CENTER} zoom={11} markers={[...places, ...markers]} fit={fit} onView={setView} onMarkerClick={(id) => router.push(`/mf/customers/view/?id=${id}`)} className="h-full" />
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <ul className="flex flex-wrap gap-2" aria-label={t('map.legend')}>{STATES.map((s) => <li key={s}><PayBadge state={s} /></li>)}</ul>
            <label className="ms-auto flex min-h-9 items-center gap-2 text-sm text-fg-secondary"><input type="checkbox" checked={showPlaces} onChange={(e) => setShowPlaces(e.target.checked)} />{t('map.showPlaces')}<span className="text-xs text-fg-tertiary">· {t('map.placesHint')}</span></label>
          </div>
          {pins.length ? null : <p className="mt-3 text-sm text-fg-tertiary">{t('map.empty')}</p>}
        </>
      )}
    </>
  );
}
