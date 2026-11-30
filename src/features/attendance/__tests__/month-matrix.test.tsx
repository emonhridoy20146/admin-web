import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { act, cleanup, render, screen, within } from '@testing-library/react';
import { initI18n, i18n } from '@/shared/i18n';
import { setFormatPrefs } from '@/shared/lib/format';
import { TooltipProvider } from '@radix-ui/react-tooltip';
import bn from '../i18n/bn.json';
import en from '../i18n/en.json';
import { MonthMatrix } from '../components/month-matrix';
import { DEFAULT_LATE_RULES, index } from '../model/attendance';
import type { AttendanceDay, SummaryRow } from '../api/attendance';

beforeAll(() => {
  initI18n({ attendance: { bn, en } }, 'en');
});
afterEach(async () => {
  cleanup();
  setFormatPrefs({ locale: 'en', bnDigits: false });
  await act(() => i18n.changeLanguage('en'));
});

const days: AttendanceDay[] = [
  { userId: 'u1', businessDate: '2026-11-02', status: 'late', lateMin: 20, lateKind: 'small' },
  { userId: 'u1', businessDate: '2026-11-03', status: 'late', lateMin: 125, lateKind: 'big', halfDay: true, flags: ['half_day'] },
  { userId: 'u1', businessDate: '2026-11-04', status: 'present', lateMin: 0, lateKind: 'none' },
];
// the contract's example: 4 small and 3 big lates → 1 + 1.5 = 2.5 days
const row: SummaryRow = { userId: 'u1', present: 20, late: 7, smallLateCount: 4, bigLateCount: 3, bigLateHalfDays: 3, smallLateAbsences: 1, bigLateAbsentDays: 1.5, lateDeductionDays: 2.5, lateAbsences: 2 };

function view(summary: SummaryRow = row) {
  return render(
    <TooltipProvider>
      <MonthMatrix staff={[{ id: 'u1', name: 'Rakib' }]} days={['2026-11-02', '2026-11-03', '2026-11-04']} byUser={index(days)} summary={new Map([['u1', summary]])} rules={DEFAULT_LATE_RULES} today="2026-11-04" onPick={() => {}} />
    </TooltipProvider>,
  );
}

/** FR-W-076 (contract 1.55.0, FR-ATT-015): the month's late columns. */
describe('MonthMatrix late tiers', () => {
  it('shows small lates with n of 3, big lates, half days and the deduction in half days', () => {
    view();
    for (const h of ['Small lates', 'Big lates', 'Half days', 'Late deduction']) expect(screen.getByRole('columnheader', { name: h })).toBeInTheDocument();
    expect(screen.getByTestId('small-lates')).toHaveTextContent('4 (1/3)');
    expect(screen.getByTestId('big-lates')).toHaveTextContent('3');
    expect(screen.getByTestId('half-days')).toHaveTextContent('3');
    expect(screen.getByTestId('late-deduction')).toHaveTextContent('2.5 days');
  });

  it('marks a half duty day in the grid with more than colour', () => {
    view();
    const cell = document.querySelector('[data-half-day]') as HTMLElement;
    expect(cell).not.toBeNull();
    expect(within(cell).getByText('½')).toBeInTheDocument();
    expect(cell).toHaveTextContent('Half duty');
  });

  it('says it in Bangla with Bangla digits: ১.৫ দিন', async () => {
    setFormatPrefs({ locale: 'bn', bnDigits: true });
    await act(() => i18n.changeLanguage('bn'));
    view({ ...row, smallLateCount: 2, smallLateAbsences: 0, bigLateCount: 3, bigLateHalfDays: 3, bigLateAbsentDays: 1.5, lateDeductionDays: 1.5 });
    expect(screen.getByTestId('late-deduction')).toHaveTextContent('১.৫ দিন');
    expect(screen.getByTestId('small-lates')).toHaveTextContent('২ (২/৩)');
  });

  it('shows dashes when there is nothing to deduct', () => {
    view({ userId: 'u1', late: 0, smallLateCount: 0, bigLateCount: 0, bigLateHalfDays: 0, lateDeductionDays: 0 });
    expect(screen.getByTestId('late-deduction')).toHaveTextContent('—');
    expect(screen.getByTestId('small-lates')).toHaveTextContent('—');
  });
});
