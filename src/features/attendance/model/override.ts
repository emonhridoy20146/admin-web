import { ApiError, isApiError } from '@/shared/api/problem';
import type { AttendanceDay, OverrideHistory } from '../api/attendance';

/** FR-ATT-017 (contract 1.60.0, FR-W-082): what a super admin may set a staff member's day to. */
export const OVERRIDE_STATUSES = ['absent', 'present', 'half_day', 'leave', 'holiday', 'weekly_off'] as const;
export type OverrideStatus = (typeof OVERRIDE_STATUSES)[number];
/** `auto` removes the override: the day is worked out from its punches again. */
export type OverrideChoice = OverrideStatus | 'auto';
/** The server takes 5..500 characters. */
export const OVERRIDE_REASON_MIN = 5;

export type Override = NonNullable<AttendanceDay['override']>;
export type ErpSync = NonNullable<AttendanceDay['erpSync']>;
export type OverrideChange = NonNullable<AttendanceDay['overrideHistory']>[number];

/** The day carries an admin override (the object, or only the flag on an older payload). */
export function isOverridden(d: Pick<AttendanceDay, 'override' | 'flags'> | undefined): boolean {
  return !!d && (!!d.override || (d.flags ?? []).includes('overridden'));
}

/**
 * The choices offered for a day: every status except the one in force, and "auto" only while there is an override
 * (auto without an override changes nothing). The first entry is the default.
 */
export function overrideChoices(current: OverrideStatus | null | undefined): OverrideChoice[] {
  const rest = OVERRIDE_STATUSES.filter((s) => s !== current);
  return current ? ['auto', ...rest] : [...rest];
}

/** What the screen shows: the GET …/override answer when it was read (fresher), else the day's own fields. */
export interface OverrideView {
  override: Override | null;
  erpSync: ErpSync | null;
  /** newest first */
  history: OverrideChange[];
}
export function overrideView(day: AttendanceDay | undefined, read?: OverrideHistory): OverrideView {
  const override = read ? read.override : (day?.override ?? null);
  const erpSync = (read ? read.erpSync : day?.erpSync) ?? null;
  const items = read ? read.items : (day?.overrideHistory ?? []);
  return { override, erpSync, history: [...items].reverse() };
}

/** Present days of a list of days: `countedPresent` (1.60.0) when the server sends it, else a work-in. */
export function countedPresent(d: Pick<AttendanceDay, 'countedPresent' | 'firstIn' | 'status'>): boolean {
  if (typeof d.countedPresent === 'boolean') return d.countedPresent;
  return !!d.firstIn;
}

export type OverrideErrorCode = 'FUTURE_DATE' | 'OWN' | 'LOCKED';

/** 422 FUTURE_DATE / CANNOT_OVERRIDE_OWN_ATTENDANCE and 409 LOCKED, said in words; anything else keeps the common message. */
export function overrideErrorCode(e: unknown): OverrideErrorCode | null {
  if (!isApiError(e)) return null;
  const rule = e.details?.rule;
  if (e.status === 422 && rule === 'FUTURE_DATE') return 'FUTURE_DATE';
  if (e.status === 422 && rule === 'CANNOT_OVERRIDE_OWN_ATTENDANCE') return 'OWN';
  if (e.status === 409 && e.details?.reason === 'LOCKED') return 'LOCKED';
  return null;
}

/** The same error with a code whose message (`common:errors.ATT_OVERRIDE_*`) says what happened; requestId kept. */
export function overrideError(e: unknown): unknown {
  const c = overrideErrorCode(e);
  if (!c || !isApiError(e)) return e;
  return new ApiError({ status: e.status, code: `ATT_OVERRIDE_${c}`, requestId: e.requestId, detail: e.detail, details: e.details });
}
