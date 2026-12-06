import { describe, expect, it } from 'vitest';
import { nextDueOf, sortLoans, totalsOf, type LoanRowLike } from '../model/loan-row';

const loan = (o: Partial<LoanRowLike>): LoanRowLike => ({
  id: 'l', loanNo: 'LN-1', branchId: 'b', takenOn: '2026-01-01', maturityDate: '2027-01-01', principalPoisha: 100, openingReceivablePoisha: 120, outstandingPoisha: 50, arrearsPoisha: 0, daysOverdue: 0,
  maturedUnpaid: false, dueToday: false, status: 'active', plan: { frequency: 'weekly', firstDueDate: '2026-01-08' }, customer: { id: 'c', name: { bn: 'ক' }, code: 'C1' }, ...o,
});

describe('nextDueOf', () => {
  it('rolls a weekly plan forward to the first date not before today', () => {
    expect(nextDueOf(loan({}), '2026-01-20')).toBe('2026-01-22');
    expect(nextDueOf(loan({}), '2026-01-22')).toBe('2026-01-22');
  });
  it('keeps a first due date in the future', () => expect(nextDueOf(loan({}), '2026-01-01')).toBe('2026-01-08'));
  it('handles daily and monthly plans', () => {
    expect(nextDueOf(loan({ plan: { frequency: 'daily', firstDueDate: '2026-01-02' } }), '2026-01-10')).toBe('2026-01-10');
    expect(nextDueOf(loan({ plan: { frequency: 'monthly', firstDueDate: '2026-01-31' } }), '2026-02-15')).toBe('2026-03-03');
  });
  it('is null when not active or past maturity', () => {
    expect(nextDueOf(loan({ status: 'paid_off' }), '2026-01-20')).toBeNull();
    expect(nextDueOf(loan({ maturityDate: '2026-01-10' }), '2026-01-20')).toBeNull();
  });
});

describe('sortLoans / totalsOf', () => {
  it('sorts by number ascending and descending', () => {
    const rows = [loan({ id: 'a', outstandingPoisha: 5 }), loan({ id: 'b', outstandingPoisha: 9 })];
    expect(sortLoans(rows, '-outstandingPoisha').map((r) => r.id)).toEqual(['b', 'a']);
    expect(sortLoans(rows, 'outstandingPoisha').map((r) => r.id)).toEqual(['a', 'b']);
  });
  it('sums money and counts overdue', () => {
    const t = totalsOf([loan({ arrearsPoisha: 10, daysOverdue: 3 }), loan({ outstandingPoisha: -5, maturedUnpaid: true })]);
    expect(t).toMatchObject({ count: 2, arrearsPoisha: 10, outstandingPoisha: 50, overdue: 1, maturedUnpaid: 1 });
  });
});
