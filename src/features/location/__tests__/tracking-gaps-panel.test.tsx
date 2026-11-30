import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { act, cleanup, render, screen, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { initI18n, i18n } from '@/shared/i18n';
import { setFormatPrefs } from '@/shared/lib/format';
import { useSession } from '@/shared/auth/session';
import bn from '../i18n/bn.json';
import en from '../i18n/en.json';
import { TrackingGapsPanel } from '../components/tracking-gaps-panel';
import type { TrackingGaps } from '../api/location';

/**
 * FR-W-080 (contract 1.58.0, 05-api-contract §3.9s): one staff member's day of tracking gaps — GPS-off and silent
 * intervals with minutes and reasons, alerts raised, what the phone reported. Data is seeded into the query cache.
 */
const U = 'u1';
const D = '2026-11-30';
const gaps: TrackingGaps = {
  userId: U, businessDate: D, gpsOffMin: 19, silentMin: 25,
  intervals: [
    { kind: 'silent', from: '2026-11-30T07:00:00.000Z', to: '2026-11-30T07:25:00.000Z', minutes: 25, open: true, reason: null },
    { kind: 'gps_off', from: '2026-11-30T05:10:00.000Z', to: '2026-11-30T05:29:00.000Z', minutes: 19, open: false, reason: 'gps_off' },
  ],
  states: [
    { at: '2026-11-30T05:10:00.000Z', kind: 'gps_off', permission: null, gpsOn: false, reason: null },
    { at: '2026-11-30T05:29:00.000Z', kind: 'gps_on', permission: null, gpsOn: true, reason: null },
    { at: '2026-11-30T05:40:00.000Z', kind: 'teleported' as never, permission: null, gpsOn: null, reason: null },
  ],
  incidents: [{ id: 'i1', kind: 'gps_off', reason: 'gps_off', since: '2026-11-30T05:10:00.000Z', openedAt: '2026-11-30T05:15:00.000Z', resolvedAt: '2026-11-30T05:29:00.000Z', resolvedBy: 'gps_on' }],
};

function view(data: TrackingGaps = gaps) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
  qc.setQueryData(['location', 'tracking-gaps', { userId: U, date: D }], data);
  return render(
    <QueryClientProvider client={qc}>
      <TrackingGapsPanel userId={U} date={D} />
    </QueryClientProvider>,
  );
}

beforeAll(() => {
  initI18n({ location: { bn, en } }, 'en');
});
beforeEach(() => {
  useSession.setState({ permissions: new Set(['attendance.view']), flags: { 'module.location': true }, branchFlags: null });
});
afterEach(async () => {
  cleanup();
  setFormatPrefs({ locale: 'en', bnDigits: false });
  await act(() => i18n.changeLanguage('en'));
});

describe('TrackingGapsPanel', () => {
  it('lists GPS-off and silent intervals in time order with minutes, time range and reason; an open one says so', () => {
    view();
    const panel = screen.getByTestId('tracking-gaps');
    expect(within(panel).getByTestId('gaps-gps-off')).toHaveTextContent('GPS off 19m');
    expect(within(panel).getByTestId('gaps-silent')).toHaveTextContent('Silent 25m');
    const rows = within(panel).getAllByTestId('tracking-interval');
    expect(rows.map((r) => r.dataset.kind)).toEqual(['gps_off', 'silent']);
    expect(rows[0]).toHaveTextContent(en.tracking.reason.gps_off);
    expect(rows[0]).toHaveTextContent('11:10 AM – 11:29 AM');
    expect(rows[0]!.dataset.open).toBe('false');
    expect(rows[1]).toHaveTextContent(en.tracking.reason.silent);
    expect(rows[1]).toHaveTextContent(en.tracking.gaps.open);
    expect(rows[1]!.dataset.open).toBe('true');
  });

  it('shows the alerts raised (closed by GPS on) and what the phone reported, skipping an unknown kind', () => {
    view();
    const inc = screen.getByTestId('tracking-incident');
    expect(inc).toHaveTextContent(en.tracking.incident.gps_off);
    expect(inc).toHaveTextContent(en.tracking.incident.by.gps_on);
    const states = screen.getByTestId('tracking-states');
    expect(within(states).getAllByRole('listitem')).toHaveLength(2);
    expect(states).toHaveTextContent(en.tracking.event.gps_off);
    expect(states).toHaveTextContent(en.tracking.event.gps_on);
  });

  it('says "no gap" on a clean day', () => {
    view({ ...gaps, gpsOffMin: 0, silentMin: 0, intervals: [], states: [], incidents: [] });
    expect(screen.getByTestId('gaps-none')).toHaveTextContent(en.tracking.gaps.noneShort);
    expect(screen.getByText(en.tracking.gaps.none)).toBeInTheDocument();
  });

  it('is hidden with the location module off or without location.view / attendance.view', () => {
    useSession.setState({ flags: { 'module.location': false } });
    const a = view();
    expect(screen.queryByTestId('tracking-gaps')).toBeNull();
    a.unmount();
    useSession.setState({ permissions: new Set(['customer.view']), flags: { 'module.location': true } });
    view();
    expect(screen.queryByTestId('tracking-gaps')).toBeNull();
  });

  it('reads in Bangla', async () => {
    await act(() => i18n.changeLanguage('bn'));
    setFormatPrefs({ locale: 'bn', bnDigits: true });
    view();
    expect(screen.getByRole('heading', { name: bn.tracking.gaps.title })).toBeInTheDocument();
    expect(screen.getAllByTestId('tracking-interval')[0]).toHaveTextContent(bn.tracking.reason.gps_off);
  });
});
