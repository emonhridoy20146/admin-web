/**
 * Pure figures of the Ashar Alo dashboard, worked out from the per-day collections report and the other MF reports.
 * No React, no I/O: the page and the unit tests agree on what "previous period" and "arrears share" mean.
 */
import { DateTime } from 'luxon';
import { DHAKA, addDays } from '@/shared/lib/time';

export type Period = 'today' | '7d' | '30d' | 'month';
export const PERIODS: readonly Period[] = ['today', '7d', '30d', 'month'];

export interface DayRow { date: string; total: number; count: number }
export interface Range { from: string; to: string }

/** Dates the aggregate charts (method, staff, branches) cover for a period. */
export function periodRange(p: Period, today: string): Range {
  if (p === 'today') return { from: today, to: today };
  if (p === '7d') return { from: addDays(today, -6), to: today };
  if (p === '30d') return { from: addDays(today, -29), to: today };
  return { from: DateTime.fromISO(today, { zone: DHAKA }).startOf('month').toISODate()!, to: today };
}

/** Days shown by the per-day chart: a lone day is meaningless, so "today" and the first week of a month show at least 7 or 14. */
export function trendDays(p: Period, today: string): number {
  if (p === 'today') return 14;
  if (p === '7d') return 7;
  if (p === '30d') return 30;
  return Math.max(7, DateTime.fromISO(today, { zone: DHAKA }).day);
}

/** Range of the day-series request: covers the previous month (month KPI) and two windows of 30 days (trend and its previous period). */
export function daySeriesRange(today: string): Range {
  const prevMonthStart = DateTime.fromISO(today, { zone: DHAKA }).minus({ months: 1 }).startOf('month').toISODate()!;
  const sixty = addDays(today, -59);
  return { from: prevMonthStart < sixty ? prevMonthStart : sixty, to: today };
}

/** One entry per calendar day (days without collections are zero). */
export function fillDays(items: { key: string; count: number; totalPoisha: number }[] | undefined, from: string, to: string): DayRow[] {
  const by = new Map((items ?? []).map((i) => [i.key.slice(0, 10), i]));
  const out: DayRow[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push({ date: d, total: by.get(d)?.totalPoisha ?? 0, count: by.get(d)?.count ?? 0 });
  return out;
}

export interface TrendPoint { date: string; total: number; prevDate: string; prev: number }
/** The last `n` days with the `n` days before them lined up index by index (the previous period, drawn dimmed). */
export function trendWithPrevious(days: DayRow[], today: string, n: number): TrendPoint[] {
  const by = new Map(days.map((d) => [d.date, d.total]));
  const out: TrendPoint[] = [];
  for (let i = n - 1; i >= 0; i--) {
    const date = addDays(today, -i);
    const prevDate = addDays(date, -n);
    out.push({ date, total: by.get(date) ?? 0, prevDate, prev: by.get(prevDate) ?? 0 });
  }
  return out;
}

export const sum = (xs: number[]) => xs.reduce((s, x) => s + x, 0);

/** Ratio change; null when there is nothing to compare with. */
export function delta(now: number, before: number): number | null {
  return before > 0 ? (now - before) / before : null;
}

export interface MonthCompare { monthToDate: number; lastMonthSameDays: number; delta: number | null }
export function monthCompare(days: DayRow[], today: string): MonthCompare {
  const t = DateTime.fromISO(today, { zone: DHAKA });
  const start = t.startOf('month').toISODate()!;
  const lm = t.minus({ months: 1 });
  const lmStart = lm.startOf('month').toISODate()!;
  const cut = lm.set({ day: Math.min(t.day, lm.daysInMonth ?? 28) }).toISODate()!;
  const monthToDate = sum(days.filter((d) => d.date >= start && d.date <= today).map((d) => d.total));
  const lastMonthSameDays = sum(days.filter((d) => d.date >= lmStart && d.date <= cut).map((d) => d.total));
  return { monthToDate, lastMonthSameDays, delta: delta(monthToDate, lastMonthSameDays) };
}

export const AGEING_KEYS = ['current', 'd1_7', 'd8_30', 'd31_90', 'd90_plus'] as const;
export type AgeingKey = (typeof AGEING_KEYS)[number];
export interface AgeingRow { key: string; loans: number; outstandingPoisha: number; arrearsPoisha: number }
/** Ageing rows in a fixed order, a missing bucket is zero. */
export function ageingRows(rows: AgeingRow[] | undefined): AgeingRow[] {
  return AGEING_KEYS.map((k) => rows?.find((r) => r.key === k) ?? { key: k, loans: 0, outstandingPoisha: 0, arrearsPoisha: 0 });
}
export const loansInArrears = (rows: AgeingRow[]) => sum(rows.filter((r) => r.key !== 'current').map((r) => r.loans));

export const PAY_STATES = ['bad', 'missedMany', 'missedOne', 'dueToday', 'onTrack', 'paidOff'] as const;
export type PayStateKey = (typeof PAY_STATES)[number];

export interface Share { key: string; value: number; share: number }
/** Values with their share of the total (0 when the total is 0). */
export function shares(values: Record<string, number>, order: readonly string[]): Share[] {
  const total = sum(order.map((k) => values[k] ?? 0));
  return order.map((k) => ({ key: k, value: values[k] ?? 0, share: total > 0 ? (values[k] ?? 0) / total : 0 }));
}

export interface AttendanceDay { userId: string; status: string; late?: boolean }
export const ATT_KEYS = ['present', 'late', 'absent', 'leave', 'notStarted'] as const;
/** present = came on time or half day, late = came late, leave, absent; notStarted = field staff with no record yet (needs the staff list). */
export function attendanceCounts(days: AttendanceDay[], staffTotal: number | null): Record<(typeof ATT_KEYS)[number], number> {
  const c = { present: 0, late: 0, absent: 0, leave: 0, notStarted: 0 };
  for (const d of days) {
    if (d.status === 'late' || d.late) c.late += 1;
    else if (d.status === 'present' || d.status === 'half_day') c.present += 1;
    else if (d.status === 'absent') c.absent += 1;
    else if (d.status === 'leave') c.leave += 1;
  }
  const known = days.filter((d) => ['present', 'late', 'half_day', 'absent', 'leave'].includes(d.status)).length;
  c.notStarted = staffTotal == null ? 0 : Math.max(0, staffTotal - known);
  return c;
}

export const PROMISE_KEYS = ['open', 'kept', 'partially_kept', 'broken'] as const;
export function promiseCounts(rows: { status: string; count: number }[] | undefined): Record<(typeof PROMISE_KEYS)[number], number> {
  const out = { open: 0, kept: 0, partially_kept: 0, broken: 0 };
  for (const r of rows ?? []) if (r.status in out) out[r.status as keyof typeof out] += r.count;
  return out;
}
/** Of the promises that came due, the share that were fully kept. */
export function keptRate(c: Record<(typeof PROMISE_KEYS)[number], number>): number | null {
  const done = c.kept + c.partially_kept + c.broken;
  return done > 0 ? c.kept / done : null;
}

/** Top `n` rows by amount, the rest folded into one "others" amount (not shown as a bar). */
export function topN<T extends { totalPoisha: number }>(rows: T[], n: number): T[] {
  return [...rows].sort((a, b) => b.totalPoisha - a.totalPoisha).slice(0, n);
}
