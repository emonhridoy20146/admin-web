import { describe, expect, it } from 'vitest';
import { appliesTo, dayKey, daysInMonth, isMonth, monthWeeks, nextHoliday, shiftMonth, weeklyOff } from '../model/calendar';

describe('calendar model', () => {
  it('knows the weekday of a day', () => {
    expect(dayKey('2026-12-16')).toBe('wed');
    expect(dayKey('2026-12-25')).toBe('fri');
  });
  it('moves across year ends', () => {
    expect(shiftMonth('2026-12', 1)).toBe('2027-01');
    expect(shiftMonth('2027-01', -1)).toBe('2026-12');
    expect(shiftMonth('2026-03', -14)).toBe('2025-01');
  });
  it('validates a month', () => {
    expect(isMonth('2026-12')).toBe(true);
    expect(isMonth('2026-13')).toBe(false);
    expect(isMonth(null)).toBe(false);
  });
  it('lays out weeks Saturday first and pads with nulls', () => {
    expect(daysInMonth('2028-02')).toBe(29);
    const w = monthWeeks('2026-12'); // 1 Dec 2026 is a Tuesday: Sat, Sun, Mon empty
    expect(w[0]!.slice(0, 4)).toEqual([null, null, null, '2026-12-01']);
    expect(w.every((r) => r.length === 7)).toBe(true);
    expect(w.flat().filter(Boolean)).toHaveLength(31);
  });
  it('applies a holiday to everyone or to its branches', () => {
    const all = { id: 'a', date: '2026-12-16', branchIds: [] };
    const one = { id: 'b', date: '2026-12-10', branchIds: ['b1'] };
    expect(appliesTo(all, 'b2')).toBe(true);
    expect(appliesTo(one, 'b2')).toBe(false);
    expect(appliesTo(one, 'b1')).toBe(true);
    expect(appliesTo(one, '')).toBe(true);
  });
  it('takes the weekly off days all branches share', () => {
    const bs = [{ id: 'b1', weeklyOffDays: ['fri', 'sat'] }, { id: 'b2', weeklyOffDays: ['fri'] }];
    expect([...weeklyOff(bs, '')]).toEqual(['fri']);
    expect([...weeklyOff(bs, 'b1')].sort()).toEqual(['fri', 'sat']);
    expect(weeklyOff([], '').size).toBe(0);
  });
  it('finds the next holiday on or after a day', () => {
    const list = [{ id: 'a', date: '2026-12-25', branchIds: [] }, { id: 'b', date: '2026-12-16', branchIds: [] }];
    expect(nextHoliday(list, '2026-12-16')?.id).toBe('b');
    expect(nextHoliday(list, '2026-12-17')?.id).toBe('a');
    expect(nextHoliday(list, '2027-01-01')).toBeUndefined();
  });
});
