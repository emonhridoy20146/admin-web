'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTranslation } from 'react-i18next';
import { List } from 'lucide-react';
import { MfPage } from '@/features/mf-session';
import { useMfSession } from '@/shared/auth/mf-session';
import { usePlaceMarkers } from '@/features/mf-places';
import { cn } from '@/shared/lib/cn';
import { useUi } from '@/shared/lib/ui-store';
import { formatMoney, formatNumber } from '@/shared/lib/format';
import { listOf, useUrlState } from '@/shared/lib/url-state';
import { boundsOf, centerOf, DEFAULT_VIEW, parseViewpoint, viewpointParam, type Bounds } from '@/shared/map/geo';
import { MapView, type MapCluster, type MapMarker, type MapViewState } from '@/shared/map/map-view';
import { FULLSCREEN_FALLBACK, FullscreenButton, useFullscreen } from '@/shared/map/fullscreen';
import { branchMarkers, isBranchMarker } from '@/shared/map/branch-markers';
import { PinIcon } from '@/shared/map/pin-icon';
import { PageHeader } from '@/shared/ui/page';
import { ErrorBanner, Skeleton } from '@/shared/ui/feedback';
import { useCustomerMap } from '../api/hooks';
import { PayBadge } from '../components/pay-badge';
import { isMfPay, MF_PAY_STATES, payLook, payRank, PS_CLASS, psToken, type MfPay } from '../model/pay';

const STATES = MF_PAY_STATES;
type State = MfPay;
/** At or past this zoom every member is a pin; further out they gather into counted clusters (colour mix as a ring). */
const PIN_ZOOM = 14;
const LIST_MAX = 60;

/** Keeps the map's place in the address bar without a router round trip (it changes on every pan). */
function writeViewpoint(at: string) {
  const sp = new URLSearchParams(window.location.search);
  if (sp.get('at') === at) return;
  sp.set('at', at);
  window.history.replaceState(null, '', `${window.location.pathname}?${sp.toString()}`);
}

export function CustomersMapPage() {
  return <MfPage permission="mf.customer.view" flag="mf.module.customers"><Inner /></MfPage>;
}

function Inner() {
  const { t } = useTranslation('mf-customers');
  const { t: tc } = useTranslation();
  const router = useRouter();
  const locale = useUi((s) => s.locale);
  useUi((s) => s.bnDigits);
  const me = useMfSession((s) => s.me);
  const url = useUrlState();
  const pay = listOf(url.getList('pay'), STATES);
  const hidePlaces = url.get('places') === '0';
  const branchId = url.get('branch') || undefined;
  const res = useCustomerMap(branchId);
  const [view, setView] = useState<MapViewState | null>(null);
  const [fit, setFit] = useState<Bounds | null>(null);
  const mapBox = useRef<HTMLDivElement>(null);
  const full = useFullscreen(mapBox);
  const places = usePlaceMarkers({ on: !hidePlaces, zoom: view?.zoom });
  const branches = useMemo(() => (me?.branches ?? []).map((b) => ({ id: b.id, code: b.code, name: b.name, lat: (b as { location?: { lat: number } }).location?.lat, lng: (b as { location?: { lng: number } }).location?.lng, active: true })), [me]);
  const branchPins = useMemo(() => branchMarkers(branches, { selectedId: branchId, locale, title: (name) => tc('map.branch', { name }) }), [branches, branchId, locale, tc]);

  const all = useMemo(() => res.data?.pins ?? [], [res.data]);
  // how many of each colour there are (the chips show them and filter by them)
  const counts = useMemo(() => {
    const n = Object.fromEntries(STATES.map((s) => [s, 0])) as Record<State, number>;
    for (const p of all) if (p.payState in n) n[p.payState as State] += 1;
    return n;
  }, [all]);
  const pins = useMemo(() => (pay.length ? all.filter((p) => pay.includes(p.payState as State)) : all), [all, pay]);
  const fmt = useCallback((n: number) => formatNumber(n), []);
  const pinned = !view || view.zoom >= PIN_ZOOM;
  const markers: MapMarker[] = useMemo(
    () => (pinned ? pins : []).filter((p) => isMfPay(p.payState)).map((p) => ({ id: p.id, lat: p.point.lat, lng: p.point.lng, token: psToken(p.payState as State, 'pin'), pin: payLook(p.payState as State, fmt), title: `${p.name} · ${t(`pay.${p.payState}`, { defaultValue: p.payState })} · ${formatMoney(p.outstandingPoisha)}` })),
    [pins, pinned, t, fmt],
  );
  // far out: gather the members into a grid whose cell shrinks with the zoom; each cluster shows its count and the mix of colours
  const clusters: MapCluster[] = useMemo(() => {
    if (pinned) return [];
    const cell = 360 / 2 ** (view!.zoom + 1.5);
    const cells = new Map<string, { lat: number; lng: number; n: number; mix: Record<State, number> }>();
    for (const p of pins) {
      if (!isMfPay(p.payState)) continue;
      const key = `${Math.floor(p.point.lat / cell)}:${Math.floor(p.point.lng / cell)}`;
      const c = cells.get(key) ?? { lat: 0, lng: 0, n: 0, mix: Object.fromEntries(STATES.map((x) => [x, 0])) as Record<State, number> };
      c.lat += p.point.lat; c.lng += p.point.lng; c.n += 1; c.mix[p.payState] += 1;
      cells.set(key, c);
    }
    return [...cells.values()].map((c) => {
      const worst = STATES.find((x) => c.mix[x] > 0) ?? 'onTrack';
      return { lat: c.lat / c.n, lng: c.lng / c.n, count: c.n, token: psToken(worst, 'pin'), label: formatNumber(c.n), ring: STATES.map((x) => ({ token: psToken(x, 'pin'), n: c.mix[x] })), title: STATES.filter((x) => c.mix[x]).map((x) => `${t(`pay.${x}`)}: ${formatNumber(c.mix[x])}`).join(' · ') };
    });
  }, [pins, pinned, view, t]);
  const zoomTo = useCallback((c: { lat: number; lng: number }) => setFit({ minLat: c.lat - 0.012, maxLat: c.lat + 0.012, minLng: c.lng - 0.016, maxLng: c.lng + 0.016 }), []);
  const shown = useMemo(() => [...branchPins, ...places, ...markers], [branchPins, places, markers]);
  // where the map opens: the place kept in the link, else all the pins, else the default view (Galachipa)
  const start = useMemo(() => parseViewpoint(url.get('at')), [url]);
  const [first, setFirst] = useState(true);
  useEffect(() => {
    if (!first || res.isLoading || start) return;
    setFirst(false);
    setFit(all.length ? boundsOf(all.map((p) => p.point), 0.01) : null);
  }, [first, res.isLoading, start, all]);
  const onView = useCallback((v: MapViewState) => {
    setView(v);
    writeViewpoint(viewpointParam({ center: centerOf(v.bounds), zoom: v.zoom }));
  }, []);
  const open = useCallback((id: string) => { if (!isBranchMarker(id)) router.push(`/mf/customers/view/?id=${id}`); }, [router]);

  // the list beside the map: the people in view, worst colour first, then the biggest balance
  const inView = useMemo(() => {
    const b = view?.bounds;
    const list = b ? pins.filter((p) => p.point.lat >= b.minLat && p.point.lat <= b.maxLat && p.point.lng >= b.minLng && p.point.lng <= b.maxLng) : pins;
    return [...list].sort((a, c) => payRank(a.payState) - payRank(c.payState) || c.outstandingPoisha - a.outstandingPoisha);
  }, [pins, view]);
  const togglePay = (s: State) => url.set({ pay: pay.includes(s) ? pay.filter((x) => x !== s) : [...pay, s] });

  return (
    <>
      <PageHeader
        title={t('map.title')}
        actions={<Link href="/mf/customers/" className="inline-flex h-9 items-center gap-1.5 rounded-sm border border-line bg-surface px-3 text-sm font-medium text-fg shadow-e1 hover:bg-surface-hover"><List className="size-4" aria-hidden />{t('map.toList')}</Link>}
      >
        <span>{t('map.subtitle', { n: formatNumber(all.length) })}</span>
      </PageHeader>

      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div role="group" aria-label={t('map.legend')} className="scrollbar-thin -mx-4 flex items-center gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">
          {STATES.map((s) => {
            const on = pay.includes(s);
            const n = !pay.length || on ? counts[s] : null;
            return (
              <button key={s} type="button" aria-pressed={on} onClick={() => togglePay(s)} className={cn('inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-2.5 text-sm font-medium [@media(pointer:coarse)]:h-11', on ? cn('border-current', PS_CLASS[s].badge) : 'border-line bg-surface text-fg-secondary hover:border-line-strong hover:text-fg')}>
                <PinIcon look={payLook(s, fmt)} size={18} />
                {t(`pay.${s}`)}
                {n != null ? <span className="tabular rounded-full bg-surface-hover px-1.5 text-xs text-fg-secondary">{formatNumber(n)}</span> : null}
              </button>
            );
          })}
          {pay.length ? <button type="button" className="inline-flex h-9 shrink-0 items-center rounded-full px-2.5 text-sm font-medium text-primary hover:bg-surface-hover" onClick={() => url.set({ pay: null })}>{t('map.clear')}</button> : null}
        </div>
        <button type="button" aria-pressed={!hidePlaces} onClick={() => url.set({ places: hidePlaces ? null : '0' })} className={cn('inline-flex h-9 shrink-0 items-center rounded-full border px-3 text-sm font-medium', hidePlaces ? 'border-line bg-surface text-fg-secondary' : 'border-current bg-primary-soft text-primary')}>{t('map.showPlaces')}</button>
        {branches.length > 1 ? (
          <select aria-label={t('map.branch')} className="h-9 rounded-sm border border-line bg-surface px-2 text-sm text-fg" value={branchId ?? ''} onChange={(e) => url.set({ branch: e.target.value || null })}>
            <option value="">{t('map.allBranches')}</option>
            {branches.map((b) => <option key={b.id} value={b.id}>{(locale === 'bn' ? b.name?.bn || b.name?.en : b.name?.en || b.name?.bn) || b.code}</option>)}
          </select>
        ) : null}
      </div>
      {res.error ? <ErrorBanner error={res.error} onRetry={() => res.refetch()} /> : null}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div
          ref={mapBox}
          className={cn('relative h-[52vh] min-h-80 lg:h-[calc(100vh-17rem)]', full.active && 'h-full min-h-0 bg-bg lg:h-full', full.fallback && FULLSCREEN_FALLBACK)}
          data-testid="map-box"
          data-fullscreen={full.active || undefined}
        >
          {res.isLoading ? <Skeleton className="h-full w-full" /> : (
            <MapView
              label={t('map.title')}
              center={(start ?? DEFAULT_VIEW).center}
              zoom={(start ?? DEFAULT_VIEW).zoom}
              markers={shown}
              clusters={clusters}
              fit={fit}
              onClusterClick={zoomTo}
              onView={onView}
              onMarkerClick={open}
              locate
              className={full.active ? 'rounded-none border-0' : undefined}
            />
          )}
          <div className="absolute bottom-3 start-3 z-[1000] flex items-center gap-2"><FullscreenButton active={full.active} onClick={full.toggle} /></div>
        </div>

        <section aria-label={t('map.inView')} className="flex min-h-0 flex-col overflow-hidden rounded-md border border-line bg-surface shadow-e1 lg:h-[calc(100vh-17rem)]">
          <header className="flex items-center justify-between gap-2 border-b border-line px-4 py-3">
            <h2 className="text-sm font-semibold text-fg">{t('map.inView')}</h2>
            <span className="tabular text-xs text-fg-tertiary" aria-live="polite">{res.isLoading ? '' : t('map.nCustomers', { n: formatNumber(inView.length) })}</span>
          </header>
          <div className="min-h-0 flex-1 overflow-y-auto">
            {res.isLoading ? <div className="space-y-2 p-4">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-11" />)}</div>
              : !inView.length ? <p className="px-4 py-10 text-center text-sm text-fg-tertiary">{all.length ? t('map.noneInView') : t('map.empty')}</p>
              : (
                <ul className="divide-y divide-line">
                  {inView.slice(0, LIST_MAX).map((p) => (
                    <li key={p.id}>
                      <button type="button" onClick={() => open(p.id)} className="flex min-h-11 w-full items-center justify-between gap-3 px-4 py-2.5 text-start hover:bg-surface-hover">
                        <span className="min-w-0">
                          <span className="block truncate text-sm font-medium text-fg" lang={locale}>{p.name}</span>
                          <span className="mt-0.5 flex items-center gap-1.5">{isMfPay(p.payState) ? <PinIcon look={payLook(p.payState, fmt)} size={16} /> : null}<PayBadge state={p.payState} /></span>
                        </span>
                        <span className="tabular shrink-0 text-sm font-medium text-fg">{formatMoney(p.outstandingPoisha)}</span>
                      </button>
                    </li>
                  ))}
                  {inView.length > LIST_MAX ? <li className="px-4 py-3 text-center text-xs text-fg-tertiary">{t('map.more', { n: formatNumber(inView.length - LIST_MAX) })}</li> : null}
                </ul>
              )}
          </div>
          <footer className="border-t border-line px-4 py-2.5 text-xs text-fg-secondary">{t('map.placesHint')}</footer>
        </section>
      </div>
    </>
  );
}
