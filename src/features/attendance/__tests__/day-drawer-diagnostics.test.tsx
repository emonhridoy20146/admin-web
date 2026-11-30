import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { act, cleanup, render, screen, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { initI18n, i18n } from '@/shared/i18n';
import { setFormatPrefs } from '@/shared/lib/format';
import { useSession } from '@/shared/auth/session';
import bn from '../i18n/bn.json';
import en from '../i18n/en.json';
import { DayDrawer } from '../components/day-drawer';
import type { AttendanceEvent, DeviceHealth } from '../api/attendance';

/**
 * FR-W-079 (contract 1.57.0, 05-api-contract §3.9r): each record says why it has no location or photo, and the
 * phone's status sits under the records. Data is seeded into the query cache: no network.
 */
const U = 'u1';
const D = '2026-11-30';
const events: AttendanceEvent[] = [
  {
    id: 'e1', type: 'work_in', at: '2026-11-30T04:02:00.000Z', receivedAt: '2026-11-30T08:30:00.000Z', appVersion: '1.0.1', source: 'app',
    geo: null, geoUnavailableReason: 'location_off', selfieMediaId: null, selfieDeleted: null, selfieState: 'pending_on_phone', selfiePendingSince: '2026-11-30T08:30:00.000Z',
    flags: ['no_location', 'no_selfie', 'selfie_upload_stuck'], correction: null, replaced: false,
  },
  { id: 'e2', type: 'break_start', at: '2026-11-30T07:00:00.000Z', receivedAt: '2026-11-30T07:00:05.000Z', appVersion: '1.0.3', source: 'app', geo: null, geoUnavailableReason: 'permission_denied', selfieMediaId: null, selfieState: 'none_required', flags: ['no_location'] },
  { id: 'e3', type: 'break_end', at: '2026-11-30T07:40:00.000Z', receivedAt: null, appVersion: null, source: 'app', geo: null, geoUnavailableReason: 'not_reported', selfieMediaId: null, selfieState: 'missing', flags: ['no_location', 'no_selfie'] },
  { id: 'e4', type: 'work_out', at: '2026-11-30T18:00:00.000Z', receivedAt: '2026-11-30T18:00:03.000Z', source: 'system', geo: null, geoUnavailableReason: null, selfieMediaId: null, selfieState: 'none_required', flags: ['auto_closed'] },
];
const correction: AttendanceEvent = { id: 'e5', type: 'work_out', at: '2026-11-30T12:00:00.000Z', source: 'correction', geo: null, selfieMediaId: null, selfieState: 'none_required', correction: { by: 'm1', reason: 'Phone broken, entered by office', replacesEventId: null }, flags: ['no_location'] };
const health: DeviceHealth = {
  userId: U, appVersion: '1.0.1', lastSyncAt: new Date(Date.now() - 70 * 60_000).toISOString(), lastSeenAt: new Date(Date.now() - 65 * 60_000).toISOString(),
  outboxPending: 4, mediaPending: 2, mediaFailed: 1, locationPermission: 'denied', gpsOn: false, batteryOptimized: true, reportedAt: new Date().toISOString(), source: 'sync', devices: [],
};

function view(list: AttendanceEvent[] = events) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
  qc.setQueryData(['attendance', 'events', U, D], list);
  qc.setQueryData(['attendance', 'device-health', U], health);
  qc.setQueryData(['meta', 'app-config'], { minAppVersion: '1.0.2' });
  qc.setQueryData(['attendance', 'user-name', 'm1'], { bn: 'করিম', en: 'Karim' });
  return render(
    <QueryClientProvider client={qc}>
      <DayDrawer target={{ userId: U, name: 'Rakib', date: D }} onClose={() => {}} />
    </QueryClientProvider>,
  );
}
const row = (type: string) => screen.getAllByTestId('attendance-event').find((li) => li.dataset.event === type)!;

beforeAll(() => {
  initI18n({ attendance: { bn, en } }, 'en');
});
beforeEach(() => {
  useSession.setState({ permissions: new Set(['attendance.view']), flags: { 'module.sync': true, 'module.attendance': true }, branchFlags: null });
});
afterEach(async () => {
  cleanup();
  setFormatPrefs({ locale: 'en', bnDigits: false });
  await act(() => i18n.changeLanguage('en'));
});

describe('DayDrawer: why a record has no location or photo', () => {
  it('work start: location off, photo stuck on the phone, sent 4 h 28 m late, old app', () => {
    view();
    const r = row('work_in');
    expect(within(r).getByTestId('event-source')).toHaveTextContent(en.diag.source.app);
    expect(within(r).getByTestId('geo-reason')).toHaveTextContent(en.diag.geo.location_off);
    expect(within(r).getByTestId('photo-slot')).toHaveAttribute('data-state', 'pending_on_phone');
    expect(within(r).getByTestId('photo-slot')).toHaveTextContent(en.diag.slot.stuck);
    expect(within(r).getByTestId('selfie-state')).toHaveTextContent(/Photo on phone, uploading since/);
    expect(within(r).getByTestId('upload-stuck')).toHaveTextContent(en.diag.photo.stuck);
    expect(within(r).getByTestId('arrival-delay')).toHaveTextContent(/^Done .* · reached server .* \(offline 4h 28m\)$/);
    expect(within(r).getByTestId('app-version')).toHaveTextContent('App 1.0.1');
    expect(within(r).getByTestId('old-app')).toHaveTextContent('Old app (minimum 1.0.2)');
    // the flags said in words are not repeated as chips
    expect(within(r).queryByText(en.events.flag.no_location)).toBeNull();
    expect(within(r).queryByText(en.events.flag.no_selfie)).toBeNull();
  });

  it('break: permission denied and no photo needed; back: not reported (old app) and no photo taken; no delay line in time', () => {
    view();
    expect(within(row('break_start')).getByTestId('geo-reason')).toHaveTextContent(en.diag.geo.permission_denied);
    expect(within(row('break_start')).getByTestId('photo-slot')).toHaveTextContent(en.diag.slot.notNeeded);
    expect(within(row('break_start')).queryByTestId('arrival-delay')).toBeNull();
    expect(within(row('break_start')).queryByTestId('old-app')).toBeNull();
    expect(within(row('break_end')).getByTestId('geo-reason')).toHaveTextContent(en.diag.geo.not_reported);
    expect(within(row('break_end')).getByTestId('selfie-state')).toHaveTextContent(en.diag.photo.missing);
    expect(within(row('break_end')).queryByTestId('app-version')).toBeNull();
  });

  it('auto-closed by the system: no reason lines, the system badge and why', () => {
    view();
    const r = row('work_out');
    expect(within(r).getByTestId('event-source')).toHaveTextContent(en.diag.source.system);
    expect(r).toHaveTextContent(en.diag.systemWhy);
    expect(within(r).queryByTestId('geo-reason')).toBeNull();
    expect(within(r).getByTestId('photo-slot')).toHaveTextContent(en.diag.slot.notNeeded);
  });

  it('a correction names who entered it and the reason', () => {
    view([correction]);
    const r = row('work_out');
    expect(within(r).getByTestId('event-source')).toHaveTextContent('Corrected by Karim');
    expect(r).toHaveTextContent('Phone broken, entered by office');
    expect(within(r).queryByTestId('geo-reason')).toBeNull();
  });

  it('the phone status panel: each line with its tone and a hint', () => {
    view();
    const p = screen.getByTestId('device-health');
    expect(within(p).getByTestId('device-health-overall')).toHaveTextContent(en.health.overall.danger);
    expect(within(p).getByTestId('health-locationPermission')).toHaveAttribute('data-tone', 'danger');
    expect(within(p).getByTestId('health-locationPermission')).toHaveTextContent(en.health.value.locationPermission.denied);
    expect(within(p).getByTestId('health-locationPermission')).toHaveTextContent(en.health.hint.locationPermission.denied);
    expect(within(p).getByTestId('health-gps')).toHaveAttribute('data-tone', 'danger');
    expect(within(p).getByTestId('health-battery')).toHaveAttribute('data-tone', 'warn');
    expect(within(p).getByTestId('health-mediaFailed')).toHaveTextContent('1 failed');
    expect(within(p).getByTestId('health-appVersion')).toHaveTextContent('1.0.1 · old app');
    expect(within(p).getByTestId('health-lastSync')).toHaveAttribute('data-tone', 'warn');
  });

  it('Bangla', async () => {
    setFormatPrefs({ locale: 'bn', bnDigits: true });
    await act(() => i18n.changeLanguage('bn'));
    view();
    expect(within(row('work_in')).getByTestId('geo-reason')).toHaveTextContent(bn.diag.geo.location_off);
    expect(within(row('work_in')).getByTestId('arrival-delay')).toHaveTextContent(/অফলাইন ৪ ঘ ২৮ মি/);
    expect(within(screen.getByTestId('device-health')).getByTestId('health-gps')).toHaveTextContent(bn.health.value.gps.off);
  });

  it('hidden without phone sync (module.sync off)', () => {
    useSession.setState({ flags: { 'module.sync': false, 'module.attendance': true } });
    view();
    expect(screen.queryByTestId('device-health')).toBeNull();
  });
});
