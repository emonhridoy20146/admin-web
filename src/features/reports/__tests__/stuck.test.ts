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
