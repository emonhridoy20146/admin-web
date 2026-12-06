/** Pure rules of the Ashar Alo attendance page (FR-MF-160..166): derived numbers, filters, the month CSV. No React, no network. */

export type ViewStatus = 'present' | 'late' | 'half_day' | 'absent' | 'leave' | 'off' | 'holiday' | 'not_started';
export const STATUSES: readonly ViewStatus[] = ['present', 'late', 'half_day', 'absent', 'leave', 'off', 'holiday', 'not_started'];
export const OVERRIDE_STATUSES = ['present', 'late', 'absent', 'half_day', 'leave', 'off', 'holiday'] as const;
export const PUNCHES = ['work_in', 'break_start', 'break_end', 'work_out'] as const;
export type PunchType = (typeof PUNCHES)[number];

export interface RawGeo { lat: number; lng: number; accuracyM?: number; mock?: boolean; at?: string; provider?: string }
export interface RawEvent { id: string; userId?: string; type: string; at: string; flags?: string[]; photoMediaId?: string; geo?: RawGeo }
export interface RawDay {
  userId: string;
  date?: string;
  status: string;
  late?: boolean;
  lateMin?: number;
  breakMin?: number;
  overBreakMin?: number;
  breaks?: { from: string; to?: string; minutes: number }[];
  override?: { status?: string; reason?: string; by?: string; at?: string };
  events?: RawEvent[];
  /** not in the contract today; shown when the server adds it (`shiftId`/`weeklyOffDays` per user) */
  shift?: { name?: { bn?: string; en?: string }; startTime?: string; endTime?: string };
}

export interface Person { id: string; name: string; code: string; branchId: string; branchName: string; shiftName?: string; shiftTime?: string }
export interface Row extends Person { day?: RawDay; status: ViewStatus; live: Live }
export type Live = 'working' | 'on_break' | 'done' | null;

export const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
export const ISO_MONTH = /^\d{4}-\d{2}$/;
export const monthOf = (d: string) => d.slice(0, 7);

export function shiftMonth(month: string, by: number): string {
  const [y, m] = month.split('-').map(Number) as [number, number];
  const idx = y * 12 + (m - 1) + by;
  return `${Math.floor(idx / 12)}-${String((idx % 12) + 1).padStart(2, '0')}`;
}
export function monthDates(month: string): string[] {
  const [y, m] = month.split('-').map(Number) as [number, number];
  const n = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return Array.from({ length: n }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`);
}
export const addDay = (d: string, n: number): string => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86400_000).toISOString().slice(0, 10);

/** Business date + wall-clock HH:mm in Dhaka (UTC+6, no DST) to an ISO instant. */
export const dhakaIso = (date: string, hhmm: string): string => new Date(`${date}T${hhmm}:00+06:00`).toISOString();

/** Wall-clock HH:mm in Dhaka (UTC+6, no DST) of an instant. */
export const dhakaHm = (now: Date = new Date()): string => new Date(now.getTime() + 6 * 3600_000).toISOString().slice(11, 16);

/** True when `hhmm` on business date `date` (Dhaka) is later than `now`. */
export const isFutureDhaka = (date: string, hhmm: string, now: Date = new Date()): boolean => Date.parse(dhakaIso(date, hhmm)) > now.getTime();

const PUNCH_FALLBACK: Record<PunchType, string> = { work_in: '09:00', break_start: '13:00', break_end: '14:00', work_out: '17:00' };

/** Start and end of a shift written "09:00–17:00" (the person's `shiftTime`), or null when it is not in that shape. */
export function shiftBounds(shiftTime: string | undefined): { start: string; end: string } | null {
  const m = /^(\d{2}:\d{2})\D+(\d{2}:\d{2})$/.exec(shiftTime?.trim() ?? '');
  return m ? { start: m[1]!, end: m[2]! } : null;
}

/**
 * The time a missed punch is suggested at: the shift's start (work in) or end (work out), else a usual time, and on today's
 * date never later than now, so the suggestion is never in the future (also just after Dhaka midnight).
 */
export function defaultPunchTime(type: PunchType, date: string, today: string, now: Date = new Date(), shiftTime?: string): string {
  const b = shiftBounds(shiftTime);
  const usual = type === 'work_in' && b ? b.start : type === 'work_out' && b ? b.end : PUNCH_FALLBACK[type];
  return date === today && usual > dhakaHm(now) ? dhakaHm(now) : usual;
}

/** Marking today absent while the person has not finished the shift needs a warning (they may still clock in). */
export const absentNeedsWarning = (date: string, today: string, d: RawDay | undefined): boolean => date === today && !(d?.events ?? []).some((e) => e.type === 'work_out');

/** A day that is already absent by itself (no office override): "mark absent" would change nothing. */
export const isAbsentAlready = (d: RawDay | undefined): boolean => statusOf(d) === 'absent';

export function statusOf(d: Pick<RawDay, 'status'> | undefined): ViewStatus {
  return (STATUSES as readonly string[]).includes(d?.status ?? '') ? (d!.status as ViewStatus) : 'not_started';
}
/** Came to work: on time, late or a half day. */
export const isWorked = (s: ViewStatus) => s === 'present' || s === 'late' || s === 'half_day';

export function punches(d: RawDay | undefined): RawEvent[] {
  return [...(d?.events ?? [])].sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
}
export const firstIn = (d: RawDay | undefined): string | null => punches(d).find((e) => e.type === 'work_in')?.at ?? null;
export const lastOut = (d: RawDay | undefined): string | null => [...punches(d)].reverse().find((e) => e.type === 'work_out')?.at ?? null;

/** What the person is doing right now (only meaningful for today): last punch decides. */
export function liveOf(d: RawDay | undefined, isToday: boolean): Live {
  if (!isToday) return null;
  const last = punches(d).at(-1);
  if (!last) return null;
  if (last.type === 'break_start') return 'on_break';
  if (last.type === 'work_out') return 'done';
  return 'working';
}

/** Minutes between the first work-in and the last work-out minus breaks; null while the day is open or has no punches. */
export function workedMin(d: RawDay | undefined): number | null {
  const a = firstIn(d);
  const b = lastOut(d);
  if (!a || !b) return null;
  const span = Math.round((Date.parse(b) - Date.parse(a)) / 60_000);
  return span > 0 ? Math.max(0, span - (d?.breakMin ?? 0)) : null;
}

export const FLAGS = ['mock_location', 'no_location', 'clock_skew', 'far_from_branch', 'out_of_order', 'duplicate', 'auto_closed', 'corrected'] as const;
export type Flag = (typeof FLAGS)[number];
/** Known flags of one punch, fixed order; unknown ones are dropped so the UI never shows a raw key. */
export const eventFlags = (e: Pick<RawEvent, 'flags'>): Flag[] => FLAGS.filter((f) => e.flags?.includes(f));
/** Flags of the whole day: any punch's flag. */
export function dayFlags(d: RawDay | undefined): Flag[] {
  const all = new Set<string>();
  for (const e of d?.events ?? []) for (const f of e.flags ?? []) all.add(f);
  return FLAGS.filter((f) => all.has(f));
}
/** Flags worth a badge in the list (the rest are in the drawer). */
export const LIST_FLAGS: readonly Flag[] = ['mock_location', 'auto_closed', 'corrected'];

export function rowOf(p: Person, day: RawDay | undefined, isToday: boolean): Row {
  return { ...p, day, status: statusOf(day), live: liveOf(day, isToday) };
}

export type StatusFilter = 'all' | 'present' | 'late' | 'half_day' | 'absent' | 'leave' | 'off' | 'on_break' | 'not_started';
export const FILTERS: readonly StatusFilter[] = ['all', 'present', 'late', 'half_day', 'absent', 'leave', 'off', 'on_break', 'not_started'];

export function matchesFilter(r: Row, f: StatusFilter): boolean {
  switch (f) {
    case 'all': return true;
    case 'present': return isWorked(r.status);
    case 'off': return r.status === 'off' || r.status === 'holiday';
    case 'on_break': return r.live === 'on_break';
    default: return r.status === f;
  }
}

export interface DayCounts { total: number; worked: number; late: number; absent: number; leave: number; onBreak: number; notStarted: number; off: number; halfDay: number }
export function countDay(rows: Row[]): DayCounts {
  const c: DayCounts = { total: rows.length, worked: 0, late: 0, absent: 0, leave: 0, onBreak: 0, notStarted: 0, off: 0, halfDay: 0 };
  for (const r of rows) {
    if (isWorked(r.status)) c.worked++;
    if (r.status === 'late') c.late++;
    if (r.status === 'half_day') c.halfDay++;
    if (r.status === 'absent') c.absent++;
    if (r.status === 'leave') c.leave++;
    if (r.status === 'off' || r.status === 'holiday') c.off++;
    if (r.status === 'not_started') c.notStarted++;
    if (r.live === 'on_break') c.onBreak++;
  }
  return c;
}

export function filterCount(rows: Row[], f: StatusFilter): number {
  return rows.filter((r) => matchesFilter(r, f)).length;
}

/** Problems first (absent, not started, late), then people at work, then the rest; late minutes and name break ties. */
const RANK: Record<ViewStatus, number> = { absent: 0, not_started: 1, late: 2, half_day: 3, present: 4, leave: 5, off: 6, holiday: 6 };
export function sortRows(rows: Row[]): Row[] {
  return [...rows].sort((a, b) => RANK[a.status] - RANK[b.status] || (b.day?.lateMin ?? 0) - (a.day?.lateMin ?? 0) || a.name.localeCompare(b.name));
}

export function matchesQuery(p: Pick<Person, 'name' | 'code'>, q: string): boolean {
  const s = q.trim().toLowerCase();
  return !s || `${p.name} ${p.code}`.toLowerCase().includes(s);
}

export interface MonthTotals { present: number; late: number; halfDay: number; absent: number; leave: number; off: number; lateMin: number; workedMin: number }
/** Days of one person in a month: present counts every day worked (late and half days included). */
export function monthTotals(days: (RawDay | undefined)[]): MonthTotals {
  const t: MonthTotals = { present: 0, late: 0, halfDay: 0, absent: 0, leave: 0, off: 0, lateMin: 0, workedMin: 0 };
  for (const d of days) {
    if (!d) continue;
    const s = statusOf(d);
    if (isWorked(s)) t.present++;
    if (s === 'late') t.late++;
    if (s === 'half_day') t.halfDay++;
    if (s === 'absent') t.absent++;
    if (s === 'leave') t.leave++;
    if (s === 'off' || s === 'holiday') t.off++;
    t.lateMin += d.lateMin ?? 0;
    t.workedMin += workedMin(d) ?? 0;
  }
  return t;
}
export function sumTotals(list: MonthTotals[]): MonthTotals {
  return list.reduce((a, t) => ({ present: a.present + t.present, late: a.late + t.late, halfDay: a.halfDay + t.halfDay, absent: a.absent + t.absent, leave: a.leave + t.leave, off: a.off + t.off, lateMin: a.lateMin + t.lateMin, workedMin: a.workedMin + t.workedMin }), { present: 0, late: 0, halfDay: 0, absent: 0, leave: 0, off: 0, lateMin: 0, workedMin: 0 });
}

/** userId → date → day */
export function indexDays(days: RawDay[] | undefined): Map<string, Map<string, RawDay>> {
  const out = new Map<string, Map<string, RawDay>>();
  for (const d of days ?? []) {
    if (!d.userId || !d.date) continue;
    if (!out.has(d.userId)) out.set(d.userId, new Map());
    out.get(d.userId)!.set(d.date, d);
  }
  return out;
}

/** A CSV cell: quoted when needed, and a leading = + - @ is defused so a spreadsheet never runs a name as a formula. */
export function csvCell(v: string | number): string {
  let s = String(v);
  if (typeof v === 'string' && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
export function toCsv(rows: (string | number)[][]): string {
  return `﻿${rows.map((r) => r.map(csvCell).join(',')).join('\r\n')}\r\n`;
}
export const hours = (min: number): string => (Math.round((min / 60) * 10) / 10).toFixed(1);
