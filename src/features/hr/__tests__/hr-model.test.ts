import { describe, expect, it } from 'vitest';
import { ApiError } from '@/shared/api/problem';
import {
  additionLines, componentLabel, deductionLines, dayMarks, dayStatus, erpRejected, isErpDown, isHrOff, isNotLinked, monthParam, parseRulesDraft,
  parseSort, parseTargetDraft, payState, payrollTotals, pctRatio, rulesDraftFrom, shiftMonth, sortPerf, teamRows, payrollRows, type TeamPerfItem, type TeamPayrollItem, type HrDay, type HrPayslip, type HrPerformance, type PerfRow,
} from '../model/hr';

/** FR-W-081 (contract 1.59.1, field-api 05-api-contract §3.9t): the ERP HR screens' pure rules. */
const slip: HrPayslip = {
  month: '2026-10', status: 'finalized', finalizedAt: '2026-11-03T06:00:00.000Z',
  components: [{ key: 'basic_salary', amountPoisha: 1_200_000 }, { key: 'house_rent_allowance', amountPoisha: 600_000 }],
  grossPoisha: 1_800_000, perDayRatePoisha: 60_000,
  attendance: { daysInMonth: 31, notEmployedDays: 0, absentDays: 1, halfDays: 1, smallLates: 3, smallLateDeductionDays: 1, holidays: 1, weeklyOffs: 4, offDayDuties: 1, pendingDays: 0 },
  deductions: { absentPoisha: 60_000, halfDayPoisha: 30_000, latePoisha: 60_000, notEmployedPoisha: 0, totalPoisha: 150_000, appliedPoisha: 150_000, capped: false },
  additions: { offDayPayPoisha: 30_000, performanceBonusPoisha: 0, overtimeBonusPoisha: 0, totalPoisha: 30_000 },
  advance: { outstandingPoisha: 350_000, plannedPoisha: 100_000, deductionPoisha: 100_000, carriedForwardPoisha: 250_000 },
  netPoisha: 1_580_000, paidPoisha: 1_000_000, unpaidPoisha: 580_000, updatedAt: null,
};

describe('errors', () => {
  it('reads FEATURE_DISABLED, NOT_LINKED_TO_ERP, ERP_REJECTED and ERP_UNAVAILABLE', () => {
    expect(isHrOff(new ApiError({ status: 403, code: 'FEATURE_DISABLED', details: { feature: 'erp.hrSync' } }))).toBe(true);
    expect(isHrOff(new ApiError({ status: 403, code: 'FORBIDDEN' }))).toBe(false);
    expect(isNotLinked(new ApiError({ status: 409, code: 'INVALID_STATE', details: { reason: 'NOT_LINKED_TO_ERP' } }))).toBe(true);
    expect(isNotLinked(new ApiError({ status: 409, code: 'INVALID_STATE', details: { reason: 'OTHER' } }))).toBe(false);
    expect(erpRejected(new ApiError({ status: 422, code: 'BUSINESS_RULE', details: { rule: 'ERP_REJECTED', erpCode: 'NOT_OFF_DAY', message: 'Not an off day' } }))).toEqual({ erpCode: 'NOT_OFF_DAY', message: 'Not an off day' });
    expect(erpRejected(new ApiError({ status: 422, code: 'BUSINESS_RULE', details: { rule: 'OFF_DAY_PLAN_WINDOW' } }))).toBeNull();
    expect(isErpDown(new ApiError({ status: 503, code: 'ERP_UNAVAILABLE' }))).toBe(true);
    expect(isHrOff(new Error('x'))).toBe(false);
  });
});

describe('months', () => {
  it('steps across years and keeps the URL month within range', () => {
    expect(shiftMonth('2026-12', 1)).toBe('2027-01');
    expect(shiftMonth('2026-01', -1)).toBe('2025-12');
    expect(monthParam('2026-13', '2026-12')).toBe('2026-12');
    expect(monthParam('2027-01', '2026-12')).toBe('2026-12');
    expect(monthParam('2027-01', '2026-12', true)).toBe('2027-01');
    expect(monthParam('2026-10', '2026-12')).toBe('2026-10');
  });
});

describe('days', () => {
  const day = (p: Partial<HrDay>): HrDay => ({
    businessDate: '2026-11-13', status: 'present', dayKind: 'working', holidayName: null, shiftStart: '10:00', shiftEnd: '19:00', firstIn: null, lastOut: null,
    lateMin: 0, lateKind: 'none', halfDay: false, offDayDuty: false, overtimeMin: 0, planChoice: null, source: 'app', corrected: false, correction: null, locked: false, ...p,
  });
  it('maps the ERP status to a badge key; an unknown one stays as it is', () => {
    expect(dayStatus(day({ status: 'half_day' }))).toBe('hr_half_day');
    expect(dayStatus(day({ status: 'off_day_duty' }))).toBe('hr_off_day_duty');
    expect(dayStatus(day({ status: 'strike' }))).toBe('strike');
  });
  it('marks late kind; a half-day mark only when the status does not say it already', () => {
    expect(dayMarks(day({ status: 'half_day', lateKind: 'big', halfDay: true }))).toEqual(['late_big']);
    expect(dayMarks(day({ status: 'present', lateKind: 'small' }))).toEqual(['late_small']);
    expect(dayMarks(day({ status: 'present', offDayDuty: true }))).toEqual(['hr_off_day_duty']);
  });
});

describe('payslip', () => {
  it('explains each deduction as per-day rate × days with the ERP amount (half day = ½ day)', () => {
    expect(deductionLines(slip)).toEqual([
      { key: 'absent', days: 1, ratePoisha: 60_000, amountPoisha: 60_000 },
      { key: 'halfDay', days: 0.5, ratePoisha: 60_000, amountPoisha: 30_000 },
      { key: 'late', days: 1, ratePoisha: 60_000, amountPoisha: 60_000 },
    ]);
    expect(additionLines(slip)).toEqual([{ key: 'offDayPay', amountPoisha: 30_000 }]);
  });
  it('tells paid, unpaid and partly paid apart', () => {
    expect(payState(slip)).toBe('pay_partly');
    expect(payState({ paidPoisha: 0, unpaidPoisha: 5 })).toBe('pay_unpaid');
    expect(payState({ paidPoisha: 5, unpaidPoisha: 0 })).toBe('pay_paid');
  });
  it('names known salary components and leaves unknown ones as the ERP key', () => {
    expect(componentLabel('basic_salary')).toBe('payslip.component.basic_salary');
    expect(componentLabel('festival_bonus')).toBeNull();
  });
  it('adds up the payroll overview (ERP figures only) and counts people without payroll', () => {
    const t = payrollTotals([
      { userId: 'a', name: 'A', slip, state: 'ok' },
      { userId: 'b', name: 'B', slip: { ...slip, status: 'draft', paidPoisha: 1_580_000, unpaidPoisha: 0 }, state: 'ok' },
      { userId: 'c', name: 'C', slip: null, state: 'none' },
      { userId: 'd', name: 'D', slip: null, state: 'not_linked' },
      { userId: 'e', name: 'E', slip: null, state: 'loading' },
    ]);
    expect(t).toEqual({ netPoisha: 3_160_000, unpaidPoisha: 580_000, finalized: 1, draft: 1, unpaid: 1, none: 2 });
  });
});

describe('targets', () => {
  it('takes whole taka (Bangla digits too) as poisha; empty is no target; both empty removes', () => {
    expect(parseTargetDraft({ sales: '১,০০,০০০', collection: '50000', notes: ' Eid ' }, '2026-12')).toEqual({
      body: { month: '2026-12', salesTargetPoisha: 10_000_000, collectionTargetPoisha: 5_000_000, notes: 'Eid' }, errors: {}, removes: false,
    });
    expect(parseTargetDraft({ sales: '', collection: '', notes: '' }, '2026-12')).toEqual({ body: { month: '2026-12', salesTargetPoisha: null, collectionTargetPoisha: null }, errors: {}, removes: true });
    expect(parseTargetDraft({ sales: '12.5', collection: '', notes: '' }, '2026-12').errors).toEqual({ sales: 'errors.number' });
    expect(parseTargetDraft({ sales: '', collection: '1000000000', notes: '' }, '2026-12').errors).toEqual({ collection: 'errors.tooBig' });
  });
  it('turns the ERP percentage into a ratio', () => {
    expect(pctRatio(41.15)).toBeCloseTo(0.4115);
    expect(pctRatio(null)).toBeNull();
  });
  it('makes one payroll row per person: payslip, none yet, not linked, and stale kept', () => {
    const base = { month: '2026-10', erpFetchedAt: null, stale: false, advances: { outstandingPoisha: 0, advancedPoisha: 0, recoveredPoisha: 0, plannedNextDeductionPoisha: 0, items: [] } };
    const user = (id: string) => ({ id, name: { bn: `ব ${id}`, en: `N ${id}` }, employeeCode: id, role: 'field_staff', branchCode: null });
    const slip = { status: 'finalized', netPoisha: 100, unpaidPoisha: 0 } as unknown as HrPayslip;
    const items: TeamPayrollItem[] = [
      { ...base, linked: true, items: [slip], user: user('1') },
      { ...base, linked: true, stale: true, items: [], user: user('2') },
      { ...base, linked: false, items: [], user: user('3') },
    ];
    expect(payrollRows(items, 'en').map((r) => [r.name, r.state, r.stale])).toEqual([['N 1', 'ok', false], ['N 2', 'none', true], ['N 3', 'not_linked', false]]);
    expect(payrollRows(items, 'en')[0]!.slip).toBe(slip);
    expect(payrollRows(undefined, 'bn')).toEqual([]);
  });
  it('makes one row per person of the team answer, a person without an ERP employee marked not linked', () => {
    const item = (id: string, linked: boolean, pct: number | null): TeamPerfItem => ({
      user: { id, name: { bn: `বাংলা ${id}`, en: `Name ${id}` }, employeeCode: id, role: 'field_staff', branchCode: 'B1' },
      linked, salesTargetPoisha: linked ? 100 : null, collectionTargetPoisha: null, salesPoisha: 50, collectionsPoisha: 0,
      salesAchievementPct: pct, collectionAchievementPct: null, fos: null,
    });
    const rows = teamRows([item('1', true, 50), item('2', false, null)], 'en');
    expect(rows.map((r) => [r.userId, r.name, r.state])).toEqual([['1', 'Name 1', 'ok'], ['2', 'Name 2', 'not_linked']]);
    expect(rows[0]!.perf?.salesAchievementPct).toBe(50);
    expect(rows[1]!.perf).toBeNull();
    expect(teamRows([item('1', true, 1)], 'bn')[0]!.name).toBe('বাংলা 1');
    expect(teamRows(undefined, 'en')).toEqual([]);
    expect(sortPerf(rows, '-salesPct').map((r) => r.userId)).toEqual(['1', '2']);
  });
  it('sorts by a column either way, rows without the number last, ties by name', () => {
    const perf = (s: number | null, c: number | null, sales = 0): HrPerformance => ({
      userId: '', month: '2026-11', linked: true, erpFetchedAt: null, stale: false, salesTargetPoisha: 1, collectionTargetPoisha: 1, notes: null,
      salesPoisha: sales, collectionsPoisha: 0, salesAchievementPct: s, collectionAchievementPct: c, branches: [],
    });
    const rows: PerfRow<HrPerformance>[] = [
      { userId: '1', name: 'Babul', perf: perf(50, 10, 500), state: 'ok' },
      { userId: '2', name: 'Anis', perf: perf(80, null, 800), state: 'ok' },
      { userId: '3', name: 'Chumki', perf: null, state: 'not_linked' },
      { userId: '4', name: 'Dipu', perf: perf(50, 90, 500), state: 'ok' },
    ];
    expect(sortPerf(rows, '-salesPct').map((r) => r.name)).toEqual(['Anis', 'Babul', 'Dipu', 'Chumki']);
    expect(sortPerf(rows, 'salesPct').map((r) => r.name)).toEqual(['Babul', 'Dipu', 'Anis', 'Chumki']);
    expect(sortPerf(rows, '-collectionPct').map((r) => r.name)).toEqual(['Dipu', 'Babul', 'Anis', 'Chumki']);
    expect(sortPerf(rows, 'name').map((r) => r.name)).toEqual(['Anis', 'Babul', 'Chumki', 'Dipu']);
    expect(parseSort('nonsense')).toEqual({ key: 'salesPct', desc: true });
  });
});

describe('shift and weekly off rules', () => {
  const rules = {
    userId: 'u', erpFetchedAt: null, stale: false, shift: { scope: 'branch' as const, start: '10:00', end: '19:00', graceMin: 10 },
    weeklyOffs: [5], weeklyOffsScope: 'branch' as const, offDayDutyRate: '300.00', offDayDutyRateIsDefault: true,
  };
  it('starts from what applies; branch rule = no own rule, default rate = empty', () => {
    expect(rulesDraftFrom(rules)).toEqual({ ownShift: false, start: '10:00', end: '19:00', grace: '10', ownOffs: false, offs: [5], rate: '' });
  });
  it('sends null to go back to the branch rule and the ERP default rate', () => {
    expect(parseRulesDraft(rulesDraftFrom(rules)).body).toEqual({ shift: null, weeklyOffs: null, offDayDutyRate: null });
  });
  it('sends the own shift, sorted unique off days and the rate', () => {
    const d = { ownShift: true, start: '09:00', end: '18:00', grace: '৫', ownOffs: true, offs: [5, 4, 5], rate: '400.50' };
    expect(parseRulesDraft(d).body).toEqual({ shift: { start: '09:00', end: '18:00', graceMin: 5 }, weeklyOffs: [4, 5], offDayDutyRate: '400.50' });
  });
  it('refuses a shift that ends before it starts, a bad grace, seven off days and a bad rate', () => {
    expect(parseRulesDraft({ ownShift: true, start: '18:00', end: '09:00', grace: '200', ownOffs: true, offs: [0, 1, 2, 3, 4, 5, 6], rate: 'abc' }).errors).toEqual({
      end: 'errors.endAfterStart', grace: 'errors.grace', offs: 'errors.tooManyOffs', rate: 'errors.rate',
    });
  });
});
