import { afterAll, describe, expect, it, vi } from 'vitest';

/**
 * FR-W-078 fixtures (contract 1.54.0, FR-PRM-007): the e2e journey `promise-history.spec.ts` needs broken and partly
 * kept customers (one broken more than once), a customer who paid earlier this month and has a new open promise, and
 * the mock must follow the server's rules for `promiseCycle`. Checked here so a seed change cannot break it unseen.
 */
describe('mock data: promise cycles', async () => {
  // the seed is relative to "now": pin the clock to the day the journey uses (CLAUDE.md §6), so the first days of a
  // month (no payment "earlier this month" yet) cannot fail it
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-11-30T12:00:00+06:00'));
  afterAll(() => vi.useRealTimers());
  vi.resetModules();
  const db = await import('../db');
  const { mockPromiseCycle } = await import('../handlers');
  const month = db.today().slice(0, 7);
  const cycles = db.customers.map((c) => ({ c, cy: mockPromiseCycle(c) }));

  it('every promise carries the Dhaka date it was made', () => {
    for (const p of db.promises) expect(p.row.createdDate).toBe(db.dhakaDate(p.row.createdAt ?? ''));
  });
  it('has broken and partly kept customers, one of them broken more than once', () => {
    expect(cycles.filter((x) => x.cy.state === 'broken').length).toBeGreaterThanOrEqual(3);
    expect(cycles.filter((x) => x.cy.state === 'partial').length).toBeGreaterThanOrEqual(2);
    expect(cycles.some((x) => ['broken', 'partial'].includes(x.cy.state) && x.cy.breakCount > 1)).toBe(true);
  });
  it('has a customer who paid earlier this month and has a new open promise (must not look kept)', () => {
    const hit = cycles.find(({ c, cy }) => cy.state === 'open' && !cy.paidAfterLatestPromise && (c.detail.payments ?? []).some((p) => !p.reversed && !p.returned && (p.date ?? '').startsWith(month)));
    expect(hit).toBeTruthy();
  });
  it('follows the contract for each state', () => {
    for (const { c, cy } of cycles) {
      const mine = db.promises.filter((p) => p.row.customerId === c.item.id);
      expect(cy.breakCount).toBe(mine.filter((p) => ['broken', 'partially_kept'].includes(p.row.status ?? '')).length);
      expect(cy.month.month).toBe(month);
      if (cy.state === 'none') {
        expect(cy.latest).toBeNull();
        continue;
      }
      expect(cy.latest).toBeTruthy();
      if (cy.state === 'broken' || cy.state === 'partial') {
        expect(cy.brokenDate).toBe(cy.latest!.promisedDate);
        expect(cy.daysSinceBroken).toBeGreaterThanOrEqual(0);
        expect(cy.latest!.status).toBe(cy.state === 'broken' ? 'broken' : 'partially_kept');
      } else {
        expect(cy.brokenDate).toBeNull();
        expect(cy.daysSinceBroken).toBeNull();
      }
      if (cy.state === 'resolved') expect(['kept', 'paid']).toContain(cy.resolvedBy);
      else expect(cy.resolvedBy).toBeNull();
      if (cy.state === 'open') expect(cy.latest!.status).toBe('open');
    }
  });
});
