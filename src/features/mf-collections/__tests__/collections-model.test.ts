import { describe, expect, it } from 'vitest';
import { aggregateByDay, aggregateByStaff, kpisOf, matchesSearch, orderedMethods, toCsv, type Row } from '../model/collections';

const row = (o: Partial<Row> & { id: string }): Row => ({ customerId: 'c1', collector: { id: 'u1', name: { bn: 'রহিম', en: 'Rahim' } }, amountPoisha: 100000, method: 'cash', receiptNo: `R-${o.id}`, recordedAt: '2026-12-05T04:00:00.000Z', businessDate: '2026-12-05', status: 'received', counted: true, flags: [], ...o });
const rows: Row[] = [
  row({ id: '1' }),
  row({ id: '2', amountPoisha: 250000, method: 'bkash', recordedAt: '2026-12-05T08:30:00.000Z' }),
  row({ id: '3', collector: { id: 'u2', name: { bn: 'করিম', en: 'Karim' } }, amountPoisha: 50000, businessDate: '2026-12-04', recordedAt: '2026-12-04T05:00:00.000Z' }),
  row({ id: '4', status: 'voided', counted: false, amountPoisha: 999900 }),
  row({ id: '5', status: 'conflict', counted: false }),
];

describe('collections model', () => {
  it('by staff counts only counted receipts and the shares add up to 1', () => {
    const s = aggregateByStaff(rows);
    expect(s.map((x) => [x.id, x.count, x.totalPoisha, x.cashPoisha, x.otherPoisha])).toEqual([['u1', 2, 350000, 100000, 250000], ['u2', 1, 50000, 50000, 0]]);
    expect(s[0]!.avgPoisha).toBe(175000);
    expect(s[0]!.first).toBe('2026-12-05T04:00:00.000Z');
    expect(s[0]!.last).toBe('2026-12-05T08:30:00.000Z');
    expect(s.reduce((a, b) => a + b.share, 0)).toBeCloseTo(1);
  });
  it('staff total, day total and KPI total are the same number', () => {
    const k = kpisOf(rows);
    expect(aggregateByStaff(rows).reduce((a, b) => a + b.totalPoisha, 0)).toBe(k.totalPoisha);
    expect(aggregateByDay(rows).reduce((a, b) => a + b.totalPoisha, 0)).toBe(k.totalPoisha);
    expect(k).toMatchObject({ totalPoisha: 400000, receipts: 3, avgPoisha: 133333, voided: 1 });
  });
  it('by day is newest first', () => {
    expect(aggregateByDay(rows).map((d) => [d.date, d.count, d.staff])).toEqual([['2026-12-05', 2, 1], ['2026-12-04', 1, 1]]);
  });
  it('methods keep a fixed order and unknown ones follow', () => {
    expect(orderedMethods({ bkash: 1, cash: 3, zap: 1 }).map((m) => m.method)).toEqual(['cash', 'bkash', 'zap']);
  });
  it('search finds receipt, member and collector', () => {
    const name = () => 'ফাতেমা বেগম';
    expect(matchesSearch(rows[0]!, 'r-1', name)).toBe(true);
    expect(matchesSearch(rows[0]!, 'ফাতেমা', name)).toBe(true);
    expect(matchesSearch(rows[0]!, 'rahim', name)).toBe(true);
    expect(matchesSearch(rows[0]!, 'zzz', name)).toBe(false);
  });
  it('csv quotes, escapes and neutralises formulas', () => {
    expect(toCsv(['a', 'b'], [['x,y', '=SUM(A1)'], [1, 'say "hi"']])).toBe('﻿a,b\r\n"x,y",\'=SUM(A1)\r\n1,"say ""hi"""\r\n');
  });
});
