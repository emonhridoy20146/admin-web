/**
 * FR-W-079 (master FR-ATT-016, contract 1.57.0): why an attendance event has no location or photo, and how the
 * staff member's phone is doing. Pure rules over what field-api sends, so they are unit-tested without React.
 * An older server (before 1.57.0) sends none of the new fields: every rule falls back to what it did send
 * (`source`, `flags`, `selfieMediaId`, `selfieDeleted`) and never invents a reason.
 */
import type { components } from '@/shared/api/schema';

type AttendanceEvent = components['schemas']['AttendanceEvent'];
export type DeviceHealth = components['schemas']['DeviceHealth'];

export type EventSource = 'app' | 'system' | 'correction';
export type SelfieState = NonNullable<AttendanceEvent['selfieState']>;
export type GeoReason = 'permission_denied' | 'location_off' | 'no_fix' | 'not_reported' | 'unknown';

export function sourceOf(e: Pick<AttendanceEvent, 'source' | 'flags'>): EventSource {
  if (e.source === 'system' || e.flags?.includes('auto_closed')) return 'system';
  return e.source === 'correction' ? 'correction' : 'app';
}

/**
 * Why `geo` is null, as one of four plain reasons. null when there is a location, or when the event is not from the
 * app (system / correction events never carry one, by design). `timeout` and `no_fix` read the same to a manager:
 * "GPS not found in time". `not_reported` = the app sent no reason (an older app). A server before 1.57.0 sends no
 * `geoUnavailableReason` at all: `unknown`, shown as plain "No location" (never guessed).
 */
export function geoReasonOf(e: Pick<AttendanceEvent, 'geo' | 'geoUnavailableReason' | 'source' | 'flags'>): GeoReason | null {
  if (e.geo || sourceOf(e) !== 'app') return null;
  switch (e.geoUnavailableReason) {
    case 'permission_denied':
    case 'location_off':
      return e.geoUnavailableReason;
    case 'timeout':
    case 'no_fix':
      return 'no_fix';
    case 'not_reported':
    case null:
      return 'not_reported';
    default:
      return 'unknown';
  }
}

/** The server's `selfieState`; for an older server the same rule as field-api ADR-075 over the fields it did send. */
export function selfieStateOf(e: Pick<AttendanceEvent, 'selfieState' | 'selfieMediaId' | 'selfieDeleted' | 'source' | 'flags'>): SelfieState {
  if (e.selfieState) return e.selfieState;
  if (e.selfieDeleted) return 'deleted';
  if (e.selfieMediaId) return 'attached';
  if (sourceOf(e) !== 'app') return 'none_required';
  return e.flags?.includes('no_selfie') ? 'missing' : 'none_required';
}

export function uploadStuck(e: Pick<AttendanceEvent, 'flags'>): boolean {
  return !!e.flags?.includes('selfie_upload_stuck');
}

/** Minutes between "done on the phone" and "reached the server" worth showing (05-api-contract §3.9r: over 15 min). */
export const LATE_ARRIVAL_MIN = 15;

/** Minutes the event took to reach the server, or null when it came in time (or the server did not say). */
export function arrivalDelayMin(e: Pick<AttendanceEvent, 'at' | 'receivedAt'>): number | null {
  if (!e.receivedAt) return null;
  const d = Math.round((Date.parse(e.receivedAt) - Date.parse(e.at)) / 60_000);
  return Number.isFinite(d) && d > LATE_ARRIVAL_MIN ? d : null;
}

// ---------- app versions ----------

function parts(v: string): number[] {
  return v.trim().replace(/^v/i, '').split(/[.+-]/).slice(0, 3).map((p) => Number.parseInt(p, 10) || 0);
}

/** Compares dotted versions numerically ("1.10.0" > "1.9.3"); 0 when equal. */
export function compareVersions(a: string, b: string): number {
  const x = parts(a);
  const y = parts(b);
  for (let i = 0; i < 3; i++) {
    const d = (x[i] ?? 0) - (y[i] ?? 0);
    if (d) return d < 0 ? -1 : 1;
  }
  return 0;
}

/** Below the minimum the server asks for (`/meta/app-config` `minAppVersion`). Unknown either way: not old. */
export function isOldApp(version: string | null | undefined, min: string | null | undefined): boolean {
  return !!version && !!min && compareVersions(version, min) < 0;
}

// ---------- device health (GET /users/{id}/device-health) ----------

export type HealthTone = 'ok' | 'warn' | 'danger' | 'unknown';
export type HealthKey = 'appVersion' | 'lastSync' | 'lastSeen' | 'outbox' | 'mediaPending' | 'mediaFailed' | 'locationPermission' | 'gps' | 'battery';

export interface HealthCheck {
  key: HealthKey;
  tone: HealthTone;
  /** i18n key under `health.value.` / `health.hint.` (the state, e.g. `denied`, `never`, `n`) */
  state: string;
  /** number shown in the value (pending items, minutes) */
  n?: number;
  /** ISO time shown in the value */
  at?: string;
  version?: string;
}

export const HEALTH_KEYS: HealthKey[] = ['appVersion', 'lastSync', 'lastSeen', 'outbox', 'mediaPending', 'mediaFailed', 'locationPermission', 'gps', 'battery'];

/** A phone that has not synced for an hour is worth a look; a day is a problem. */
export const STALE_WARN_MIN = 60;
export const STALE_DANGER_MIN = 24 * 60;
/** Items still queued: a few is normal on a weak network; this many is a problem. */
export const OUTBOX_DANGER = 20;

function since(at: string | null | undefined, now: Date, key: 'lastSync' | 'lastSeen'): HealthCheck {
  if (!at) return { key, tone: 'danger', state: 'never' };
  const min = Math.max(0, Math.round((now.getTime() - Date.parse(at)) / 60_000));
  return { key, tone: min >= STALE_DANGER_MIN ? 'danger' : min >= STALE_WARN_MIN ? 'warn' : 'ok', state: min >= STALE_DANGER_MIN ? 'stale' : min >= STALE_WARN_MIN ? 'late' : 'fresh', at, n: min };
}

function count(key: 'outbox' | 'mediaPending' | 'mediaFailed', n: number | undefined): HealthCheck {
  if (typeof n !== 'number') return { key, tone: 'unknown', state: 'unknown' };
  if (n <= 0) return { key, tone: 'ok', state: 'none', n: 0 };
  const tone: HealthTone = key === 'mediaFailed' || (key === 'outbox' && n >= OUTBOX_DANGER) ? 'danger' : 'warn';
  return { key, tone, state: 'some', n };
}

/** Each line of the device health panel with its tone; a field the phone never reported is `unknown`, never "ok". */
export function healthChecks(h: DeviceHealth, minAppVersion: string | null | undefined, now: Date = new Date()): HealthCheck[] {
  const app: HealthCheck = !h.appVersion
    ? { key: 'appVersion', tone: 'unknown', state: 'unknown' }
    : isOldApp(h.appVersion, minAppVersion)
      ? { key: 'appVersion', tone: 'danger', state: 'old', version: h.appVersion }
      : { key: 'appVersion', tone: 'ok', state: 'current', version: h.appVersion };
  const perm: HealthCheck =
    h.locationPermission === 'always'
      ? { key: 'locationPermission', tone: 'ok', state: 'always' }
      : h.locationPermission === 'while_in_use'
        ? { key: 'locationPermission', tone: 'warn', state: 'while_in_use' }
        : h.locationPermission === 'denied'
          ? { key: 'locationPermission', tone: 'danger', state: 'denied' }
          : { key: 'locationPermission', tone: 'unknown', state: 'unknown' };
  const gps: HealthCheck = typeof h.gpsOn !== 'boolean' ? { key: 'gps', tone: 'unknown', state: 'unknown' } : h.gpsOn ? { key: 'gps', tone: 'ok', state: 'on' } : { key: 'gps', tone: 'danger', state: 'off' };
  const battery: HealthCheck =
    typeof h.batteryOptimized !== 'boolean' ? { key: 'battery', tone: 'unknown', state: 'unknown' } : h.batteryOptimized ? { key: 'battery', tone: 'warn', state: 'on' } : { key: 'battery', tone: 'ok', state: 'off' };
  return [app, since(h.lastSyncAt, now, 'lastSync'), since(h.lastSeenAt, now, 'lastSeen'), count('outbox', h.outboxPending), count('mediaPending', h.mediaPending), count('mediaFailed', h.mediaFailed), perm, gps, battery];
}

/** The worst tone of the panel, for its heading badge ("All good" / "Check" / "Problem"). Unknown lines do not count. */
export function worstTone(checks: HealthCheck[]): Exclude<HealthTone, 'unknown'> | 'unknown' {
  if (checks.some((c) => c.tone === 'danger')) return 'danger';
  if (checks.some((c) => c.tone === 'warn')) return 'warn';
  return checks.some((c) => c.tone === 'ok') ? 'ok' : 'unknown';
}
