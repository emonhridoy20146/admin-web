/** Month arithmetic for the holiday calendar. Plain `YYYY-MM-DD` strings in Dhaka days; no time zones involved. */
export const WEEK = ['sat', 'sun', 'mon', 'tue', 'wed', 'thu', 'fri'] as const;
export type DayKey = (typeof WEEK)[number];
const KEYS: DayKey[] = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];

const utc = (date: string) => new Date(`${date}T00:00:00Z`);
const pad = (n: number) => String(n).padStart(2, '0');

export const isMonth = (m: string | null | undefined): m is string => !!m && /^\d{4}-(0[1-9]|1[0-2])$/.test(m);
export const isDay = (d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(utc(d).getTime());

/** The weekday of a day: `sat` .. `fri`. */
export const dayKey = (date: string): DayKey => KEYS[utc(date).getUTCDay()]!;

/** `2026-12` plus 1 = `2027-01`. */
export function shiftMonth(month: string, delta: number): string {
  const [y, m] = month.split('-').map(Number) as [number, number];
  const i = y * 12 + (m - 1) + delta;
  return `${Math.floor(i / 12)}-${pad((i % 12) + 1)}`;
}

export function daysInMonth(month: string): number {
  const [y, m] = month.split('-').map(Number) as [number, number];
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

/** Weeks of a month, Saturday first (the Bangladesh working week); days outside the month are `null`. */
export function monthWeeks(month: string): (string | null)[][] {
  const lead = WEEK.indexOf(dayKey(`${month}-01`));
  const cells: (string | null)[] = [...Array<null>(lead).fill(null), ...Array.from({ length: daysInMonth(month) }, (_, i) => `${month}-${pad(i + 1)}`)];
  while (cells.length % 7) cells.push(null);
  return Array.from({ length: cells.length / 7 }, (_, w) => cells.slice(w * 7, w * 7 + 7));
}

export interface HolidayLike { id: string; date: string; branchIds: string[] }

/** A holiday applies to a branch when it names no branch (everyone) or names it. No branch given = every holiday. */
export const appliesTo = (h: HolidayLike, branchId: string) => !branchId || h.branchIds.length === 0 || h.branchIds.includes(branchId);

/** Days off every week: with one branch its own days, with all branches the days all of them share. */
export function weeklyOff(branches: { id: string; weeklyOffDays?: string[] | null }[], branchId: string): Set<string> {
  const list = branchId ? branches.filter((b) => b.id === branchId) : branches;
  if (!list.length) return new Set();
  return new Set(list.map((b) => b.weeklyOffDays ?? []).reduce((a, b) => a.filter((d) => b.includes(d))));
}

/** The first holiday on or after `from`, or undefined. */
export function nextHoliday<T extends HolidayLike>(items: T[], from: string): T | undefined {
  return items.filter((h) => h.date >= from).sort((a, b) => a.date.localeCompare(b.date))[0];
}
