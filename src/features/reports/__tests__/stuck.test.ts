import { describe, expect, it } from 'vitest';
import { ageParts, STUCK_KINDS, stuckHref } from '../model/stuck';

describe('stuck items (FR-REP-014)', () => {
  it('lists every kind of the contract once, money first', () => {
    expect(new Set(STUCK_KINDS).size).toBe(9);
    expect(STUCK_KINDS[0]).toBe('collection_conflict');
  });
  it('opens only panel pages', () => {
    expect(stuckHref('/collections/conflicts/?id=1')).toBe('/collections/conflicts/?id=1');
    for (const bad of ['/api/v1/outbox', '//evil', 'https://x', '', null, undefined]) expect(stuckHref(bad)).toBeNull();
  });
  it('age in days and hours, minutes only when short', () => {
    expect(ageParts(45)).toEqual({ d: 0, h: 0, m: 45 });
    expect(ageParts(150)).toEqual({ d: 0, h: 2, m: 0 });
    expect(ageParts(3 * 1440 + 125)).toEqual({ d: 3, h: 2, m: 0 });
  });
});

describe('most urgent first', () => {
  it('orders by kind (money first), then the longest wait', async () => {
    const { sortStuck, ageTone } = await import('../model/stuck');
    const rows = [
      { kind: 'cash_not_deposited' as const, ageMin: 9000 },
      { kind: 'collection_failed' as const, ageMin: 60 },
      { kind: 'cash_not_deposited' as const, ageMin: 99999 },
      { kind: 'collection_conflict' as const, ageMin: 10 },
    ];
    expect(sortStuck(rows).map((r) => `${r.kind}:${r.ageMin}`)).toEqual(['collection_conflict:10', 'collection_failed:60', 'cash_not_deposited:99999', 'cash_not_deposited:9000']);
    expect([ageTone(60), ageTone(1440), ageTone(5000)]).toEqual(['plain', 'warn', 'late']);
  });
});
