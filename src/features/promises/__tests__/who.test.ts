import { describe, expect, it } from 'vitest';
import { makerOf, otherOwner, payersOf, personLine, promisedByOf } from '../model/who';

describe('who made / owns / paid (FR-W-084)', () => {
  it('one line with the branch code', () => {
    expect(personLine({ id: 'u1', name: 'Karim', branchCode: 'BRL01' })).toBe('Karim · BRL01');
    expect(personLine({ name: 'Karim', branchCode: null })).toBe('Karim');
    expect(personLine({ name: ' ' })).toBe('');
    expect(personLine(null)).toBe('');
  });

  it('maker falls back to createdByName, then the owner', () => {
    expect(makerOf({ maker: { id: 'b', name: 'B', branchCode: 'BRL01' }, createdByName: 'old' })).toEqual({ id: 'b', name: 'B', branchCode: 'BRL01' });
    expect(makerOf({ createdByName: 'A' })).toEqual({ name: 'A' });
    expect(makerOf({ owner: { id: 'o', name: 'O' } })).toEqual({ name: 'O' });
    expect(makerOf({})).toBeNull();
  });

  it('owner only when it is someone else', () => {
    const owner = { id: 'a', name: 'A', branchCode: 'BRL01' };
    expect(otherOwner({ maker: { id: 'b', name: 'B' }, owner })).toEqual(owner);
    expect(otherOwner({ maker: { id: 'a', name: 'A' }, owner })).toBeNull();
    expect(otherOwner({ createdBy: 'a', owner })).toBeNull();
    expect(otherOwner({ maker: { id: 'b', name: 'B' }, owner: null })).toBeNull();
  });

  it('"promised by" is the latest promise, not the earliest open one (the 2026-12-03 complaint)', () => {
    expect(promisedByOf({ promiseCycle: { latest: { maker: { id: 'b', name: 'Manager B', branchCode: 'BRL01' }, createdByName: 'Manager B' } }, openPromise: { createdByName: 'Staff A' } })).toBe('Manager B · BRL01');
    expect(promisedByOf({ promiseCycle: { latest: { createdByName: 'Manager B' } }, openPromise: { createdByName: 'Staff A' } })).toBe('Manager B');
    expect(promisedByOf({ promiseCycle: { latest: null }, openPromise: { createdByName: 'Staff A' } })).toBe('Staff A');
    expect(promisedByOf({})).toBeNull();
  });

  it('payers: collectors, then the ERP employee of office payments, each once', () => {
    expect(
      payersOf({
        collections: [{ collector: { name: 'Rakib', branchCode: 'BRL01' } }],
        erpPayments: [
          { collector: { name: 'Rakib', branchCode: 'BRL01' }, registeredBy: { name: 'Rakib', branchCode: 'BRL01' } },
          { collector: null, registeredBy: { name: 'Manager A', branchCode: 'BRL01' } },
          { collector: null, registeredBy: null },
        ],
      }),
    ).toEqual(['Rakib · BRL01', 'Manager A · BRL01']);
    expect(payersOf(null)).toEqual([]);
  });
});
