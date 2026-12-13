import { describe, expect, it } from 'vitest';
import type { TrackingRow } from '../api/location';
import { countTracking, deviceChecks, filterTracking, gapTotals, intervalReason, isOpen, openIncidentCount, sortIntervals, sortTracking, stateEventKey, stateEventTone, trackingStatusKey } from '../model/tracking';

/** FR-W-080 (contract 1.58.0, field-api FR-LOC-015..017): the tracking board's ordering, counts and wording. */
const row = (userId: string, state: string, extra: Partial<TrackingRow> = {}): TrackingRow => ({
  userId, name: userId, branchId: 'b1', state: state as TrackingRow['state'], onBreak: false, lastPointAt: null, lastSignalAt: null, lastLocation: null,
  gpsOn: null, permission: null, batteryOptimized: null, appVersion: null, deviceStateAt: null, incident: null, ...extra,
});
const incident = (since: string, resolvedAt: string | null = null): TrackingRow['incident'] => ({ id: `i-${since}`, kind: 'gps_off', reason: 'gps_off', since, openedAt: since, resolvedAt, resolvedBy: null });

describe('tracking board model', () => {
  it('maps a state to its shared status key; an unknown state stays its raw key', () => {
    expect(trackingStatusKey('gps_off')).toBe('tracking_gps_off');
    expect(trackingStatusKey('ok')).toBe('tracking_ok');
    expect(trackingStatusKey('satellite_down')).toBe('satellite_down');
    expect(trackingStatusKey(null)).toBe('');
  });

  it('puts problems first in the rule order, the longest-running first inside a state, unknown states before OK', () => {
    const rows = [
      row('ok1', 'ok'),
      row('old', 'old_app'),
      row('lostNew', 'tracking_lost', { lastSignalAt: '2026-11-30T05:20:00Z' }),
      row('weird', 'satellite_down'),
      row('lostOld', 'tracking_lost', { incident: incident('2026-11-30T05:00:00Z') }),
      row('gps', 'gps_off'),
      row('perm', 'permission_denied'),
      row('bat', 'battery_optimized'),
    ];
    expect(sortTracking(rows).map((r) => r.userId)).toEqual(['gps', 'perm', 'lostOld', 'lostNew', 'bat', 'old', 'weird', 'ok1']);
  });

  it('counts states and open incidents (the sidebar badge); a resolved incident is not open', () => {
    const rows = [row('a', 'gps_off', { incident: incident('2026-11-30T05:00:00Z') }), row('b', 'tracking_lost', { incident: incident('2026-11-30T05:00:00Z', '2026-11-30T05:30:00Z') }), row('c', 'ok'), row('d', 'ok')];
    const n = countTracking(rows);
    expect(n).toMatchObject({ gps_off: 1, tracking_lost: 1, ok: 2, incidents: 1 });
    expect(openIncidentCount(rows)).toBe(1);
    expect(openIncidentCount(undefined)).toBe(0);
    expect(isOpen(rows[1]!)).toBe(false);
  });

  it('filters by the chosen states; none chosen = everyone', () => {
    const rows = [row('a', 'gps_off'), row('b', 'ok'), row('c', 'old_app')];
    expect(filterTracking(rows, ['gps_off', 'old_app']).map((r) => r.userId)).toEqual(['a', 'c']);
    expect(filterTracking(rows, [])).toHaveLength(3);
  });

  it('words GPS, permission and battery with a tone; never reported = unknown', () => {
    expect(deviceChecks({ gpsOn: false, permission: 'while_in_use', batteryOptimized: true })).toEqual([
      { key: 'gps', value: 'off', tone: 'danger' },
      { key: 'permission', value: 'while_in_use', tone: 'warn' },
      { key: 'battery', value: 'on', tone: 'warn' },
    ]);
    expect(deviceChecks({ gpsOn: true, permission: 'always', batteryOptimized: false }).map((c) => c.tone)).toEqual(['ok', 'ok', 'ok']);
    // contract 1.96.0: approximate location is a warning between permission and battery; precise or never reported adds nothing
    expect(deviceChecks({ gpsOn: true, permission: 'always', batteryOptimized: false, precise: false }).map((c) => c.key)).toEqual(['gps', 'permission', 'precise', 'battery']);
    expect(deviceChecks({ gpsOn: true, permission: 'always', batteryOptimized: false, precise: false })[2]).toEqual({ key: 'precise', value: 'approximate', tone: 'warn' });
    expect(deviceChecks({ gpsOn: true, permission: 'always', batteryOptimized: false, precise: true })).toHaveLength(3);
    expect(deviceChecks({ gpsOn: true, permission: 'always', batteryOptimized: false, precise: null })).toHaveLength(3);
    expect(deviceChecks({ gpsOn: null, permission: null, batteryOptimized: null }).map((c) => c.value)).toEqual(['unknown', 'unknown', 'unknown']);
    expect(deviceChecks({ gpsOn: true, permission: 'denied', batteryOptimized: false })[1]).toEqual({ key: 'permission', value: 'denied', tone: 'danger' });
  });
});

describe('tracking gaps model', () => {
  it('orders intervals by start and gives a GPS-off interval its reason; silence has none', () => {
    const later = { kind: 'silent' as const, from: '2026-11-30T07:00:00Z', to: '2026-11-30T07:25:00Z', minutes: 25, open: true, reason: null };
    const earlier = { kind: 'gps_off' as const, from: '2026-11-30T05:10:00Z', to: '2026-11-30T05:29:00Z', minutes: 19, open: false, reason: 'permission_denied' };
    expect(sortIntervals([later, earlier]).map((i) => i.kind)).toEqual(['gps_off', 'silent']);
    expect(intervalReason(earlier)).toBe('permission_denied');
    expect(intervalReason({ kind: 'gps_off', reason: null })).toBe('gps_off');
    expect(intervalReason(later)).toBeNull();
  });

  it('sums the server totals and ignores an unknown phone state kind (contract: clients must ignore it)', () => {
    expect(gapTotals({ gpsOffMin: 19, silentMin: 25 })).toEqual({ gpsOffMin: 19, silentMin: 25, any: true });
    expect(gapTotals(undefined)).toEqual({ gpsOffMin: 0, silentMin: 0, any: false });
    expect(stateEventKey({ kind: 'gps_off' })).toBe('gps_off');
    expect(stateEventKey({ kind: 'teleported' as never })).toBeNull();
    expect(stateEventTone({ kind: 'permission_changed', permission: 'denied' })).toBe('danger');
    expect(stateEventTone({ kind: 'permission_changed', permission: 'always' })).toBe('success');
    expect(stateEventTone({ kind: 'battery_saver_on', permission: null })).toBe('warning');
    expect(stateEventTone({ kind: 'boot', permission: null })).toBe('neutral');
  });
});
