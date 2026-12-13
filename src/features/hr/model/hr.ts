/**
 * FR-W-081 (contract 1.59.1, field-api FR-HR-001..006, ADR-077): pure helpers of the ERP HR screens. Every amount,
 * percentage and day count is the ERP's; nothing here recomputes pay. The "× days" lines only explain an ERP amount
 * with the ERP's own per-day rate and day counts (owner rules: per day = gross ÷ 30, absent −1 day, big late = half
 * day, 3 small lates = 1 day).
 */
import { isApiError } from '@/shared/api/problem';
import { getFormatPrefs, pickText, toBnDigits, type Locale } from '@/shared/lib/format';
import type { components } from '@/shared/api/schema';

type S = components['schemas'];
export type HrDay = S['HrDay'];
export type HrMonth = S['HrAttendanceMonth'];
export type HrPayslip = S['HrPayslip'];
export type HrPayslips = S['HrPayslips'];
export type HrPerformance = S['HrPerformance'];
export type HrRules = S['HrRules'];

/** An ERP text value with digits (a shift time "10:00", a rate "300.00") in the reader's digits. */
export function erpText(s: string): string {
  return getFormatPrefs().bnDigits ? toBnDigits(s) : s;
}

// ---------- errors (05-api-contract §3.9t) ----------
/** 403 FEATURE_DISABLED: setting `erp.hrSync` is off → the HR screens are hidden. */
export function isHrOff(e: unknown): boolean {
  return isApiError(e) && e.status === 403 && e.code === 'FEATURE_DISABLED';
}
/** 409 INVALID_STATE `details.reason: NOT_LINKED_TO_ERP`: the person has no ERP employee. */
export function isNotLinked(e: unknown): boolean {
  return isApiError(e) && e.status === 409 && e.details?.reason === 'NOT_LINKED_TO_ERP';
}
/** 422 BUSINESS_RULE `ERP_REJECTED`: the ERP refused the write; its code and message are shown. */
export function erpRejected(e: unknown): { erpCode: string | null; message: string | null } | null {
  if (!isApiError(e) || e.status !== 422 || e.details?.rule !== 'ERP_REJECTED') return null;
  const s = (v: unknown) => (typeof v === 'string' && v ? v : null);
  return { erpCode: s(e.details.erpCode), message: s(e.details.message) };
}
/** 503 ERP_UNAVAILABLE: the ERP cannot be reached and nothing is cached. */
export function isErpDown(e: unknown): boolean {
  return isApiError(e) && e.status === 503;
}

// ---------- months ----------
export const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;
export function monthOf(day: string): string {
  return day.slice(0, 7);
}
export function shiftMonth(month: string, delta: number): string {
  const [y, m] = month.split('-').map(Number) as [number, number];
  const i = y * 12 + (m - 1) + delta;
  return `${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}`;
}
/** A valid `month` from the URL, never after the current month; else the current month. */
export function monthParam(raw: string, current: string, allowNext = false): string {
  if (!MONTH_RE.test(raw)) return current;
  const max = allowNext ? shiftMonth(current, 1) : current;
  return raw > max ? current : raw;
}

// ---------- attendance days ----------
const DAY_STATUSES = ['present', 'half_day', 'absent', 'holiday', 'weekly_off', 'off_day_duty', 'pending', 'not_employed'] as const;
/** The StatusBadge key of an ERP day (`hr_<status>`); an unknown status shows as it is. */
export function dayStatus(d: Pick<HrDay, 'status'>): string {
  return (DAY_STATUSES as readonly string[]).includes(d.status) ? `hr_${d.status}` : d.status;
}
/** Extra marks on a day besides its status: late kind, off-day duty on a present day, overtime, corrected, locked. */
export function dayMarks(d: HrDay): string[] {
  const out: string[] = [];
  if (d.lateKind === 'small') out.push('late_small');
  if (d.lateKind === 'big') out.push('late_big');
  if (d.halfDay && d.status !== 'half_day') out.push('half_day');
  if (d.offDayDuty && d.status !== 'off_day_duty') out.push('hr_off_day_duty');
  return out;
}

// ---------- payslip ----------
export interface DeductionLine {
  key: 'absent' | 'halfDay' | 'late' | 'notEmployed';
  /** ERP day count behind the amount (a half day counts ½) */
  days: number;
  ratePoisha: number;
  amountPoisha: number;
}
/**
 * The deductions of a payslip, each with the per-day rate and the days the ERP counted, so the office can read
 * "৳580.65 × 1 day". `amountPoisha` is always the ERP's figure; lines the ERP did not deduct are left out.
 */
export function deductionLines(p: HrPayslip): DeductionLine[] {
  const rate = p.perDayRatePoisha;
  const a = p.attendance;
  const lines: DeductionLine[] = [
    { key: 'absent', days: a.absentDays, ratePoisha: rate, amountPoisha: p.deductions.absentPoisha },
    { key: 'halfDay', days: a.halfDays / 2, ratePoisha: rate, amountPoisha: p.deductions.halfDayPoisha },
    { key: 'late', days: a.smallLateDeductionDays, ratePoisha: rate, amountPoisha: p.deductions.latePoisha },
    { key: 'notEmployed', days: a.notEmployedDays, ratePoisha: rate, amountPoisha: p.deductions.notEmployedPoisha },
  ];
  return lines.filter((l) => l.amountPoisha !== 0 || l.days !== 0);
}
export function additionLines(p: HrPayslip): { key: 'offDayPay' | 'performanceBonus' | 'overtimeBonus'; amountPoisha: number }[] {
  const x = p.additions;
  return (
    [
      { key: 'offDayPay', amountPoisha: x.offDayPayPoisha },
      { key: 'performanceBonus', amountPoisha: x.performanceBonusPoisha },
      { key: 'overtimeBonus', amountPoisha: x.overtimeBonusPoisha },
    ] as const
  ).filter((l) => l.amountPoisha !== 0);
}
/** paid | unpaid | partly_paid — from the ERP's paid and unpaid amounts. */
export function payState(p: Pick<HrPayslip, 'paidPoisha' | 'unpaidPoisha'>): 'pay_paid' | 'pay_unpaid' | 'pay_partly' {
  if (p.unpaidPoisha <= 0) return 'pay_paid';
  return p.paidPoisha > 0 ? 'pay_partly' : 'pay_unpaid';
}
const COMPONENTS = ['basic_salary', 'house_rent_allowance', 'medical_allowance', 'transport_allowance', 'mobile_allowance', 'other_allowance'];
/** i18n key of a salary component; an unknown ERP key is shown as it is (`null`). */
export function componentLabel(key: string): string | null {
  return COMPONENTS.includes(key) ? `payslip.component.${key}` : null;
}

// ---------- targets ----------
export const PERF_SORTS = ['name', 'salesPct', 'collectionPct', 'sales', 'collections'] as const;
export type PerfSort = (typeof PERF_SORTS)[number];
/** GET /hr/performance (1.62.0): the whole team's ERP month from one ERP call, with the field month next to it. */
export type TeamPerf = S['HrTeamPerformance'];
export type TeamPerfItem = TeamPerf['items'][number];
type PerfFigures = Pick<HrPerformance, 'salesAchievementPct' | 'collectionAchievementPct' | 'salesPoisha' | 'collectionsPoisha'>;
export interface PerfRow<P extends PerfFigures = TeamPerfItem> {
  userId: string;
  name: string;
  perf: P | null;
  /** NOT_LINKED_TO_ERP, an error, or still loading */
  state: 'ok' | 'not_linked' | 'error' | 'loading';
}
/** One row per person of the team answer; a person without an ERP employee keeps their row, marked not linked. */
export function teamRows(items: TeamPerfItem[] | undefined, locale: Locale): PerfRow[] {
  return (items ?? []).map((i) => ({ userId: i.user.id, name: pickText(i.user.name, locale), perf: i.linked ? i : null, state: i.linked ? 'ok' : 'not_linked' }));
}
/** A table sort ("-salesPct" = highest first) → a known key and direction; unknown → highest sales % first. */
export function parseSort(raw: string): { key: PerfSort; desc: boolean } {
  const desc = raw.startsWith('-');
  const key = raw.replace(/^-/, '') as PerfSort;
  return (PERF_SORTS as readonly string[]).includes(key) ? { key, desc } : { key: 'salesPct', desc: true };
}
/**
 * Sort by a column. Rows without the number (no target, not linked, not loaded) always go last, whichever the
 * direction; ties and names by name.
 */
export function sortPerf<R extends PerfRow<PerfFigures>>(rows: R[], sort: string, collator: Intl.Collator = new Intl.Collator('en')): R[] {
  const { key, desc } = parseSort(sort);
  const val = (r: R): number | null => {
    const p = r.perf;
    if (!p) return null;
    const v = { name: 0, salesPct: p.salesAchievementPct, collectionPct: p.collectionAchievementPct, sales: p.salesPoisha, collections: p.collectionsPoisha }[key];
    return v ?? null;
  };
  const byName = (a: R, b: R) => collator.compare(a.name, b.name);
  return [...rows].sort((a, b) => {
    if (key === 'name') return desc ? byName(b, a) : byName(a, b);
    const x = val(a);
    const y = val(b);
    if (x == null || y == null) return x == null && y == null ? byName(a, b) : x == null ? 1 : -1;
    return (desc ? y - x : x - y) || byName(a, b);
  });
}
/** ERP achievement percentage → ratio for the progress bar (null without a target). */
export function pctRatio(pct: number | null | undefined): number | null {
  return pct == null ? null : pct / 100;
}

const BN = '০১২৩৪৫৬৭৮৯';
const ascii = (s: string) => s.replace(/[০-৯]/g, (c) => String(BN.indexOf(c))).replace(/[,\s]/g, '').trim();
/** Largest monthly target the form takes (৳10 crore), a guard against an extra zero typed by mistake. */
export const MAX_MONTH_TAKA = 100_000_000;
export interface TargetDraft {
  sales: string;
  collection: string;
  notes: string;
}
export type TargetBody = { month: string; salesTargetPoisha: number | null; collectionTargetPoisha: number | null; notes?: string };
/**
 * Whole taka (Bangla digits allowed) → poisha; empty → null (no target). Both empty removes the month's target, as
 * the ERP does. One total per person: the ERP splits nothing by branch (owner rule).
 */
export function parseTargetDraft(d: TargetDraft, month: string): { body?: TargetBody; errors: Partial<Record<keyof TargetDraft, string>>; removes: boolean } {
  const errors: Partial<Record<keyof TargetDraft, string>> = {};
  const one = (raw: string, k: 'sales' | 'collection'): number | null => {
    const v = ascii(raw);
    if (!v) return null;
    if (!/^\d+$/.test(v)) errors[k] = 'errors.number';
    else if (Number(v) > MAX_MONTH_TAKA) errors[k] = 'errors.tooBig';
    return Number(v) * 100;
  };
  const sales = one(d.sales, 'sales');
  const collection = one(d.collection, 'collection');
  if (d.notes.trim().length > 500) errors.notes = 'errors.tooLong';
  if (Object.keys(errors).length) return { errors, removes: false };
  const notes = d.notes.trim();
  return { body: { month, salesTargetPoisha: sales, collectionTargetPoisha: collection, ...(notes ? { notes } : {}) }, errors, removes: sales == null && collection == null };
}

// ---------- shift & weekly off rules ----------
export interface RulesDraft {
  ownShift: boolean;
  start: string;
  end: string;
  grace: string;
  ownOffs: boolean;
  offs: number[];
  rate: string;
}
export type RulesBody = { shift: { start: string; end: string; graceMin?: number } | null; weeklyOffs: number[] | null; offDayDutyRate: string | null };
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
export function rulesDraftFrom(r: HrRules | undefined): RulesDraft {
  return {
    ownShift: r?.shift?.scope === 'employee',
    start: r?.shift?.start ?? '10:00',
    end: r?.shift?.end ?? '19:00',
    grace: r?.shift?.graceMin != null ? String(r.shift.graceMin) : '',
    ownOffs: r?.weeklyOffsScope === 'employee',
    offs: r?.weeklyOffs ?? [],
    rate: r && !r.offDayDutyRateIsDefault ? (r.offDayDutyRate ?? '') : '',
  };
}
/**
 * The PUT /hr/users/{id}/rules body. "Own" off = null, which removes the person's override so the branch rule (or the
 * ERP default) applies again. An empty rate = the ERP default rate.
 */
export function parseRulesDraft(d: RulesDraft): { body?: RulesBody; errors: Partial<Record<'start' | 'end' | 'grace' | 'offs' | 'rate', string>> } {
  const errors: Partial<Record<'start' | 'end' | 'grace' | 'offs' | 'rate', string>> = {};
  let shift: RulesBody['shift'] = null;
  if (d.ownShift) {
    if (!TIME.test(d.start)) errors.start = 'errors.time';
    if (!TIME.test(d.end)) errors.end = 'errors.time';
    else if (TIME.test(d.start) && d.end <= d.start) errors.end = 'errors.endAfterStart';
    const g = ascii(d.grace);
    if (g && (!/^\d+$/.test(g) || Number(g) > 120)) errors.grace = 'errors.grace';
    shift = { start: d.start, end: d.end, ...(g ? { graceMin: Number(g) } : {}) };
  }
  if (d.ownOffs && d.offs.length > 6) errors.offs = 'errors.tooManyOffs';
  const rate = ascii(d.rate);
  if (rate && !/^\d{1,6}(\.\d{1,2})?$/.test(rate)) errors.rate = 'errors.rate';
  if (Object.keys(errors).length) return { errors };
  return { body: { shift, weeklyOffs: d.ownOffs ? [...new Set(d.offs)].sort((a, b) => a - b) : null, offDayDutyRate: rate || null }, errors };
}

// ---------- payroll overview ----------
export interface PayrollRow {
  userId: string;
  name: string;
  slip: HrPayslip | null;
  state: 'ok' | 'none' | 'not_linked' | 'error' | 'loading';
  /** the ERP could not answer for this person now: their last answer (or nothing) is shown */
  stale?: boolean;
}
/** GET /hr/payroll (1.99.0): everyone's payslips of a month in one call. */
export type TeamPayroll = S['HrTeamPayroll'];
export type TeamPayrollItem = TeamPayroll['items'][number];
/** One row per person of the team answer: their month's payslip, none yet, or not linked to an ERP employee. */
export function payrollRows(items: TeamPayrollItem[] | undefined, locale: Locale): PayrollRow[] {
  return (items ?? []).map((i) => {
    const slip = i.items[0] ?? null;
    return { userId: i.user.id, name: pickText(i.user.name, locale), slip, state: i.linked ? (slip ? 'ok' : 'none') : 'not_linked', stale: i.stale };
  });
}
export function payrollTotals(rows: PayrollRow[]) {
  const t = { netPoisha: 0, unpaidPoisha: 0, finalized: 0, draft: 0, unpaid: 0, none: 0 };
  for (const r of rows) {
    if (!r.slip) {
      if (r.state === 'none' || r.state === 'not_linked') t.none++;
      continue;
    }
    t.netPoisha += r.slip.netPoisha;
    t.unpaidPoisha += r.slip.unpaidPoisha;
    if (r.slip.status === 'finalized') t.finalized++;
    else t.draft++;
    if (r.slip.unpaidPoisha > 0) t.unpaid++;
  }
  return t;
}
