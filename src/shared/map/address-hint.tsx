'use client';
import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { MapPinned } from 'lucide-react';
import { api, unwrap } from '@/shared/api/client';
import { isApiError } from '@/shared/api/problem';
import type { Locale } from '@/shared/lib/format';
import { inBangladesh, type LatLng } from './geo';

type Reverse = { available: boolean; address: { line: string | null; lineBn: string | null; area: string | null; city: string | null; district: string | null; postCode: string | null } | null; problem: string | null };

/** The point the server caches by (4 decimals ≈ 11 m), so a tiny drag asks nothing new. */
export const roundPoint = (p: LatLng): LatLng => ({ lat: Math.round(p.lat * 1e4) / 1e4, lng: Math.round(p.lng * 1e4) / 1e4 });

/**
 * Once field-api says suggestions are off (no Barikoi key, turned off), or does not have the endpoint (404, older
 * server) or refuses it (403), the panel stops asking until the page is reloaded.
 */
let switchedOff = false;
export const resetAddressHint = () => {
  switchedOff = false;
};

/** One address line for the reader: the Bangla line when reading Bangla and the provider has one, else the Latin line or its parts. */
export function addressLine(a: Reverse['address'], locale: Locale): string | null {
  if (!a) return null;
  if (locale === 'bn' && a.lineBn) return a.lineBn;
  return a.line || [a.area, a.city, a.district, a.postCode].filter(Boolean).join(', ') || null;
}

/**
 * FR-SET-006 (contract 1.97.0 `GET /geocode/reverse`): the address at the picked point, as a suggestion. It waits until
 * the map stops moving, asks only inside Bangladesh, and stays silent when suggestions are off, unavailable, or fail.
 */
export function useReverseGeocode(point: LatLng, enabled: boolean, delayMs = 700) {
  const [settled, setSettled] = useState<LatLng | null>(null);
  const key = roundPoint(point);
  useEffect(() => {
    if (!enabled) return;
    const id = setTimeout(() => setSettled(key), delayMs);
    return () => clearTimeout(id);
    // the rounded point is the dependency
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key.lat, key.lng, enabled, delayMs]);
  const on = enabled && !switchedOff && !!settled && inBangladesh(settled);
  const q = useQuery({
    queryKey: ['geocode', 'reverse', settled],
    queryFn: async (): Promise<Reverse> => {
      try {
        const r = (await unwrap(api.GET('/geocode/reverse', { params: { query: { lat: settled!.lat, lng: settled!.lng } } }))) as Reverse;
        if (!r.available) switchedOff = true;
        return r;
      } catch (e) {
        if (isApiError(e) && (e.status === 404 || e.status === 403)) switchedOff = true;
        throw e;
      }
    },
    enabled: on,
    staleTime: 30 * 60_000,
    retry: false,
  });
  const fresh = !!settled && settled.lat === key.lat && settled.lng === key.lng;
  return { data: on && fresh ? q.data : undefined, loading: on && (q.isFetching || !fresh) };
}

/** "Address here (suggestion): …" under a point picker; renders nothing when there is no suggestion. */
export function AddressHint({ point, enabled, locale }: { point: LatLng; enabled: boolean; locale: Locale }) {
  const { t } = useTranslation();
  const { data } = useReverseGeocode(point, enabled);
  const line = data?.available ? addressLine(data.address, locale) : null;
  if (!line) return null;
  const bn = locale === 'bn' && !!data?.address?.lineBn;
  return (
    <p className="flex items-start gap-1.5 text-sm text-fg-secondary" data-testid="address-hint">
      <MapPinned className="mt-0.5 size-4 shrink-0 text-fg-tertiary" aria-hidden />
      <span>
        <span className="text-fg-tertiary">{t('map.addressHere')} </span>
        <span lang={bn ? 'bn' : 'en'} className="text-fg">{line}</span>
      </span>
    </p>
  );
}
