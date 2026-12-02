import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { initI18n, i18n } from '@/shared/i18n';
import { setFormatPrefs } from '@/shared/lib/format';
import { useSession } from '@/shared/auth/session';
import bn from '../i18n/bn.json';
import en from '../i18n/en.json';
import { OverridePanel } from '../components/override-panel';
import type { AttendanceDay } from '../api/attendance';

/** FR-W-082 (contract 1.60.0, FR-ATT-017): the override in the day drawer. Data is seeded into the query cache. */
const U = 'u1';
const D = '2026-12-01';
const day: AttendanceDay = {
  userId: U, businessDate: D, status: 'absent', firstIn: '2026-12-01T03:05:00.000Z', countedPresent: false, flags: ['overridden'],
  override: { status: 'absent', reason: 'অফিসে ছিল না, ফোন থেকে হাজিরা দিয়েছে', byName: 'Super Admin', at: '2026-12-02T05:00:00.000Z' },
  overrideHistory: [{ at: '2026-12-02T05:00:00.000Z', byName: 'Super Admin', from: null, to: 'absent', reason: 'অফিসে ছিল না, ফোন থেকে হাজিরা দিয়েছে' }],
  erpSync: { state: 'refused', code: 'LOCKED', message: 'Payroll finalized', at: '2026-12-02T05:01:00.000Z' },
};

function view(d: AttendanceDay | undefined = day) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity, enabled: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <OverridePanel userId={U} name="Rakib" date={D} day={d} />
    </QueryClientProvider>,
  );
}

beforeAll(() => {
  initI18n({ attendance: { bn, en } }, 'en');
});
beforeEach(() => {
  useSession.setState({ permissions: new Set(['attendance.view']), flags: { 'module.attendance': true }, branchFlags: null });
});
afterEach(async () => {
  cleanup();
  setFormatPrefs({ locale: 'en', bnDigits: false });
  await act(() => i18n.changeLanguage('en'));
});

describe('OverridePanel', () => {
  it('shows the badge, what the day counts as, the reason in Bangla, by and the ERP refusal', () => {
    view();
    const cur = screen.getByTestId('override-current');
    expect(within(cur).getByTestId('override-badge')).toHaveTextContent('Admin override');
    expect(screen.getByTestId('override-status')).toHaveTextContent('Absent');
    expect(within(cur).getByText(/অফিসে ছিল না/)).toHaveAttribute('lang', 'bn');
    expect(cur).toHaveTextContent('Super Admin');
    const erp = screen.getByTestId('override-erp');
    expect(erp).toHaveAttribute('data-state', 'refused');
    expect(erp).toHaveTextContent('ERP: refused');
    expect(erp).toHaveTextContent('Payroll of that month is finalized in the ERP — Payroll finalized');
    expect(within(screen.getByTestId('override-history')).getAllByRole('listitem')).toHaveLength(1);
    // no attendance.override: no action
    expect(screen.queryByRole('button', { name: /Override/ })).toBeNull();
  });

  it('is hidden for a day never overridden when the user cannot override', () => {
    view({ userId: U, businessDate: D, status: 'present', override: null, overrideHistory: [] });
    expect(screen.queryByTestId('override-panel')).toBeNull();
  });

  it('with attendance.override: the dialog offers auto, names the staff and the date, needs a reason of 5', async () => {
    useSession.setState({ permissions: new Set(['attendance.view', 'attendance.override']) });
    view();
    fireEvent.click(screen.getByRole('button', { name: 'Override the day of Rakib' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(/^Rakib · .*2026$/)).toBeInTheDocument();
    const select = within(dialog).getByLabelText(/New status/) as HTMLSelectElement;
    expect([...select.options].map((o) => o.value)).toEqual(['auto', 'present', 'half_day', 'leave', 'holiday', 'weekly_off']);
    expect(within(dialog).getByTestId('override-preview')).toHaveTextContent(/override on Rakib's .* is removed/);
    fireEvent.change(select, { target: { value: 'half_day' } });
    expect(within(dialog).getByTestId('override-preview')).toHaveTextContent(/Rakib on .* will count as: Half day\./);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save override' }));
    expect(await within(dialog).findByText('Write at least 5 characters.')).toBeInTheDocument();
  });

  it('speaks Bangla', async () => {
    setFormatPrefs({ locale: 'bn', bnDigits: true });
    await act(() => i18n.changeLanguage('bn'));
    view();
    expect(screen.getByTestId('override-status')).toHaveTextContent('অনুপস্থিত');
    expect(screen.getByTestId('override-badge')).toHaveTextContent('অ্যাডমিন পরিবর্তন');
  });
});
