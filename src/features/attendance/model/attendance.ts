import type { AttendanceEvent, AttendanceDay, SummaryRow } from '../api/attendance';

export type Status = NonNullable<AttendanceDay['status']>;

/** Counted as "came to work" for the day. */
const WORKED: Status[] = ['on_duty', 'on_break', 'off_duty', 'present', 'late'];

export function monthOf(isoDate: string): string {
  return isoDate.slice(0, 7);
}

export function shiftMonth(month: string, by: number): string {
  const [y, m] = month.split('-').map(Number) as [number, number];
  const idx = y * 12 + (m - 1) + by;
  return `${Math.floor(idx / 12)}-${String((idx % 12) + 1).padStart(2, '0')}`;
}

/** All business dates of a month, optionally cut at `until` (no future days). */
export function monthDays(month: string, until?: string): string[] {
  const [y, m] = month.split('-').map(Number) as [number, number];
  const n = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const all = Array.from({ length: n }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`);
  return until ? all.filter((d) => d <= until) : all;
}

export function lastDay(month: string): string {
  return monthDays(month).at(-1)!;
}

/** userId → date → day */
export function index(days: AttendanceDay[] | undefined): Map<string, Map<string, AttendanceDay>> {
  const out = new Map<string, Map<string, AttendanceDay>>();
  for (const d of days ?? []) {
    if (!d.userId || !d.businessDate) continue;
    if (!out.has(d.userId)) out.set(d.userId, new Map());
    out.get(d.userId)!.set(d.businessDate, d);
  }
  return out;
}

export interface DayCounts {
  worked: number;
  late: number;
  /** FR-ATT-015 (contract 1.55.0): late days by kind, and big late days that count as half duty */
  smallLate: number;
  bigLate: number;
  halfDay: number;
  absent: number;
  leave: number;
  onDuty: number;
  notStarted: number;
}

/** Worked on a weekly day off or a holiday: all of that work is overtime (field-api FR-ATT-011). Work during approved leave has the flag too, but no overtime. */
export function offDayWorked(d: Pick<AttendanceDay, 'flags' | 'overtimeMin'> | undefined): boolean {
  return !!d && (d.flags ?? []).includes('worked_on_off_day') && (d.overtimeMin ?? 0) > 0;
}

export function countDay(days: AttendanceDay[] | undefined): DayCounts {
  const c: DayCounts = { worked: 0, late: 0, smallLate: 0, bigLate: 0, halfDay: 0, absent: 0, leave: 0, onDuty: 0, notStarted: 0 };
  for (const d of days ?? []) {
    const s = d.status;
    if (!s) continue;
    // 1.60.0 (FR-ATT-017): `countedPresent` follows an admin override (absent over a check-in is not worked)
    if (typeof d.countedPresent === 'boolean' ? d.countedPresent : WORKED.includes(s)) c.worked++;
    if (s === 'late' || (d.lateMin ?? 0) > 0) c.late++;
    const k = lateKind(d);
    if (k === 'small') c.smallLate++;
    if (k === 'big') c.bigLate++;
    if (isHalfDay(d)) c.halfDay++;
    if (s === 'absent') c.absent++;
    if (s === 'leave') c.leave++;
    if (s === 'on_duty' || s === 'on_break') c.onDuty++;
    if (s === 'not_started') c.notStarted++;
  }
  return c;
}

// ---------- FR-ATT-015 (contract 1.55.0, ADR-073): small and big late, half duty days ----------

export type LateKind = 'none' | 'small' | 'big';

/**
 * The late kind of a day. A server older than 1.55.0 sends no `lateKind`: a day with late minutes then counts as a
 * small late (the old rule had one kind), never as big, so nothing is shown as a half day that the server did not say.
 */
export function lateKind(d: Pick<AttendanceDay, 'lateKind' | 'lateMin' | 'status'> | undefined): LateKind {
  if (!d) return 'none';
  if (d.lateKind) return d.lateKind;
  return (d.lateMin ?? 0) > 0 ? 'small' : 'none';
}

/** A big late day counts as half duty (`halfDay`, flag `half_day`). */
export function isHalfDay(d: Pick<AttendanceDay, 'halfDay' | 'flags'> | undefined): boolean {
  return !!d && (d.halfDay === true || (d.flags ?? []).includes('half_day'));
}

/** Day-list filters (`?filter=`): every late day, only big lates, only half duty days. */
/** Audit list B: who has not started, who is on leave, who is absent — a manager can isolate each, not only the late ones. */
export const DAY_FILTERS = ['not_started', 'absent', 'leave', 'late', 'big_late', 'half_day'] as const;
export type DayFilter = (typeof DAY_FILTERS)[number];
export function matchesFilter(d: AttendanceDay | undefined, f: DayFilter | null): boolean {
  if (!f) return true;
  if (f === 'not_started') return d?.status === 'not_started';
  if (f === 'absent') return d?.status === 'absent';
  if (f === 'leave') return d?.status === 'leave';
  if (f === 'late') return lateKind(d) !== 'none';
  if (f === 'big_late') return lateKind(d) === 'big';
  return isHalfDay(d);
}

/** The late rules in force (settings); defaults are field-api's (FR-ATT-015). */
export interface LateRules {
  bigLateAfterMin: number;
  /** 0 = small lates never make an absent day */
  smallLatesPerAbsent: number;
  bigLateIsHalfDay: boolean;
}
export const DEFAULT_LATE_RULES: LateRules = { bigLateAfterMin: 120, smallLatesPerAbsent: 3, bigLateIsHalfDay: true };

export function lateRulesOf(settings: Record<string, unknown> | undefined): LateRules {
  const int = (k: string, dflt: number) => {
    const v = settings?.[k];
    return typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : dflt;
  };
  const half = settings?.['attendance.bigLateIsHalfDay'];
  return {
    bigLateAfterMin: int('attendance.bigLateAfterMin', DEFAULT_LATE_RULES.bigLateAfterMin),
    smallLatesPerAbsent: int('attendance.smallLatesPerAbsent', DEFAULT_LATE_RULES.smallLatesPerAbsent),
    bigLateIsHalfDay: typeof half === 'boolean' ? half : DEFAULT_LATE_RULES.bigLateIsHalfDay,
  };
}

export interface LateTiers {
  small: number;
  big: number;
  halfDays: number;
  /** absent days from small lates (whole days) */
  smallAbsences: number;
  /** half days × 0.5 */
  bigAbsentDays: number;
  /** what the late rule deducts for pay, in 0.5 steps; not part of `absent` */
  deductionDays: number;
  /** small lates since the last whole absent day (n of `smallLatesPerAbsent`); null when the rule is off */
  towardNext: number | null;
  /** 1.60.0 (FR-ATT-017): days an admin set to half day; not a late, so not in `halfDays` nor `deductionDays` */
  manualHalfDays: number;
}

/**
 * Late counters of a month row. The server's numbers are used as they are; a pre-1.55.0 row (no `smallLateCount`)
 * falls back to `late` as small lates and `lateAbsences` as the deduction, so nothing is invented.
 */
export function lateTiers(row: SummaryRow | undefined, rules: LateRules = DEFAULT_LATE_RULES): LateTiers {
  const v155 = row?.smallLateCount != null || row?.lateDeductionDays != null;
  const small = v155 ? (row?.smallLateCount ?? 0) : (row?.late ?? 0);
  const big = v155 ? (row?.bigLateCount ?? 0) : 0;
  const halfDays = row?.bigLateHalfDays ?? 0;
  const smallAbsences = v155 ? (row?.smallLateAbsences ?? 0) : (row?.lateAbsences ?? 0);
  const bigAbsentDays = row?.bigLateAbsentDays ?? halfDays * 0.5;
  const deductionDays = row?.lateDeductionDays ?? smallAbsences + bigAbsentDays;
  const per = rules.smallLatesPerAbsent;
  return { small, big, halfDays, smallAbsences, bigAbsentDays, deductionDays, towardNext: per > 0 ? small % per : null, manualHalfDays: row?.manualHalfDays ?? 0 };
}

/** Sort for the day list: problems first (absent, not started, late), then on duty, then the rest. */
const RANK: Record<Status, number> = { absent: 0, not_started: 1, late: 2, on_break: 3, on_duty: 4, off_duty: 5, present: 5, leave: 6, weekly_off: 7, holiday: 7 };
export function sortDay<T extends { day?: AttendanceDay; name: string }>(rows: T[]): T[] {
  return [...rows].sort((a, b) => (RANK[a.day?.status ?? 'not_started'] ?? 9) - (RANK[b.day?.status ?? 'not_started'] ?? 9) || (b.day?.lateMin ?? 0) - (a.day?.lateMin ?? 0) || a.name.localeCompare(b.name));
}

/** Business date + wall-clock HH:mm in Dhaka (UTC+6, no DST) → ISO instant. */
export function dhakaIso(date: string, hhmm: string): string {
  return new Date(`${date}T${hhmm}:00+06:00`).toISOString();
}

export const CORRECTION_TYPES = ['work_in', 'break_start', 'break_end', 'work_out'] as const;
export const REASON_MIN = 10;

export interface CorrectionForm {
  type: (typeof CORRECTION_TYPES)[number];
  time: string;
  reason: string;
}

export function validateCorrection(v: CorrectionForm, date: string, now: Date = new Date()): Partial<Record<keyof CorrectionForm, string>> {
  const e: Partial<Record<keyof CorrectionForm, string>> = {};
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(v.time)) e.time = 'errors.time';
  else if (Date.parse(dhakaIso(date, v.time)) > now.getTime()) e.time = 'errors.future';
  if (v.reason.trim().length < REASON_MIN) e.reason = 'errors.reason';
  return e;
}

/** A day is flagged when at least one of its events came without the required photo. */
export function missingSelfie(d: Pick<AttendanceDay, 'flags'> | undefined): boolean {
  return !!d?.flags?.includes('no_selfie');
}

export const EVENT_FLAGS = ['no_selfie', 'no_location', 'mock_location', 'clock_skew', 'late_sync'] as const;
export type EventFlag = (typeof EVENT_FLAGS)[number];

/** Known flags of an event, in a fixed order; unknown ones are dropped so the UI never shows a raw key. */
export function eventFlags(e: Pick<AttendanceEvent, 'flags'>): EventFlag[] {
  return EVENT_FLAGS.filter((f) => e.flags?.includes(f));
}

export interface EventSummary {
  total: number;
  withPhoto: number;
  noPhoto: number;
  /** photos an admin deleted (FR-MED-004) */
  deleted: number;
}

/** Counts over the events that still count in the day (replaced ones are history). */
export function summariseEvents(events: AttendanceEvent[] | undefined): EventSummary {
  const live = (events ?? []).filter((e) => !e.replaced);
  return { total: live.length, withPhoto: live.filter((e) => !!e.selfieMediaId).length, noPhoto: live.filter((e) => e.flags?.includes('no_selfie')).length, deleted: live.filter((e) => !!e.selfieDeleted).length };
}

/** Photos of the day that can still be deleted (replaced events included: their photo is stored too). */
export function deletablePhotos(events: AttendanceEvent[] | undefined): number {
  return (events ?? []).filter((e) => !!e.selfieMediaId).length;
}

/** Days in 0.5 steps as the server counts them (1.5, never 1.49): whole numbers without decimals. */
export function halfSteps(n: number): { value: number; decimals: 0 | 1 } {
  const v = Math.round((Number.isFinite(n) ? n : 0) * 2) / 2;
  return { value: v, decimals: Number.isInteger(v) ? 0 : 1 };
}
