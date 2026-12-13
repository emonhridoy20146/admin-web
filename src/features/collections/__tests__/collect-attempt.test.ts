import { describe, expect, it } from 'vitest';
import { attemptFor } from '../model/collect-attempt';

/** Money action: a retry of the same payment is sent once; another payment is never a replay of the previous one. */
describe('attemptFor', () => {
  let n = 0;
  const uuid = () => `id-${++n}`;
  const body = { customerId: 'c1', amountPoisha: 50000, method: 'cash', receiptNo: 'R-1' };

  it('gives a key, a clientId and the time of the first try', () => {
    const a = attemptFor(null, body, new Date('2026-12-12T04:00:00.000Z'), uuid);
    expect(a.key).not.toBe(a.clientId);
    expect(a.recordedAt).toBe('2026-12-12T04:00:00.000Z');
  });

  it('reuses everything when the same payment is retried', () => {
    const a = attemptFor(null, body, new Date('2026-12-12T04:00:00.000Z'), uuid);
    const b = attemptFor(a, { ...body }, new Date('2026-12-12T04:05:00.000Z'), uuid);
    expect(b).toBe(a);
  });

  it('starts a new attempt when anything in the payment changed', () => {
    const a = attemptFor(null, body, new Date(), uuid);
    for (const changed of [{ ...body, amountPoisha: 60000 }, { ...body, customerId: 'c2' }, { ...body, receiptNo: 'R-2' }, { ...body, method: 'bkash' }]) {
      const b = attemptFor(a, changed, new Date(), uuid);
      expect(b.key).not.toBe(a.key);
      expect(b.clientId).not.toBe(a.clientId);
    }
  });

  it('starts a new attempt after a success (previous attempt cleared)', () => {
    const a = attemptFor(null, body, new Date(), uuid);
    const b = attemptFor(null, body, new Date(), uuid);
    expect(b.key).not.toBe(a.key);
  });
});
