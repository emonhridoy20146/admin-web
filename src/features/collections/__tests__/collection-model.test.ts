import { describe, expect, it } from 'vitest';
import { canVoid, orderedTotals, presetFor, rangeFor } from '../model/collection';

describe('collection model', () => {
  it('builds Dhaka business-date ranges', () => {
    expect(rangeFor('today', '2026-11-15')).toEqual({ from: '2026-11-15', to: '2026-11-15' });
    expect(rangeFor('7d', '2026-11-15')).toEqual({ from: '2026-11-09', to: '2026-11-15' });
    expect(rangeFor('yesterday', '2026-03-01')).toEqual({ from: '2026-02-28', to: '2026-02-28' });
    expect(presetFor('2026-11-09', '2026-11-15', '2026-11-15')).toBe('7d');
    expect(presetFor('2026-11-01', '2026-11-15', '2026-11-15')).toBeNull();
  });
  it('allows voiding only before ERP posting', () => {
    expect(canVoid('received')).toBe(true);
    expect(canVoid('posting_failed')).toBe(true);
    expect(canVoid('posted')).toBe(false);
    expect(canVoid('resolved_posted')).toBe(false);
    expect(canVoid(undefined)).toBe(false);
  });
  it('orders totals in the fixed payment-method order', () => {
    const r = orderedTotals({ nagad: 100, cash: 300 });
    expect(r.map((x) => x.method)).toEqual(['cash', 'nagad']);
    expect(r[0]!.share).toBeCloseTo(0.75);
  });
});

import { isNotCounted, isPendingInField, notCountedReason } from '../model/collection';

/** Owner report 2026-12-12 + contract 1.82.0: the server's `counted` decides, never a status list. */
describe('which collections count', () => {
  it('follows the server: a posted payment removed in the ERP is not counted', () => {
    const c = { status: 'posted', counted: false, notCountedReason: 'reversed_in_erp' as const, erpReversed: true };
    expect(isNotCounted(c)).toBe(true);
    expect(notCountedReason(c)).toBe('reversed_in_erp');
    expect(isNotCounted({ status: 'posted', counted: true })).toBe(false);
  });
  it('gives the reason the server sends', () => {
    for (const r of ['withdrawn', 'voided', 'refunded', 'reversed_in_erp'] as const) expect(notCountedReason({ status: 'voided', counted: false, notCountedReason: r })).toBe(r);
  });
  it('older answers without the field: by status, and the collector withdrawal from voided.kind', () => {
    expect(notCountedReason({ status: 'voided' })).toBe('voided');
    expect(notCountedReason({ status: 'voided', voided: { kind: 'withdrawn' } })).toBe('withdrawn');
    expect(notCountedReason({ status: 'resolved_voided' })).toBe('voided');
    expect(notCountedReason({ status: 'resolved_refund' })).toBe('refunded');
    expect(notCountedReason({ status: 'posted', erpReversed: true })).toBe('reversed_in_erp');
    for (const s of ['received', 'posting', 'posted', 'conflict', 'posting_failed', 'resolved_posted']) expect(isNotCounted({ status: s })).toBe(false);
    expect(isNotCounted(undefined)).toBe(false);
  });
  it('pending in the field is only counted money still waiting for the ERP', () => {
    for (const s of ['received', 'posting', 'posting_failed', 'conflict']) expect(isPendingInField({ status: s })).toBe(true);
    for (const s of ['posted', 'resolved_posted', 'voided', 'resolved_voided', 'resolved_refund']) expect(isPendingInField({ status: s })).toBe(false);
    expect(isPendingInField({ status: 'received', counted: false, notCountedReason: 'withdrawn' })).toBe(false);
  });
});
