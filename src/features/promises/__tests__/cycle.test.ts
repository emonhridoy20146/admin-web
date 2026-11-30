import { describe, expect, it } from 'vitest';
import { brokenRow, monthSummary, tabOf } from '../model/cycle';

const month = { month: '2026-11', made: 3, kept: 1, partial: 1, broken: 1 };
const latest = { id: 'p9', status: 'partially_kept' as const, createdDate: '2026-11-10', promisedDate: '2026-11-20', promisedAmountPoisha: 500000, paidTowardsPoisha: 200000, createdByName: 'Rahim' };

/** FR-W-078 (contract 1.54.0, FR-PRM-007). */
describe('promise cycle model', () => {
  it('month summary from promiseCycle.month; an older server keeps partly kept unknown', () => {
    expect(monthSummary({ promiseCycle: { state: 'open', breakCount: 0, paidAfterLatestPromise: false, month } })).toEqual({ made: 3, kept: 1, partial: 1, broken: 1 });
    expect(monthSummary({ activity: { month: '2026-11', visitCount: 0, visitedToday: false, paidPoisha: 0, pendingPoisha: 0, promisesMade: 2, promisesKept: 1, promisesBroken: 1 } })).toEqual({ made: 2, kept: 1, partial: null, broken: 1 });
    expect(monthSummary({})).toEqual({ made: null, kept: null, partial: null, broken: null });
  });
  it('a broken-list row: days, breaks, who promised, paid of promised', () => {
    const r = brokenRow({ state: 'partial', brokenDate: '2026-11-20', daysSinceBroken: 10, breakCount: 3, paidAfterLatestPromise: true, latest, month });
    expect(r).toEqual({ state: 'partial', brokenDate: '2026-11-20', days: 10, breaks: 3, byName: 'Rahim', promisedPoisha: 500000, paidPoisha: 200000, paidShare: 0.4, latestId: 'p9' });
  });
  it('only broken and partly kept customers are rows; breaks are at least 1', () => {
    expect(brokenRow({ state: 'open', breakCount: 2, paidAfterLatestPromise: false, month })).toBeNull();
    expect(brokenRow({ state: 'resolved', resolvedBy: 'paid', breakCount: 2, paidAfterLatestPromise: true, month })).toBeNull();
    expect(brokenRow(undefined)).toBeNull();
    expect(brokenRow({ state: 'broken', breakCount: 0, paidAfterLatestPromise: false, month, latest: { ...latest, status: 'broken', paidTowardsPoisha: 0 } })?.breaks).toBe(1);
  });
  it('the page opens on Broken; a tab in the link wins; old All-filter links open All', () => {
    const p = (q: string) => new URLSearchParams(q);
    expect(tabOf(p(''))).toBe('broken');
    expect(tabOf(p('tab=today'))).toBe('today');
    expect(tabOf(p('tab=nonsense'))).toBe('broken');
    expect(tabOf(p('nofollow=1'))).toBe('all');
    expect(tabOf(p('from=2026-11-01&to=2026-11-30&status=kept'))).toBe('all');
    expect(tabOf(p('drawer=abc'))).toBe('all');
    expect(tabOf(p('tab=broken&status=kept'))).toBe('broken');
  });
});
