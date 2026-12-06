import { describe, expect, it } from 'vitest';
import { absentNeedsWarning, countDay, csvCell, defaultPunchTime, dhakaHm, isAbsentAlready, isFutureDhaka, shiftBounds, dayFlags, filterCount, liveOf, matchesFilter, matchesQuery, monthDates, monthTotals, rowOf, shiftMonth, sortRows, statusOf, toCsv, workedMin, type Person, type RawDay } from '../model/attendance';

const ev = (type: string, at: string, flags: string[] = []) => ({ id: `${type}-${at}`, type, at, flags });
const P = (id: string, name: string): Person => ({ id, name, code: `FS-${id}`, branchId: 'b1', branchName: 'Galachipa' });
const day = (status: string, extra: Partial<RawDay> = {}): RawDay => ({ userId: 'u', status, ...extra });

describe('worked time and live state', () => {
  const full = day('present', { breakMin: 30, events: [ev('work_in', '2026-12-01T03:00:00Z'), ev('break_start', '2026-12-01T06:00:00Z'), ev('break_end', '2026-12-01T06:30:00Z'), ev('work_out', '2026-12-01T11:00:00Z')] });
  it('subtracts breaks from first in to last out', () => expect(workedMin(full)).toBe(8 * 60 - 30));
  it('is null while the day is open', () => expect(workedMin(day('present', { events: [ev('work_in', '2026-12-01T03:00:00Z')] }))).toBeNull());
  it('reads the last punch for today only', () => {
    const onBreak = day('present', { events: [ev('work_in', '2026-12-01T03:00:00Z'), ev('break_start', '2026-12-01T06:00:00Z')] });
    expect(liveOf(onBreak, true)).toBe('on_break');
    expect(liveOf(onBreak, false)).toBeNull();
    expect(liveOf(full, true)).toBe('done');
    expect(liveOf(undefined, true)).toBeNull();
  });
});

describe('rows, counts and filters', () => {
  const rows = [
    rowOf(P('1', 'Rahim'), day('present'), true),
    rowOf(P('2', 'Karim'), day('late', { lateMin: 40, events: [ev('work_in', 'x'), ev('break_start', '2026-12-01T06:00:00Z')].map((e, i) => ({ ...e, at: i ? e.at : '2026-12-01T04:00:00Z' })) }), true),
    rowOf(P('3', 'Jamal'), day('absent'), true),
    rowOf(P('4', 'Salma'), undefined, true),
    rowOf(P('5', 'Rokeya'), day('leave'), true),
    rowOf(P('6', 'Fatema'), day('half_day'), true),
    rowOf(P('7', 'Nasir'), day('off'), true),
  ];
  it('treats an unknown or missing status as not started', () => {
    expect(statusOf(undefined)).toBe('not_started');
    expect(statusOf(day('weird'))).toBe('not_started');
  });
  it('counts', () => {
    const c = countDay(rows);
    expect(c).toMatchObject({ total: 7, worked: 3, late: 1, absent: 1, leave: 1, onBreak: 1, notStarted: 1, off: 1, halfDay: 1 });
  });
  it('"present" includes late and half-day people', () => expect(filterCount(rows, 'present')).toBe(3));
  it('filters on break and off', () => {
    expect(rows.filter((r) => matchesFilter(r, 'on_break')).map((r) => r.name)).toEqual(['Karim']);
    expect(filterCount(rows, 'off')).toBe(1);
  });
  it('sorts problems first', () => expect(sortRows(rows).map((r) => r.name).slice(0, 3)).toEqual(['Jamal', 'Salma', 'Karim']));
  it('searches name and code, case-insensitively', () => {
    expect(matchesQuery(P('9', 'Rahim Howlader'), 'RAHIM')).toBe(true);
    expect(matchesQuery(P('9', 'Rahim'), 'fs-9')).toBe(true);
    expect(matchesQuery(P('9', 'Rahim'), 'zzz')).toBe(false);
  });
});

describe('month', () => {
  it('lists the days and moves across a year', () => {
    expect(monthDates('2026-02')).toHaveLength(28);
    expect(monthDates('2028-02')).toHaveLength(29);
    expect(shiftMonth('2026-01', -1)).toBe('2025-12');
    expect(shiftMonth('2026-12', 1)).toBe('2027-01');
  });
  it('totals days, late minutes and worked time of a person', () => {
    const w = day('present', { events: [ev('work_in', '2026-12-01T03:00:00Z'), ev('work_out', '2026-12-01T11:00:00Z')] });
    const t = monthTotals([w, day('late', { lateMin: 25 }), day('late', { lateMin: 10 }), day('absent'), day('leave'), day('off'), day('half_day'), undefined]);
    expect(t).toEqual({ present: 4, late: 2, halfDay: 1, absent: 1, leave: 1, off: 1, lateMin: 35, workedMin: 480 });
  });
  it('collects the flags of a day in a fixed order', () => {
    expect(dayFlags(day('present', { events: [ev('work_in', 'a', ['corrected']), ev('work_out', 'b', ['mock_location', 'bogus'])] }))).toEqual(['mock_location', 'corrected']);
  });
});

describe('csv', () => {
  it('quotes, and defuses formulas in names', () => {
    expect(csvCell('a,b')).toBe('"a,b"');
    expect(csvCell('say "hi"')).toBe('"say ""hi"""');
    expect(csvCell('=SUM(A1)')).toBe("'=SUM(A1)");
    expect(csvCell(-5)).toBe('-5');
  });
  it('starts with a BOM and ends each row with CRLF', () => {
    const s = toCsv([['a', 'b'], [1, 2]]);
    expect(s.startsWith('﻿')).toBe(true);
    expect(s).toContain('a,b\r\n1,2\r\n');
  });
});

describe('fix-attendance dialog rules', () => {
  const at = (iso: string) => new Date(iso);
  it('reads Dhaka wall-clock time', () => {
    expect(dhakaHm(at('2026-12-01T17:59:00Z'))).toBe('23:59');
    expect(dhakaHm(at('2026-12-01T18:03:00Z'))).toBe('00:03');
  });
  it('suggests a time that is never in the future on today', () => {
    expect(defaultPunchTime('work_in', '2026-12-02', '2026-12-02', at('2026-12-02T01:00:00Z'))).toBe('07:00'); // 07:00 Dhaka, before 09:00
    expect(defaultPunchTime('work_in', '2026-12-02', '2026-12-02', at('2026-12-02T05:00:00Z'))).toBe('09:00'); // 11:00 Dhaka
    expect(defaultPunchTime('work_out', '2026-12-02', '2026-12-02', at('2026-12-01T18:03:00Z'))).toBe('00:03'); // just after midnight
    expect(defaultPunchTime('work_out', '2026-12-01', '2026-12-02', at('2026-12-01T18:03:00Z'))).toBe('17:00'); // a past day keeps the usual time
  });
  it('uses the shift start and end when known', () => {
    expect(defaultPunchTime('work_in', '2026-12-01', '2026-12-02', at('2026-12-02T05:00:00Z'), '08:30–16:30')).toBe('08:30');
    expect(defaultPunchTime('work_out', '2026-12-01', '2026-12-02', at('2026-12-02T05:00:00Z'), '08:30–16:30')).toBe('16:30');
    expect(defaultPunchTime('break_start', '2026-12-01', '2026-12-02', at('2026-12-02T05:00:00Z'), 'x')).toBe('13:00');
    expect(shiftBounds('09:00 - 17:00')).toEqual({ start: '09:00', end: '17:00' });
    expect(shiftBounds(undefined)).toBeNull();
  });
  it('finds a future time on today only', () => {
    const now = at('2026-12-02T05:00:00Z'); // 11:00 Dhaka
    expect(isFutureDhaka('2026-12-02', '11:01', now)).toBe(true);
    expect(isFutureDhaka('2026-12-02', '11:00', now)).toBe(false);
    expect(isFutureDhaka('2026-12-01', '23:59', now)).toBe(false);
  });
  it('warns about marking today absent before the shift is done', () => {
    expect(absentNeedsWarning('2026-12-02', '2026-12-02', undefined)).toBe(true);
    expect(absentNeedsWarning('2026-12-02', '2026-12-02', day('present', { events: [ev('work_in', 'a'), ev('work_out', 'b')] }))).toBe(false);
    expect(absentNeedsWarning('2026-12-01', '2026-12-02', undefined)).toBe(false);
    expect(isAbsentAlready(day('absent'))).toBe(true);
    expect(isAbsentAlready(undefined)).toBe(false);
  });
});
