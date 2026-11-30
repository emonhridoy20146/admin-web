import { describe, expect, it } from 'vitest';
import { arrivalDelayMin, compareVersions, geoReasonOf, healthChecks, isOldApp, selfieStateOf, sourceOf, uploadStuck, worstTone, type DeviceHealth } from '../model/diagnostics';

/** FR-W-079 (contract 1.57.0, field-api FR-ATT-016 / ADR-075): why a record has no location or photo. */
describe('event diagnostics', () => {
  const at = '2026-11-30T04:02:00.000Z';

  it('names the source; an auto_closed flag is a system event even when an older server says nothing else', () => {
    expect(sourceOf({ source: 'app', flags: [] })).toBe('app');
    expect(sourceOf({ source: 'system', flags: ['auto_closed'] })).toBe('system');
    expect(sourceOf({ source: 'app', flags: ['auto_closed'] })).toBe('system');
    expect(sourceOf({ source: 'correction', flags: [] })).toBe('correction');
  });

  it('gives the location reason only for app events without a location; timeout and no_fix read the same', () => {
    const app = { source: 'app' as const, flags: ['no_location'] };
    expect(geoReasonOf({ ...app, geo: null, geoUnavailableReason: 'location_off' })).toBe('location_off');
    expect(geoReasonOf({ ...app, geo: null, geoUnavailableReason: 'permission_denied' })).toBe('permission_denied');
    expect(geoReasonOf({ ...app, geo: null, geoUnavailableReason: 'timeout' })).toBe('no_fix');
    expect(geoReasonOf({ ...app, geo: null, geoUnavailableReason: 'no_fix' })).toBe('no_fix');
    expect(geoReasonOf({ ...app, geo: null, geoUnavailableReason: 'not_reported' })).toBe('not_reported');
    expect(geoReasonOf({ ...app, geo: null, geoUnavailableReason: null })).toBe('not_reported');
    // a server before 1.57.0 sends no reason at all: never guessed
    expect(geoReasonOf({ ...app, geo: null })).toBe('unknown');
    expect(geoReasonOf({ ...app, geo: { lat: 22.7, lng: 90.3 }, geoUnavailableReason: null })).toBeNull();
    expect(geoReasonOf({ source: 'system', flags: ['auto_closed'], geo: null, geoUnavailableReason: null })).toBeNull();
    expect(geoReasonOf({ source: 'correction', flags: [], geo: null })).toBeNull();
  });

  it('takes the server photo state, and derives it as ADR-075 does for an older server', () => {
    expect(selfieStateOf({ source: 'app', flags: [], selfieState: 'pending_on_phone', selfieMediaId: null })).toBe('pending_on_phone');
    expect(selfieStateOf({ source: 'app', flags: [], selfieMediaId: null, selfieDeleted: { at, by: 'u', byName: 'Owner' } })).toBe('deleted');
    expect(selfieStateOf({ source: 'app', flags: [], selfieMediaId: 'm1' })).toBe('attached');
    expect(selfieStateOf({ source: 'system', flags: ['auto_closed'], selfieMediaId: null })).toBe('none_required');
    expect(selfieStateOf({ source: 'app', flags: ['no_selfie'], selfieMediaId: null })).toBe('missing');
    expect(selfieStateOf({ source: 'app', flags: [], selfieMediaId: null })).toBe('none_required');
    expect(uploadStuck({ flags: ['no_selfie', 'selfie_upload_stuck'] })).toBe(true);
    expect(uploadStuck({ flags: ['no_selfie'] })).toBe(false);
  });

  it('shows the delay only beyond 15 minutes', () => {
    expect(arrivalDelayMin({ at, receivedAt: '2026-11-30T08:30:00.000Z' })).toBe(268);
    expect(arrivalDelayMin({ at, receivedAt: '2026-11-30T04:17:00.000Z' })).toBeNull();
    expect(arrivalDelayMin({ at, receivedAt: '2026-11-30T04:18:00.000Z' })).toBe(16);
    expect(arrivalDelayMin({ at, receivedAt: null })).toBeNull();
    expect(arrivalDelayMin({ at })).toBeNull();
  });

  it('compares app versions numerically', () => {
    expect(compareVersions('1.10.0', '1.9.3')).toBe(1);
    expect(compareVersions('1.0.1', '1.0.2')).toBe(-1);
    expect(compareVersions('v1.2', '1.2.0')).toBe(0);
    expect(isOldApp('1.0.1', '1.0.2')).toBe(true);
    expect(isOldApp('1.0.2', '1.0.2')).toBe(false);
    expect(isOldApp(null, '1.0.2')).toBe(false);
    expect(isOldApp('1.0.1', null)).toBe(false);
  });
});

describe('device health', () => {
  const now = new Date('2026-11-30T10:00:00.000Z');
  const ago = (min: number) => new Date(now.getTime() - min * 60_000).toISOString();
  const base: DeviceHealth = { userId: 'u1', appVersion: '1.0.3', lastSyncAt: ago(5), lastSeenAt: ago(2), devices: [] };
  const tones = (h: DeviceHealth) => Object.fromEntries(healthChecks(h, '1.0.2', now).map((c) => [c.key, c.tone]));

  it('everything fine is ok; a field the phone never reported is unknown, never ok', () => {
    const h = { ...base, outboxPending: 0, mediaPending: 0, mediaFailed: 0, locationPermission: 'always' as const, gpsOn: true, batteryOptimized: false };
    expect(new Set(Object.values(tones(h)))).toEqual(new Set(['ok']));
    expect(worstTone(healthChecks(h, '1.0.2', now))).toBe('ok');
    const t = tones(base);
    expect(t).toMatchObject({ appVersion: 'ok', lastSync: 'ok', outbox: 'unknown', mediaPending: 'unknown', locationPermission: 'unknown', gps: 'unknown', battery: 'unknown' });
  });

  it('the contract example: denied, GPS off, battery optimised, a failed photo, old app', () => {
    const h: DeviceHealth = { ...base, appVersion: '1.0.1', lastSyncAt: ago(70), lastSeenAt: ago(65), outboxPending: 4, mediaPending: 2, mediaFailed: 1, locationPermission: 'denied', gpsOn: false, batteryOptimized: true };
    expect(tones(h)).toEqual({ appVersion: 'danger', lastSync: 'warn', lastSeen: 'warn', outbox: 'warn', mediaPending: 'warn', mediaFailed: 'danger', locationPermission: 'danger', gps: 'danger', battery: 'warn' });
    expect(worstTone(healthChecks(h, '1.0.2', now))).toBe('danger');
  });

  it('while in use is a warning; a day without sync or many queued items is a problem; never synced is a problem', () => {
    expect(tones({ ...base, locationPermission: 'while_in_use' }).locationPermission).toBe('warn');
    expect(tones({ ...base, lastSyncAt: ago(24 * 60) }).lastSync).toBe('danger');
    expect(tones({ ...base, outboxPending: 20 }).outbox).toBe('danger');
    expect(tones({ ...base, lastSyncAt: null, lastSeenAt: null })).toMatchObject({ lastSync: 'danger', lastSeen: 'danger' });
    expect(tones({ ...base, appVersion: null }).appVersion).toBe('unknown');
    expect(worstTone([])).toBe('unknown');
  });
});
