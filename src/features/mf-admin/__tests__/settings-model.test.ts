import { describe, expect, it } from 'vitest';
import { fromInput, group, toInput } from '../pages/settings-page';

describe('MF settings inputs', () => {
  it('lists are comma separated both ways', () => {
    expect(toInput(['cash', 'bkash'])).toBe('cash, bkash');
    expect(fromInput(['x'], 'cash, bkash , ,nagad')).toEqual(['cash', 'bkash', 'nagad']);
  });
  it('numbers stay numbers, strings stay strings, objects round-trip as JSON', () => {
    expect(fromInput(30, '45')).toBe(45);
    expect(fromInput('AA', 'BB')).toBe('BB');
    expect(fromInput({ a: 1 }, '{"a":2}')).toEqual({ a: 2 });
    expect(() => fromInput({ a: 1 }, '{oops')).toThrow();
    expect(toInput({ a: 1 })).toContain('"a": 1');
  });
  it('groups by the first two key parts', () => {
    expect(group('mf.loans.maxActivePerCustomer')).toBe('mf.loans');
  });
});
