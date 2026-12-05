import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { mfApi, unwrapMf } from '@/shared/api/mf-client';
import { pickText } from '@/shared/lib/format';
import type { components } from '@/shared/api/schema';
import { LIVE_REFRESH_MS } from './hooks';

/** The same row the Howlader tracking board reads (`TrackingStatusRow`), filled from the Microfinance API. */
export type TrackingRow = components['schemas']['TrackingStatusRow'];
export type TrackingGaps = components['schemas']['TrackingGaps'];
export type TrackingInterval = components['schemas']['TrackingInterval'];
export type TrackingIncident = components['schemas']['TrackingIncident'];
export type TrackingStateEvent = TrackingGaps['states'][number];

interface RawStatus { userId: string; name?: { bn?: string; en?: string }; employeeCode?: string; branchId?: string; lastPointAt: string | null; lastHeartbeatAt: string | null; state: string; issues: string[] }
interface RawLatest { userId: string; branchCode?: string | null; lat?: number; lng?: number; accuracyM?: number; recordedAt?: string; onBreak?: boolean }

const STATES = ['ok', 'gps_off', 'permission_denied', 'tracking_lost', 'battery_optimized', 'old_app'];
const later = (a: string | null, b: string | null) => (a && b ? (a > b ? a : b) : (a ?? b));

/** Tracking health of everyone on duty now (`mf.location.view`), every 30 s; the server's issues decide the state, the live position fills the place. */
export function useMfTrackingRows() {
  return useQuery({
    queryKey: ['mf-location', 'tracking-rows'],
    queryFn: async (): Promise<TrackingRow[]> => {
      const [s, l] = await Promise.all([
        unwrapMf(mfApi.GET('/mf/tracking/status', {})) as unknown as Promise<{ items: RawStatus[] }>,
        (unwrapMf(mfApi.GET('/mf/location/latest', { params: { query: {} as never } })) as unknown as Promise<{ items: RawLatest[] }>).catch(() => ({ items: [] as RawLatest[] })),
      ]);
      const at = new Map(l.items.map((x) => [x.userId, x]));
      return s.items.map((x) => {
        const p = at.get(x.userId);
        const state = x.issues.includes('gps_off') ? 'gps_off' : x.issues.includes('tracking_lost') ? 'tracking_lost' : STATES.includes(x.state) ? x.state : 'ok';
        return {
          userId: x.userId, name: `${pickText(x.name)}${x.employeeCode ? ` · ${x.employeeCode}` : ''}`, branchId: x.branchId ?? null, branchCode: p?.branchCode ?? null,
          state: state as TrackingRow['state'], onBreak: !!p?.onBreak, lastPointAt: x.lastPointAt, lastSignalAt: later(x.lastPointAt, x.lastHeartbeatAt),
          lastLocation: p && typeof p.lat === 'number' && typeof p.lng === 'number' ? { lat: p.lat, lng: p.lng, accuracyM: p.accuracyM ?? null, recordedAt: p.recordedAt ?? (x.lastPointAt as string) } : null,
          gpsOn: state === 'gps_off' ? false : null, permission: null, batteryOptimized: null, appVersion: null, deviceStateAt: null, incident: null,
        };
      });
    },
    refetchInterval: LIVE_REFRESH_MS,
    refetchIntervalInBackground: false,
    placeholderData: keepPreviousData,
  });
}
