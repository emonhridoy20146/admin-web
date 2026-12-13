import type { TrackingGaps, TrackingInterval, TrackingRow, TrackingStateEvent } from '../api/location';

/**
 * Tracking health (contract 1.58.0, field-api FR-LOC-015..017, ADR-076; FR-W-080). The server decides the state;
 * this file only orders, counts and words it.
 */
export const TRACKING_STATES = ['gps_off', 'permission_denied', 'tracking_lost', 'battery_optimized', 'old_app', 'ok'] as const;
export type TrackingState = (typeof TRACKING_STATES)[number];

const isKnown = (s: unknown): s is TrackingState => (TRACKING_STATES as readonly string[]).includes(s as string);

/**
 * The shared `STATUS` key of a state (colour + icon + label; `ok` alone is the cash state, so every key is prefixed).
 * The contract says an unknown state is shown as its raw key: `StatusBadge` does that for a key it does not know.
 */
export function trackingStatusKey(state: string | null | undefined): string {
  return isKnown(state) ? `tracking_${state}` : (state ?? '');
}

/** Problems first, worst first (the server's own order of the rule); inside one state the longest-running first. */
export function sortTracking(rows: TrackingRow[]): TrackingRow[] {
  const rank = (r: TrackingRow) => (isKnown(r.state) ? TRACKING_STATES.indexOf(r.state) : TRACKING_STATES.length - 1.5);
  const since = (r: TrackingRow) => r.incident?.since ?? r.lastSignalAt ?? r.lastPointAt ?? '';
  return [...rows].sort((a, b) => rank(a) - rank(b) || since(a).localeCompare(since(b)) || a.name.localeCompare(b.name));
}

export type TrackingCounts = Record<TrackingState, number> & { incidents: number };

export function countTracking(rows: TrackingRow[] | undefined): TrackingCounts {
  const out = { gps_off: 0, permission_denied: 0, tracking_lost: 0, battery_optimized: 0, old_app: 0, ok: 0, incidents: 0 };
  for (const r of rows ?? []) {
    if (isKnown(r.state)) out[r.state]++;
    if (isOpen(r)) out.incidents++;
  }
  return out;
}

/** An incident is open while it has no `resolvedAt` (the board only returns open ones; a stale cached row may not). */
export function isOpen(r: Pick<TrackingRow, 'incident'>): boolean {
  return !!r.incident && !r.incident.resolvedAt;
}

/** The sidebar badge: people with an open tracking incident (FR-LOC-017). */
export function openIncidentCount(rows: TrackingRow[] | undefined): number {
  return countTracking(rows).incidents;
}

export function filterTracking(rows: TrackingRow[], states: readonly string[]): TrackingRow[] {
  return states.length ? rows.filter((r) => states.includes(r.state)) : rows;
}

export type CheckTone = 'ok' | 'warn' | 'danger' | 'unknown';
export interface DeviceCheck {
  key: 'gps' | 'permission' | 'battery' | 'precise';
  /** i18n value key under `tracking.device.<key>.` */
  value: string;
  tone: CheckTone;
}

/** GPS, permission and battery optimisation as the phone last reported them; null = never reported. */
export function deviceChecks(r: Pick<TrackingRow, 'gpsOn' | 'permission' | 'batteryOptimized'> & { precise?: boolean | null }): DeviceCheck[] {
  const gps: DeviceCheck = r.gpsOn == null ? { key: 'gps', value: 'unknown', tone: 'unknown' } : r.gpsOn ? { key: 'gps', value: 'on', tone: 'ok' } : { key: 'gps', value: 'off', tone: 'danger' };
  const permission: DeviceCheck =
    r.permission == null
      ? { key: 'permission', value: 'unknown', tone: 'unknown' }
      : r.permission === 'always'
        ? { key: 'permission', value: 'always', tone: 'ok' }
        : r.permission === 'while_in_use'
          ? { key: 'permission', value: 'while_in_use', tone: 'warn' }
          : { key: 'permission', value: 'denied', tone: 'danger' };
  const battery: DeviceCheck = r.batteryOptimized == null ? { key: 'battery', value: 'unknown', tone: 'unknown' } : r.batteryOptimized ? { key: 'battery', value: 'on', tone: 'warn' } : { key: 'battery', value: 'off', tone: 'ok' };
  // contract 1.96.0: only approximate location allowed — points are coarse, pins and distances unreliable. Said only when
  // it is so (a phone that never reported it, or reports precise, adds nothing to the row)
  const precise: DeviceCheck[] = r.precise === false ? [{ key: 'precise', value: 'approximate', tone: 'warn' }] : [];
  return [gps, permission, ...precise, battery];
}

/** Intervals in time order (the server sends them so, but a nightly store need not). */
export function sortIntervals(intervals: TrackingInterval[] | undefined): TrackingInterval[] {
  return [...(intervals ?? [])].sort((a, b) => a.from.localeCompare(b.from));
}

/** The reason of an interval as an i18n key under `tracking.reason.`: GPS switched off or permission denied; silence has none. */
export function intervalReason(i: Pick<TrackingInterval, 'kind' | 'reason'>): 'gps_off' | 'permission_denied' | null {
  if (i.kind !== 'gps_off') return null;
  return i.reason === 'permission_denied' ? 'permission_denied' : 'gps_off';
}

export const STATE_KINDS = ['gps_off', 'gps_on', 'permission_changed', 'service_started', 'service_stopped', 'app_killed_detected', 'boot', 'battery_saver_on', 'battery_saver_off', 'mock_detected'] as const;

/** A phone state event as an i18n key under `tracking.event.`; the contract says to ignore an unknown kind. */
export function stateEventKey(e: Pick<TrackingStateEvent, 'kind'>): string | null {
  return (STATE_KINDS as readonly string[]).includes(e.kind) ? e.kind : null;
}

/** Bad state events (the ones that explain a gap) get a warning tone; the rest are neutral. */
export function stateEventTone(e: Pick<TrackingStateEvent, 'kind' | 'permission'>): 'danger' | 'warning' | 'success' | 'neutral' {
  switch (e.kind) {
    case 'gps_off':
    case 'service_stopped':
    case 'app_killed_detected':
    case 'mock_detected':
      return 'danger';
    case 'battery_saver_on':
      return 'warning';
    case 'permission_changed':
      return e.permission === 'denied' ? 'danger' : e.permission === 'while_in_use' ? 'warning' : 'success';
    case 'gps_on':
    case 'service_started':
      return 'success';
    default:
      return 'neutral';
  }
}

/** Total minutes the day lost, as the server counted them (gpsOffMin + silentMin). */
export function gapTotals(g: Pick<TrackingGaps, 'gpsOffMin' | 'silentMin'> | undefined): { gpsOffMin: number; silentMin: number; any: boolean } {
  const gpsOffMin = g?.gpsOffMin ?? 0;
  const silentMin = g?.silentMin ?? 0;
  return { gpsOffMin, silentMin, any: gpsOffMin + silentMin > 0 };
}
