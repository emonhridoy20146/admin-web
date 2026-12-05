import { describe, expect, it } from 'vitest';
import { ageingRows, attendanceCounts, delta, daySeriesRange, fillDays, keptRate, monthCompare, periodRange, promiseCounts, shares, topN, trendDays, trendWithPrevious } from '../model/dashboard';

describe('dashboard model', () => {
  it('period ranges end today', () => {
    expect(periodRange('today', '2026-12-05')).toEqual({ from: '2026-12-05', to: '2026-12-05' });
    expect(periodRange('7d', '2026-12-05').from).toBe('2026-11-29');
    expect(periodRange('30d', '2026-12-05').from).toBe('2026-11-06');
    expect(periodRange('month', '2026-12-05').from).toBe('2026-12-01');
    expect(trendDays('today', '2026-12-05')).toBe(14);
    expect(trendDays('month', '2026-12-02')).toBe(7);
    expect(trendDays('month', '2026-12-20')).toBe(20);
  });
  it('the day series covers the previous month and 60 days', () => {
    expect(daySeriesRange('2026-12-05').from).toBe('2026-10-07');
    expect(daySeriesRange('2026-03-31').from).toBe('2026-01-31');
  });
  it('fills missing days with zero and lines up the previous period', () => {
    const days = fillDays([{ key: '2026-12-04', count: 2, totalPoisha: 500 }, { key: '2026-11-30', count: 1, totalPoisha: 300 }], '2026-11-01', '2026-12-05');
    expect(days).toHaveLength(35);
    const t = trendWithPrevious(days, '2026-12-05', 5);
    expect(t.map((p) => p.date)).toEqual(['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05']);
    expect(t[3]!.total).toBe(500);
    expect(t[0]!.prevDate).toBe('2026-11-26');
    expect(t[4]!.prev).toBe(300);
  });
  it('month compare uses the same days of last month', () => {
    const days = fillDays([{ key: '2026-12-02', count: 1, totalPoisha: 200 }, { key: '2026-11-02', count: 1, totalPoisha: 100 }, { key: '2026-11-20', count: 1, totalPoisha: 900 }], '2026-11-01', '2026-12-05');
    const m = monthCompare(days, '2026-12-05');
    expect(m.monthToDate).toBe(200);
    expect(m.lastMonthSameDays).toBe(100);
    expect(m.delta).toBe(1);
    expect(delta(5, 0)).toBeNull();
  });
  it('ageing keeps the bucket order', () => {
    const r = ageingRows([{ key: 'd90_plus', loans: 1, outstandingPoisha: 5, arrearsPoisha: 2 }]);
    expect(r.map((x) => x.key)).toEqual(['current', 'd1_7', 'd8_30', 'd31_90', 'd90_plus']);
    expect(r[4]!.loans).toBe(1);
  });
  it('shares add up and survive a zero total', () => {
    expect(shares({ a: 1, b: 3 }, ['a', 'b']).map((s) => s.share)).toEqual([0.25, 0.75]);
    expect(shares({}, ['a'])[0]!.share).toBe(0);
  });
  it('attendance counts late as its own bar and derives not started from the staff list', () => {
    const c = attendanceCounts([{ userId: '1', status: 'present' }, { userId: '2', status: 'late', late: true }, { userId: '3', status: 'absent' }, { userId: '4', status: 'leave' }, { userId: '5', status: 'off' }], 8);
    expect(c).toEqual({ present: 1, late: 1, absent: 1, leave: 1, notStarted: 4 });
    expect(attendanceCounts([], null).notStarted).toBe(0);
  });
  it('promise outcomes and kept rate', () => {
    const c = promiseCounts([{ status: 'kept', count: 6 }, { status: 'broken', count: 2 }, { status: 'open', count: 4 }, { status: 'weird', count: 9 }]);
    expect(c).toEqual({ open: 4, kept: 6, partially_kept: 0, broken: 2 });
    expect(keptRate(c)).toBe(0.75);
    expect(keptRate(promiseCounts([]))).toBeNull();
  });
  it('top n sorts by amount', () => {
    expect(topN([{ totalPoisha: 1 }, { totalPoisha: 9 }, { totalPoisha: 5 }], 2).map((r) => r.totalPoisha)).toEqual([9, 5]);
  });
});
