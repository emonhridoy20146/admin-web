/**
 * Pure maths of the Ashar Alo collections page (FR-MF-073..080): every number on the staff view, the by-day view and the
 * KPI strip is computed from the same rows, so they add up to the list total. Money is poisha integers.
 */
export const METHOD_ORDER = ['cash', 'bkash', 'nagad', 'rocket', 'bank_transfer', 'other_mobile'] as const;
export const METHOD_COLOR: Record<string, string> = {
  cash: 'bg-pay-cash', bkash: 'bg-pay-bkash', nagad: 'bg-pay-nagad', rocket: 'bg-pay-rocket', bank_transfer: 'bg-pay-bank', other_mobile: 'bg-pay-other',
};
export const STATUSES = ['received', 'verified', 'voided', 'conflict', 'resolved_applied', 'resolved_refunded', 'resolved_voided'] as const;
export const FLAGS = ['far_from_pin', 'mock_location', 'no_location', 'clock_skew', 'late_sync', 'duplicate_txn_ref', 'large_amount', 'same_day_repeat', 'overpaid'] as const;
export const VOIDED_STATUSES: readonly string[] = ['voided', 'resolved_voided'];

export interface Row {
  id: string;
  customerId: string;
  loanId?: string;
  collector: { id: string; name?: { bn?: string; en?: string } | null; employeeCode?: string };
  amountPoisha: number;
  method: string;
  receiptNo: string;
  recordedAt: string;
  businessDate: string;
  status: string;
  counted: boolean;
  flags: string[];
  /** not in the contract yet: the server may embed the member; otherwise the page looks it up */
  customer?: { id?: string; name?: { bn?: string; en?: string } | null; code?: string } | null;
}

/** What the receipt endpoint adds (all optional here: the list rows may omit some). */
export interface RowDetail extends Row {
  receivedAt?: string;
  geo?: { lat: number; lng: number; accuracyM?: number } | null;
  conflictCode?: string;
  resolution?: { action: string; by?: { name?: { bn?: string; en?: string } | null }; at: string; note?: string };
  void?: { by?: { name?: { bn?: string; en?: string } | null }; at: string; reason: string };
  physicalReceiptNo?: string;
  transactionRef?: string;
  payerName?: string;
  note?: string;
  outstandingAfterPoisha?: number;
}

export interface StaffAgg {
  id: string;
  name?: { bn?: string; en?: string } | null;
  employeeCode?: string;
  count: number;
  totalPoisha: number;
  cashPoisha: number;
  otherPoisha: number;
  /** ISO time of the earliest / latest counted receipt, null when none */
  first: string | null;
  last: string | null;
  avgPoisha: number;
  /** share of the grand total, 0..1 */
  share: number;
}

export interface DayAgg { date: string; count: number; totalPoisha: number; cashPoisha: number; otherPoisha: number; staff: number }

const counted = (rows: readonly Row[]) => rows.filter((r) => r.counted);
export const sumPoisha = (rows: readonly Row[]) => rows.reduce((s, r) => s + r.amountPoisha, 0);

export function aggregateByStaff(rows: readonly Row[]): StaffAgg[] {
  const g = new Map<string, StaffAgg>();
  for (const r of counted(rows)) {
    const a = g.get(r.collector.id) ?? { id: r.collector.id, name: r.collector.name, employeeCode: r.collector.employeeCode, count: 0, totalPoisha: 0, cashPoisha: 0, otherPoisha: 0, first: null, last: null, avgPoisha: 0, share: 0 };
    a.count += 1;
    a.totalPoisha += r.amountPoisha;
    if (r.method === 'cash') a.cashPoisha += r.amountPoisha;
    else a.otherPoisha += r.amountPoisha;
    if (!a.first || r.recordedAt < a.first) a.first = r.recordedAt;
    if (!a.last || r.recordedAt > a.last) a.last = r.recordedAt;
    g.set(a.id, a);
  }
  const total = [...g.values()].reduce((s, a) => s + a.totalPoisha, 0);
  return [...g.values()]
    .map((a) => ({ ...a, avgPoisha: a.count ? Math.round(a.totalPoisha / a.count) : 0, share: total ? a.totalPoisha / total : 0 }))
    .sort((a, b) => b.totalPoisha - a.totalPoisha || a.id.localeCompare(b.id));
}

export function aggregateByDay(rows: readonly Row[]): DayAgg[] {
  const g = new Map<string, DayAgg & { ids: Set<string> }>();
  for (const r of counted(rows)) {
    const a = g.get(r.businessDate) ?? { date: r.businessDate, count: 0, totalPoisha: 0, cashPoisha: 0, otherPoisha: 0, staff: 0, ids: new Set<string>() };
    a.count += 1;
    a.totalPoisha += r.amountPoisha;
    if (r.method === 'cash') a.cashPoisha += r.amountPoisha;
    else a.otherPoisha += r.amountPoisha;
    a.ids.add(r.collector.id);
    g.set(r.businessDate, a);
  }
  return [...g.values()].map(({ ids, ...a }) => ({ ...a, staff: ids.size })).sort((a, b) => (a.date < b.date ? 1 : -1));
}

export interface Kpis { totalPoisha: number; receipts: number; avgPoisha: number; voided: number; byMethod: { method: string; poisha: number; share: number }[] }
export function kpisOf(rows: readonly Row[]): Kpis {
  const c = counted(rows);
  const totalPoisha = sumPoisha(c);
  return { totalPoisha, receipts: c.length, avgPoisha: c.length ? Math.round(totalPoisha / c.length) : 0, voided: rows.filter((r) => VOIDED_STATUSES.includes(r.status)).length, byMethod: orderedMethods(methodTotals(c)) };
}
export function methodTotals(rows: readonly Row[]): Record<string, number> {
  const t: Record<string, number> = {};
  for (const r of rows) t[r.method] = (t[r.method] ?? 0) + r.amountPoisha;
  return t;
}
/** Known methods first (fixed order, same colours everywhere), then any other the server sends. */
export function orderedMethods(totals: Record<string, number> | undefined): { method: string; poisha: number; share: number }[] {
  const t = totals ?? {};
  const sum = Object.values(t).reduce((a, b) => a + b, 0);
  const keys = [...METHOD_ORDER.filter((m) => (t[m] ?? 0) > 0), ...Object.keys(t).filter((m) => !(METHOD_ORDER as readonly string[]).includes(m) && t[m]! > 0)];
  return keys.map((m) => ({ method: m, poisha: t[m]!, share: sum ? t[m]! / sum : 0 }));
}

/** Search over what is on the page: receipt no, member name/code, collector name/code (case-insensitive). */
export function matchesSearch(r: Row, q: string, memberName: (r: Row) => string): boolean {
  const s = q.trim().toLowerCase();
  if (!s) return true;
  const c = r.customer;
  const hay = [r.receiptNo, memberName(r), c?.code, r.collector.name?.bn, r.collector.name?.en, r.collector.employeeCode].filter(Boolean).join(' ').toLowerCase();
  return hay.includes(s);
}

const csvCell = (v: string | number | null | undefined) => {
  const s = v == null ? '' : String(v);
  // a cell that starts like a formula is neutralised (CSV injection)
  const safe = /^[=+\-@\t\r]/.test(s) && typeof v === 'string' ? `'${s}` : s;
  return /[",\n\r]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
};
export function toCsv(header: string[], lines: (string | number | null | undefined)[][]): string {
  // BOM so Excel reads Bangla as UTF-8; money columns are taka with 2 decimals, not poisha
  return `﻿${[header, ...lines].map((l) => l.map(csvCell).join(',')).join('\r\n')}\r\n`;
}
export const takaOf = (poisha: number) => (poisha / 100).toFixed(2);
