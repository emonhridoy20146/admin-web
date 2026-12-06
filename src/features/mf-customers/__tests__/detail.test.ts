import { describe, expect, it } from 'vitest';
import { csvRow, maskPhone, nidView, promiseChains, readableValue, takaPlain } from '../model/detail';

const lk = { branch: (id: string) => (id === 'b1' ? 'Galachipa' : null), user: (id: string) => (id === 'u-1' ? 'Anwar' : null) };

describe('member detail helpers', () => {
  it('masks phones and NID', () => {
    expect(maskPhone('+8801712345678')).toBe('017****5678');
    expect(maskPhone('01712345678')).toBe('017****5678');
    expect(nidView(null, '1234')).toEqual({ text: '•••• 1234', masked: true });
    expect(nidView('1990123456789', '6789').masked).toBe(false);
  });
  it('groups promises into follow-up chains, oldest first inside a chain', () => {
    const p = [
      { id: 'c', followUpOf: 'b', promisedDate: '2026-12-09', attempt: 3 },
      { id: 'b', followUpOf: 'a', promisedDate: '2026-11-26', attempt: 2 },
      { id: 'a', promisedDate: '2026-11-15', attempt: 1 },
      { id: 'z', promisedDate: '2026-06-01', attempt: 1 },
    ];
    const chains = promiseChains(p);
    expect(chains.map((c) => c.map((x) => x.id))).toEqual([['a', 'b', 'c'], ['z']]);
  });
  it('shows names and coordinates, never ids or JSON', () => {
    expect(readableValue('branchId', 'b1', lk, '-')).toBe('Galachipa');
    expect(readableValue('branchId', 'b9', lk, '-')).toBe('-');
    expect(readableValue('assigneeId', 'u-1', lk, '-')).toBe('Anwar');
    expect(readableValue('location', { lat: 22.3, lng: 90.4 }, lk, '-')).toBe('22.30000, 90.40000');
    expect(readableValue('location', null, lk, '-')).toBe('-');
    expect(readableValue('x', '507f1f77bcf86cd799439011', lk, '-')).toBe('-');
  });
  it('shows a samity change as "code · name", and an unknown or removed samity as empty', () => {
    const withSamity = { ...lk, samity: (id: string) => (id === 'sm-1' ? 'GLC-01 · Bazar' : null) };
    expect(readableValue('samityId', 'sm-1', withSamity, '-')).toBe('GLC-01 · Bazar');
    expect(readableValue('samityId', 'sm-9', withSamity, '-')).toBe('-');
    expect(readableValue('samityId', null, withSamity, '-')).toBe('-');
    expect(readableValue('samityId', 'sm-1', lk, '-')).toBe('-');
  });
  it('writes safe CSV with plain taka', () => {
    expect(takaPlain(1234567)).toBe('12345.67');
    expect(takaPlain(-50)).toBe('-0.50');
    expect(csvRow(['=cmd', 'a,b', 'q"x'])).toBe("'=cmd,\"a,b\",\"q\"\"x\"");
  });
});
