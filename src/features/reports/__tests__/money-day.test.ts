import { describe, expect, it } from 'vitest';
import { collectedPoisha, moneyDayLinks, splitsAgree } from '../model/money-day';
import type { MoneyBuckets } from '../api/reports';

const b = (o: Partial<MoneyBuckets> = {}): MoneyBuckets => ({
  collected: { cashPoisha: 70_000, nonCashPoisha: 30_000, count: 4 },
  notCounted: { poisha: 5_000, count: 1 },
  handedIn: { poisha: 60_000, count: 2 },
  notHandedIn: { poisha: 40_000, count: 2 },
  erp: { posted: { poisha: 80_000, count: 3 }, waiting: { poisha: 15_000, count: 1 }, problem: { poisha: 5_000, count: 0 } },
  ...o,
});

describe('money of the day (FR-REP-013)', () => {
  it('collected is cash + other methods; not counted stays apart', () => expect(collectedPoisha(b())).toBe(100_000));
  it('both splits add up to what was collected', () => {
    expect(splitsAgree(b())).toBe(true);
    expect(splitsAgree(b({ handedIn: { poisha: 1, count: 1 } }))).toBe(false);
    expect(splitsAgree(b({ erp: { posted: { poisha: 0, count: 0 }, waiting: { poisha: 0, count: 0 }, problem: { poisha: 0, count: 0 } } }))).toBe(false);
  });
  it('every figure opens its list for that day', () => {
    const l = moneyDayLinks('2026-12-12');
    expect(l.collected).toBe('/collections/?from=2026-12-12&to=2026-12-12');
    expect(l.mismatches).toBe('/reports/?tab=reconciliation&date=2026-12-12');
    expect(l.collector('u1')).toBe('/collections/?from=2026-12-12&to=2026-12-12&collectorId=u1');
  });
});

describe('money of the day links per branch (audit list B)', () => {
  it('a branch card opens that branch', () => {
    const l = moneyDayLinks('2026-12-12', 'b1');
    expect(l.collected).toBe('/collections/?from=2026-12-12&to=2026-12-12&branch=b1');
    expect(l.cash).toBe('/cash/?branch=b1');
    expect(l.problem).toBe('/collections/conflicts/?branch=b1');
    expect(l.collector('u1')).toBe('/collections/?from=2026-12-12&to=2026-12-12&collectorId=u1&branch=b1');
    expect(moneyDayLinks('2026-12-12').cash).toBe('/cash/');
  });
});
