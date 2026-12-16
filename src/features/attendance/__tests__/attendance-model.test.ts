import { describe, expect, it } from 'vitest';
import { DEFAULT_LATE_RULES, countDay, deletablePhotos, halfSteps, isHalfDay, lateKind, lateRulesOf, lateTiers, matchesFilter, dhakaIso, summariseEvents, index, lastDay, monthDays, monthOf, offDayWorked, shiftMonth, sortDay, validateCorrection } from '../model/attendance';

describe('attendance model', () => {
  it('a day off that was worked is marked only when it earned overtime (contract 1.25.0)', () => {
    expect(offDayWorked({ flags: ['worked_on_off_day', 'overtime'], overtimeMin: 240 })).toBe(true);
    // work during approved leave carries the flag but no overtime
    expect(offDayWorked({ flags: ['worked_on_off_day'], overtimeMin: 0 })).toBe(false);
    expect(offDayWorked({ flags: ['overtime'], overtimeMin: 45 })).toBe(false);
    // an older server sends neither
    expect(offDayWorked({ flags: [] })).toBe(false);
    expect(offDayWorked(undefined)).toBe(false);
  });
  it('handles months', () => {
    expect(monthOf('2026-11-15')).toBe('2026-11');
    expect(shiftMonth('2026-01', -1)).toBe('2025-12');
    expect(shiftMonth('2026-12', 1)).toBe('2027-01');
    expect(monthDays('2026-02')).toHaveLength(28);
    expect(monthDays('2026-11', '2026-11-15')).toHaveLength(15);
    expect(lastDay('2026-11')).toBe('2026-11-30');
  });
  it('indexes days by user and date', () => {
    const idx = index([{ userId: 'u1', businessDate: '2026-11-14', status: 'present' }, { userId: 'u1', businessDate: '2026-11-15', status: 'late' }, { userId: 'u2', businessDate: '2026-11-15', status: 'absent' }]);
    expect(idx.get('u1')?.get('2026-11-15')?.status).toBe('late');
    expect(idx.get('u2')?.size).toBe(1);
  });
  it('counts a day', () => {
    const c = countDay([{ status: 'on_duty', lateMin: 0 }, { status: 'on_break', lateMin: 20 }, { status: 'late', lateMin: 35 }, { status: 'absent' }, { status: 'leave' }, { status: 'not_started' }, { status: 'weekly_off' }]);
    expect(c).toEqual({ worked: 3, late: 2, smallLate: 2, bigLate: 0, halfDay: 0, absent: 1, leave: 1, onDuty: 2, notStarted: 1 });
  });
  it('puts problems first in the day list', () => {
    const rows = sortDay([
      { name: 'C', day: { status: 'on_duty' as const } },
      { name: 'A', day: { status: 'late' as const, lateMin: 10 } },
      { name: 'B', day: { status: 'absent' as const } },
      { name: 'D', day: { status: 'late' as const, lateMin: 40 } },
    ]);
    expect(rows.map((r) => r.name)).toEqual(['B', 'D', 'A', 'C']);
  });
  it('converts Dhaka wall time to an instant', () => {
    expect(dhakaIso('2026-11-15', '09:05')).toBe('2026-11-15T03:05:00.000Z');
  });
  it('validates a correction', () => {
    const now = new Date('2026-11-15T06:00:00Z'); // 12:00 Dhaka
    expect(validateCorrection({ type: 'work_in', time: '09:10', reason: 'Phone was dead in the morning' }, '2026-11-15', now)).toEqual({});
    expect(validateCorrection({ type: 'work_in', time: '13:00', reason: 'Phone was dead in the morning' }, '2026-11-15', now).time).toBe('errors.future');
    expect(validateCorrection({ type: 'work_in', time: '9:10', reason: 'short' }, '2026-11-15', now)).toEqual({ time: 'errors.time', reason: 'errors.reason' });
  });

  it('counts photos an admin deleted, and the photos still to delete (FR-MED-004)', () => {
    const ev = (id: string, extra: Record<string, unknown>) => ({ id, type: 'work_in' as const, at: '2026-11-21T03:00:00Z', source: 'app' as const, flags: [], ...extra });
    const events = [
      ev('a', { selfieMediaId: null, selfieDeleted: { at: '2026-11-22T06:00:00Z', by: 'u1', byName: 'Owner' } }),
      ev('b', { selfieMediaId: 'm2' }),
      ev('c', { selfieMediaId: null, flags: ['no_selfie'] }),
    ];
    expect(summariseEvents(events)).toEqual({ total: 3, withPhoto: 1, noPhoto: 1, deleted: 1 });
    expect(deletablePhotos(events)).toBe(1);
    expect(deletablePhotos(undefined)).toBe(0);
  });
});

describe('small and big late (contract 1.55.0, FR-ATT-015, FR-W-076)', () => {
  it('reads the late kind and the half day from the server, with a fallback for older servers', () => {
    expect(lateKind({ lateKind: 'big', lateMin: 125 })).toBe('big');
    expect(lateKind({ lateKind: 'none', lateMin: 0 })).toBe('none');
    // an older server: late minutes are a small late, never big
    expect(lateKind({ lateMin: 200 })).toBe('small');
    expect(lateKind({ lateMin: 0 })).toBe('none');
    expect(lateKind(undefined)).toBe('none');
    expect(isHalfDay({ halfDay: true })).toBe(true);
    expect(isHalfDay({ flags: ['half_day'] })).toBe(true);
    expect(isHalfDay({ halfDay: false, flags: [] })).toBe(false);
  });
  it('counts small, big and half duty days of a day', () => {
    const c = countDay([
      { status: 'late', lateMin: 16, lateKind: 'small' },
      { status: 'late', lateMin: 120, lateKind: 'big', halfDay: true, flags: ['half_day'] },
      { status: 'on_duty', lateMin: 130, lateKind: 'big', halfDay: true },
      { status: 'present', lateMin: 0, lateKind: 'none' },
    ]);
    expect(c).toMatchObject({ late: 3, smallLate: 1, bigLate: 2, halfDay: 2 });
  });
  it('filters the day list', () => {
    const small = { status: 'late' as const, lateMin: 20, lateKind: 'small' as const };
    const big = { status: 'late' as const, lateMin: 125, lateKind: 'big' as const, halfDay: true };
    expect(matchesFilter(small, null)).toBe(true);
    expect(matchesFilter(small, 'late')).toBe(true);
    expect(matchesFilter(small, 'big_late')).toBe(false);
    expect(matchesFilter(big, 'half_day')).toBe(true);
    expect(matchesFilter(undefined, 'late')).toBe(false);
  });
  it('reads the rules from the settings, defaults when missing or bad', () => {
    expect(lateRulesOf(undefined)).toEqual(DEFAULT_LATE_RULES);
    expect(lateRulesOf({ 'attendance.bigLateAfterMin': 90, 'attendance.smallLatesPerAbsent': 0, 'attendance.bigLateIsHalfDay': false })).toEqual({ bigLateAfterMin: 90, smallLatesPerAbsent: 0, bigLateIsHalfDay: false });
    expect(lateRulesOf({ 'attendance.smallLatesPerAbsent': 'x', 'attendance.bigLateAfterMin': -5 })).toEqual(DEFAULT_LATE_RULES);
  });
  it('month counters: the server example (4 small, 3 big → 2.5 days)', () => {
    const t = lateTiers({ late: 7, smallLateCount: 4, bigLateCount: 3, bigLateHalfDays: 3, smallLateAbsences: 1, bigLateAbsentDays: 1.5, lateDeductionDays: 2.5, lateAbsences: 2 });
    expect(t).toEqual({ small: 4, big: 3, halfDays: 3, smallAbsences: 1, bigAbsentDays: 1.5, deductionDays: 2.5, towardNext: 1, manualHalfDays: 0 });
    // 1 big late = 0.5 day; small lates below 3 deduct nothing
    expect(lateTiers({ smallLateCount: 2, bigLateCount: 1, bigLateHalfDays: 1, smallLateAbsences: 0, bigLateAbsentDays: 0.5, lateDeductionDays: 0.5 })).toMatchObject({ deductionDays: 0.5, towardNext: 2 });
    // the rule off: no "n of 3"
    expect(lateTiers({ smallLateCount: 5, lateDeductionDays: 0 }, { ...DEFAULT_LATE_RULES, smallLatesPerAbsent: 0 }).towardNext).toBeNull();
  });
  it('month counters of an older server use late and lateAbsences as they are', () => {
    expect(lateTiers({ late: 5, lateAbsences: 2 })).toMatchObject({ small: 5, big: 0, halfDays: 0, deductionDays: 2 });
    expect(lateTiers(undefined)).toMatchObject({ small: 0, deductionDays: 0 });
  });
  it('days in half steps', () => {
    expect(halfSteps(1.5)).toEqual({ value: 1.5, decimals: 1 });
    expect(halfSteps(2)).toEqual({ value: 2, decimals: 0 });
    expect(halfSteps(0.49)).toEqual({ value: 0.5, decimals: 1 });
    expect(halfSteps(Number.NaN)).toEqual({ value: 0, decimals: 0 });
  });
});

describe('day filters: not started, absent, on leave (audit list B)', () => {
  it('isolates each status', () => {
    const d = (status: string) => ({ status }) as never;
    expect(matchesFilter(d('not_started'), 'not_started')).toBe(true);
    expect(matchesFilter(d('on_duty'), 'not_started')).toBe(false);
    expect(matchesFilter(d('absent'), 'absent')).toBe(true);
    expect(matchesFilter(d('leave'), 'leave')).toBe(true);
    expect(matchesFilter(d('leave'), 'absent')).toBe(false);
    expect(matchesFilter(undefined, 'absent')).toBe(false);
  });
});
