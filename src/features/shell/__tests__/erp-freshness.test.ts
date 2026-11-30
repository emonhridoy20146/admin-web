import { describe, expect, it } from 'vitest';
import { freshnessAdvanced, freshnessLevel, lagSecAt, mergeMarks, pendingTotal, shouldQueueFallbackSync } from '../model/erp-freshness';
import { syncedEvent } from '../api/queries';

const NOW = Date.parse('2026-11-30T08:00:00.000Z');
const ago = (sec: number) => new Date(NOW - sec * 1000).toISOString();

describe('ERP freshness chip (FR-W-077, contract 1.56.0)', () => {
  it('colours by lag: fresh under 15 min, late under 60 min, stale after or never', () => {
    expect(freshnessLevel(lagSecAt({ lastSyncAt: ago(120) }, NOW))).toBe('ok');
    expect(freshnessLevel(lagSecAt({ lastSyncAt: ago(15 * 60 - 1) }, NOW))).toBe('ok');
    expect(freshnessLevel(lagSecAt({ lastSyncAt: ago(15 * 60) }, NOW))).toBe('warn');
    expect(freshnessLevel(lagSecAt({ lastSyncAt: ago(4 * 3600) }, NOW))).toBe('danger');
    expect(freshnessLevel(lagSecAt({ lastSyncAt: ago(17 * 3600) }, NOW))).toBe('danger');
    expect(lagSecAt({ lastSyncAt: null }, NOW)).toBe(-1);
    expect(freshnessLevel(-1)).toBe('danger');
  });

  it('new ERP data = lastSyncAt or lastWebhookAt moved on; the first read only sets the marks', () => {
    const first = { lastSyncAt: ago(600), lastWebhookAt: ago(60) };
    expect(freshnessAdvanced(null, first)).toBe(false);
    expect(freshnessAdvanced(first, first)).toBe(false);
    expect(freshnessAdvanced(first, { ...first, lastWebhookAt: ago(5) })).toBe(true);
    expect(freshnessAdvanced(first, { ...first, lastSyncAt: ago(10) })).toBe(true);
    expect(freshnessAdvanced(first, { ...first, lastSyncAt: ago(900) })).toBe(false); // older is not new
    expect(freshnessAdvanced({ lastSyncAt: null, lastWebhookAt: null }, { lastSyncAt: ago(1), lastWebhookAt: null })).toBe(true);
  });

  it('a finished sync\'s own lastSyncAt is remembered, so the next status read does not refetch again', () => {
    const before = { lastSyncAt: ago(600), lastWebhookAt: ago(60) };
    const afterSync = mergeMarks(before, { lastSyncAt: ago(1) });
    expect(afterSync).toEqual({ lastSyncAt: ago(1), lastWebhookAt: ago(60) });
    expect(freshnessAdvanced(afterSync, { lastSyncAt: ago(1), lastWebhookAt: ago(60) })).toBe(false);
    // an older value never moves a mark back
    expect(mergeMarks(afterSync, { lastSyncAt: ago(600), lastWebhookAt: null })).toEqual(afterSync);
  });

  it('light fallback: queues a run only when 10 min behind, nothing queued, at most every 10 min', () => {
    const fresh = { lastSyncAt: ago(120), pending: { syncRequests: 0 } };
    const stale = { lastSyncAt: ago(17 * 3600), pending: { syncRequests: 0 } };
    expect(shouldQueueFallbackSync(undefined, null, NOW)).toBe(false);
    expect(shouldQueueFallbackSync(fresh, null, NOW)).toBe(false);
    expect(shouldQueueFallbackSync(stale, null, NOW)).toBe(true);
    expect(shouldQueueFallbackSync({ lastSyncAt: null, pending: {} }, null, NOW)).toBe(true);
    expect(shouldQueueFallbackSync({ ...stale, pending: { syncRequests: 1 } }, null, NOW)).toBe(false);
    expect(shouldQueueFallbackSync(stale, NOW - 5 * 60_000, NOW)).toBe(false);
    expect(shouldQueueFallbackSync(stale, NOW - 10 * 60_000, NOW)).toBe(true);
  });

  it('adds up what is pending and names the scope of a sync for the UI event', () => {
    expect(pendingTotal({ refreshes: 2, syncRequests: 1, resumingBranches: 3 })).toBe(6);
    expect(pendingTotal(undefined)).toBe(0);
    expect(syncedEvent(undefined)).toEqual({ scope: 'all', source: 'sync' });
    expect(syncedEvent({ branchId: 'b1' })).toEqual({ scope: 'branch', branchId: 'b1', source: 'sync' });
    expect(syncedEvent({ customerId: 'c1' })).toEqual({ scope: 'customer', customerId: 'c1', source: 'sync' });
  });
});
