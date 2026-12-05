import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { mfApi, unwrapMf } from '@/shared/api/mf-client';
import { pickText } from '@/shared/lib/format';
import type { components } from '@/shared/api/schema';

/** The same shapes the Howlader live and route pages read (their `LatestLocation`, `Stop`, summary), filled from the Microfinance API. */
export type Latest = components['schemas']['LatestLocation'];
export type Stop = components['schemas']['Stop'];
export type RouteEvent = components['schemas']['TimelineItem'];
export type DaySummary = components['schemas']['LocationDailySummary'];

export const LIVE_REFRESH_MS = 30_000;

interface RawLatest { userId: string; name?: { bn?: string; en?: string }; employeeCode?: string; branchCode?: string | null; lat?: number; lng?: number; accuracyM?: number; recordedAt?: string; freshness?: string; battery?: number | null; onBreak?: boolean; mock?: boolean; activity?: string; todayVisits?: number; todayCollectedPoisha?: number }

/** Last known position of everyone on duty (`mf.location.view`), every 30 s. */
export function useMfLatest() {
  return useQuery({
    queryKey: ['mf-location', 'latest'],
    queryFn: async (): Promise<Latest[]> => {
      const r = (await unwrapMf(mfApi.GET('/mf/location/latest', { params: { query: {} as never } }))) as unknown as { items: RawLatest[] };
      return r.items.map((x) => ({
        userId: x.userId, name: `${pickText(x.name)}${x.employeeCode ? ` · ${x.employeeCode}` : ''}`, branchCode: x.branchCode ?? null, lat: x.lat as number, lng: x.lng as number, accuracyM: x.accuracyM as number,
        recordedAt: x.recordedAt as string, freshness: (x.freshness ?? 'lost') as Latest['freshness'],
        // the phone reports a percent (0…100); the board's helper takes 0…1
        battery: typeof x.battery === 'number' ? (x.battery > 1 ? x.battery / 100 : x.battery) : (undefined as unknown as number),
        onBreak: x.onBreak, mock: x.mock, activity: x.activity, todayVisits: x.todayVisits, todayCollectedPoisha: x.todayCollectedPoisha,
      }));
    },
    refetchInterval: LIVE_REFRESH_MS,
    placeholderData: keepPreviousData,
  });
}

/** Tracking health per person on duty: the state the server decided (GPS off, silent …). */
export function useMfTrackingStatus() {
  return useQuery({
    queryKey: ['mf-location', 'tracking-status'],
    queryFn: async () => {
      const r = (await unwrapMf(mfApi.GET('/mf/tracking/status', {}))) as unknown as { items: { userId: string; state: string; issues: string[] }[] };
      return r.items.map((x) => ({ userId: x.userId, state: x.issues.includes('gps_off') ? 'gps_off' : x.issues.includes('tracking_lost') ? 'tracking_lost' : x.state }));
    },
    refetchInterval: LIVE_REFRESH_MS,
    refetchIntervalInBackground: false,
    placeholderData: keepPreviousData,
  });
}

export interface MfDayHistory {
  userId: string; date: string;
  track: { t: string; lat: number; lng: number }[];
  stops: { start: string; end: string; dwellMin: number; lat: number; lng: number; customerId: string | null; customerName: string | null; distanceToPinM: number | null }[];
  gaps: { from: string; to: string; minutes: number }[];
  segments: { from: string; to: string; kind: 'moving' | 'gap' }[];
  events: { kind: 'visit' | 'collection'; at: string; summary: { bn?: string; en?: string }; data: Record<string, unknown> }[];
  summary: { distanceKm: number; movingMin: number; stoppedMin: number; stopsCount: number; customerStops: number; gapsMin: number; mockPoints: number };
}

/** One staff member's day: track, stops, gaps and a summary (`mf.location.history.view`). */
export function useMfHistory(userId: string, date: string) {
  return useQuery({
    queryKey: ['mf-location', 'history', { userId, date }],
    queryFn: async () => (await unwrapMf(mfApi.GET('/mf/location/history' as '/mf/location/route', { params: { query: { userId, date } } }))) as unknown as MfDayHistory,
    enabled: !!userId && !!date,
    staleTime: 60_000,
  });
}

/** The active field staff (the only people who are tracked), for the route page's picker. */
export function useMfFieldStaff() {
  return useQuery({
    queryKey: ['mf-location', 'staff'],
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const r = (await unwrapMf(mfApi.GET('/mf/users', { params: { query: { role: 'mf_field_staff', limit: 100 } as never } }))) as unknown as { items: { id: string; name: { bn?: string; en?: string }; employeeCode: string; active: boolean }[] };
      return r.items.filter((u) => u.active).map((u) => ({ id: u.id, name: `${pickText(u.name)} · ${u.employeeCode}` }));
    },
  });
}
