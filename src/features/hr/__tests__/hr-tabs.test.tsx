import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { initI18n, i18n } from '@/shared/i18n';
import { TooltipProvider } from '@/shared/ui/primitives';
import { setFormatPrefs } from '@/shared/lib/format';
import { useSession } from '@/shared/auth/session';
import { registerFeatures, staffTabs } from '@/shared/feature/registry';
import bn from '../i18n/bn.json';
import en from '../i18n/en.json';
import { hrManifest } from '../manifest';
import { HrPayslipTab, HrAdvanceTab } from '../components/payslip-tab';
import { HrAttendanceTab } from '../components/attendance-tab';
import { HrOffNote } from '../components/hr-common';
import type { HrMonth, HrPayslips } from '../model/hr';

/**
 * FR-W-081 (contract 1.59.1): the staff drawer's ERP HR tabs read the ERP's figures as they are and explain them.
 * Time is pinned to 30 Nov 2026, Dhaka (CLAUDE.md §6); data is seeded into the query cache.
 */
const U = 'u1';
const slips: HrPayslips = {
  month: '2026-10', linked: true, erpFetchedAt: '2026-11-30T05:00:00.000Z', stale: false,
  items: [{
    month: '2026-10', status: 'draft', finalizedAt: null,
    components: [{ key: 'basic_salary', amountPoisha: 1_200_000 }, { key: 'festival_bonus', amountPoisha: 600_000 }],
    grossPoisha: 1_800_000, perDayRatePoisha: 60_000,
    attendance: { daysInMonth: 31, notEmployedDays: 0, absentDays: 2, halfDays: 1, smallLates: 3, smallLateDeductionDays: 1, holidays: 0, weeklyOffs: 4, offDayDuties: 1, pendingDays: 0 },
    deductions: { absentPoisha: 120_000, halfDayPoisha: 30_000, latePoisha: 60_000, notEmployedPoisha: 0, totalPoisha: 210_000, appliedPoisha: 210_000, capped: false },
    additions: { offDayPayPoisha: 30_000, performanceBonusPoisha: 0, overtimeBonusPoisha: 0, totalPoisha: 30_000 },
    advance: { outstandingPoisha: 300_000, plannedPoisha: 100_000, deductionPoisha: 100_000, carriedForwardPoisha: 200_000 },
    netPoisha: 1_520_000, paidPoisha: 0, unpaidPoisha: 1_520_000, updatedAt: null,
  }],
  advances: { outstandingPoisha: 300_000, advancedPoisha: 500_000, recoveredPoisha: 200_000, plannedNextDeductionPoisha: 100_000, items: [{ id: '41', date: '2026-08-10', amountPoisha: 500_000, plannedMonthlyDeductionPoisha: 100_000, notes: 'family' }] },
};
const month: HrMonth = {
  month: '2026-11', source: 'erp', reason: null, erpFetchedAt: '2026-11-30T05:00:00.000Z', stale: true,
  days: [
    { businessDate: '2026-11-13', status: 'half_day', dayKind: 'working', holidayName: null, shiftStart: '10:00', shiftEnd: '19:00', firstIn: '2026-11-13T12:30:00+06:00', lastOut: '2026-11-13T19:00:00+06:00', lateMin: 150, lateKind: 'big', halfDay: true, offDayDuty: false, overtimeMin: 0, planChoice: null, source: 'app', corrected: false, correction: null, locked: false },
    { businessDate: '2026-11-14', status: 'off_day_duty', dayKind: 'weekly_off', holidayName: null, shiftStart: '10:00', shiftEnd: '19:00', firstIn: '2026-11-14T10:05:00+06:00', lastOut: '2026-11-14T21:40:00+06:00', lateMin: 0, lateKind: 'none', halfDay: false, offDayDuty: true, overtimeMin: 40, planChoice: 'work', source: 'correction', corrected: true, correction: { reason: 'Forgot to work out', byName: 'Mahmudul Hasan', at: null }, locked: false },
  ],
  summary: { presentDays: 20, absentDays: 1, halfDays: 1, manualHalfDays: 0, holidays: 1, weeklyOffs: 3, offDayDuties: 1, pendingDays: 0, smallLates: 3, bigLates: 1, lateDeductionDays: 1, overtimeNormalMin: 10, overtimeOffDayMin: 40, overtimeDays: 2, payableDays: 27.5, offDayDutyRate: '300.00', offDayDutyPayPoisha: 30_000, locked: false },
};

function view(ui: React.ReactNode, seed: (qc: QueryClient) => void = () => {}) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
  seed(qc);
  return render(
    <QueryClientProvider client={qc}>
      <TooltipProvider>{ui}</TooltipProvider>
    </QueryClientProvider>,
  );
}

beforeAll(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-11-30T12:00:00+06:00'));
  initI18n({ hr: { bn, en } }, 'en');
});
afterAll(() => vi.useRealTimers());
beforeEach(() => {
  useSession.setState({ user: { id: 'sa', role: 'super_admin' } as never, permissions: new Set(['attendance.view', 'payroll.view', 'settings.manage']), flags: { 'module.attendance': true }, branchFlags: null });
});
afterEach(async () => {
  cleanup();
  setFormatPrefs({ locale: 'en', bnDigits: false });
  await act(() => i18n.changeLanguage('en'));
});

describe('Salary tab', () => {
  it('opens last month and explains each deduction as per-day rate × days with the ERP amount', () => {
    view(<HrPayslipTab userId={U} name="Rahim" branchId={null} />, (qc) => qc.setQueryData(['hr', 'payslips', { userId: U, month: '2026-10' }], slips));
    expect(screen.getByTestId('hr-month')).toHaveTextContent('October 2026');
    const item = screen.getByTestId('hr-payslip-item');
    expect(within(item).getByTestId('hr-payslip-status')).toHaveTextContent('Draft');
    expect(within(item).getByTestId('hr-per-day')).toHaveTextContent('Per day ৳600 = ৳18,000 ÷ 30');
    expect(within(item).getByTestId('hr-ded-absent')).toHaveTextContent(`${en.payslip.ded.absent}৳600 × 2 day(s)−৳1,200`);
    expect(within(item).getByTestId('hr-ded-halfDay')).toHaveTextContent('৳600 × 0.5 day(s)−৳300');
    expect(within(item).getByTestId('hr-ded-late')).toHaveTextContent('৳600 × 1 day(s)−৳600');
    expect(within(item).queryByTestId('hr-ded-notEmployed')).toBeNull();
    expect(within(item).getByTestId('hr-add-offDayPay')).toHaveTextContent('+৳300');
    expect(within(item).getByTestId('hr-advance-cut')).toHaveTextContent('−৳1,000');
    expect(within(item).getByTestId('hr-net')).toHaveTextContent('৳15,200');
    expect(within(item).getByTestId('hr-unpaid')).toHaveTextContent('৳15,200');
    // an unknown ERP component is shown by its key
    expect(item).toHaveTextContent('festival_bonus');
    expect(screen.getByText(en.payslip.readOnly)).toBeInTheDocument();
  });

  it('says so when the ERP has no payroll for the month', () => {
    view(<HrPayslipTab userId={U} name="Rahim" branchId={null} />, (qc) => qc.setQueryData(['hr', 'payslips', { userId: U, month: '2026-10' }], { ...slips, items: [] }));
    expect(screen.getByText(en.payslip.none)).toBeInTheDocument();
  });

  it('reads in Bangla', async () => {
    await act(() => i18n.changeLanguage('bn'));
    setFormatPrefs({ locale: 'bn', bnDigits: true });
    view(<HrPayslipTab userId={U} name="রহিম" branchId={null} />, (qc) => qc.setQueryData(['hr', 'payslips', { userId: U, month: '2026-10' }], slips));
    expect(screen.getByTestId('hr-ded-absent')).toHaveTextContent('৳৬০০ × ২ দিন');
    expect(screen.getByText(bn.payslip.readOnly)).toBeInTheDocument();
  });
});

describe('Advance tab', () => {
  it('shows the balance and each advance with its monthly cut', () => {
    view(<HrAdvanceTab userId={U} name="Rahim" branchId={null} />, (qc) => qc.setQueryData(['hr', 'payslips', { userId: U, month: '2026-11' }], slips));
    expect(screen.getByTestId('hr-adv-outstanding')).toHaveTextContent('৳3,000');
    expect(screen.getByTestId('hr-adv-plannedNext')).toHaveTextContent('৳1,000');
    expect(screen.getByTestId('hr-advance-item')).toHaveTextContent('৳1,000 cut per month');
    expect(screen.getByTestId('hr-advance-item')).toHaveTextContent('family');
  });
});

describe('ERP attendance tab', () => {
  it('shows the source, last ERP data, deduction and payable days, and each day with its badges', () => {
    view(<HrAttendanceTab userId={U} name="Rahim" branchId={null} />, (qc) => qc.setQueryData(['hr', 'attendance', { userId: U, month: '2026-11' }], month));
    expect(screen.getByTestId('hr-source-badge')).toHaveTextContent(en.source.erp);
    expect(screen.getByText(en.stale)).toBeInTheDocument();
    expect(screen.getByTestId('hr-deduction-days')).toHaveTextContent('2.5');
    expect(screen.getByTestId('hr-deduction-days')).toHaveTextContent('1 absent + 0.5 half-day + 1 late');
    expect(screen.getByTestId('hr-payable-days')).toHaveTextContent('27.5');
    const days = screen.getAllByTestId('hr-day');
    expect(days.map((d) => d.dataset.status)).toEqual(['half_day', 'off_day_duty']);
    expect(days[1]).toHaveTextContent('Corrected by Mahmudul Hasan: Forgot to work out');
    expect(days[1]).toHaveTextContent(en.attendance.plan.work);
    expect(screen.getByTestId('hr-rules-help')).toHaveTextContent(en.rules.smallLates);
  });
});

describe('HR switched off (403 FEATURE_DISABLED)', () => {
  it('tells a super admin where to turn it on', () => {
    view(<HrOffNote />);
    expect(screen.getByTestId('hr-off')).toHaveTextContent(en.off.title);
    expect(screen.getByRole('link', { name: en.off.settings })).toHaveAttribute('href', expect.stringMatching(/^\/admin\/settings\/?$/));
  });
  it('shows nothing of it to anyone else', () => {
    useSession.setState({ user: { id: 'bm', role: 'branch_manager' } as never });
    view(<HrOffNote compact />);
    expect(screen.queryByTestId('hr-off')).toBeNull();
  });
});

describe('staff drawer tabs (extension point)', () => {
  it('adds only the tabs whose permission is held, in order, and none with the attendance module off', () => {
    registerFeatures([hrManifest]);
    const gate = (perms: string[], on = true) => ({ can: (k?: string | readonly string[]) => !k || (typeof k === 'string' ? perms.includes(k) : k.some((x) => perms.includes(x))), flag: () => on });
    expect(staffTabs(gate(['attendance.view', 'payroll.view', 'target.view', 'attendance.manage'])).map((t) => t.id)).toEqual(['hr-attendance', 'hr-payslip', 'hr-advance', 'hr-target', 'hr-rules']);
    expect(staffTabs(gate(['attendance.view', 'target.view'])).map((t) => t.id)).toEqual(['hr-attendance', 'hr-target']);
    expect(staffTabs(gate(['attendance.view'], false))).toEqual([]);
  });
});
