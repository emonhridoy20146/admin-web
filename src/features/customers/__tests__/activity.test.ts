import { describe, expect, it } from 'vitest';
import { untouched, workMarks, type Activity } from '../model/activity';

const none: Activity = { month: '2026-11', visitCount: 0, visitedToday: false, lastVisitAt: null, paidPoisha: 0, lastPaidDate: null, pendingPoisha: 0, promisesMade: 0, promisesKept: 0, promisesBroken: 0 };
const pinned = { lat: 22.7, lng: 90.35, status: 'ok' as const, source: 'erp' as const };
const promise = { id: 'p1', promisedDate: '2026-11-25', promisedAmountPoisha: 100000 } as never;

describe('customer work marks (FR-W-037)', () => {
  it('nothing done this month', () => {
    const m = workMarks({ activity: none, openPromise: null, location: pinned });
    expect(m).toEqual({ known: true, visit: null, paid: null, paidBeforePromise: false, promise: null, pin: true });
    expect(untouched(m)).toBe(true);
  });

  it('visit: today beats this month', () => {
    expect(workMarks({ activity: { ...none, visitCount: 2 }, location: pinned }).visit).toBe('month');
    expect(workMarks({ activity: { ...none, visitCount: 2, visitedToday: true }, location: pinned }).visit).toBe('today');
  });

  it('paid: ERP money this month, else field money still waiting; the two are not mixed', () => {
    expect(workMarks({ activity: { ...none, paidPoisha: 50000, pendingPoisha: 20000 }, location: pinned }).paid).toBe('paid');
    expect(workMarks({ activity: { ...none, pendingPoisha: 20000 }, location: pinned }).paid).toBe('pending');
  });

  it('promise: an open one first, then a broken one, then a kept one', () => {
    expect(workMarks({ activity: { ...none, promisesBroken: 1 }, openPromise: promise, location: pinned }).promise).toBe('open');
    expect(workMarks({ activity: { ...none, promisesBroken: 1, promisesKept: 1 }, location: pinned }).promise).toBe('broken');
    expect(workMarks({ activity: { ...none, promisesKept: 1 }, location: pinned }).promise).toBe('kept');
  });

  it('pin: only a usable pin counts', () => {
    expect(workMarks({ activity: none, location: { lat: null, lng: null, status: 'missing', source: 'erp' } }).pin).toBe(false);
    expect(workMarks({ activity: none, location: { ...pinned, status: 'overridden', source: 'overlay' } }).pin).toBe(true);
    expect(workMarks({ activity: none }).pin).toBe(false);
  });

  // FR-W-078 (contract 1.54.0): the promise mark follows the latest promise, carried over months
  const cycle = (state: string, extra: Record<string, unknown> = {}) =>
    ({ state, breakCount: 0, paidAfterLatestPromise: false, month: { month: '2026-11', made: 0, kept: 0, partial: 0, broken: 0 }, ...extra }) as never;
  it('promise cycle: broken, partly kept, open and resolved win over the month counters', () => {
    expect(workMarks({ activity: { ...none, promisesKept: 1 }, promiseCycle: cycle('broken'), location: pinned }).promise).toBe('broken');
    expect(workMarks({ activity: none, promiseCycle: cycle('partial'), location: pinned }).promise).toBe('partial');
    expect(workMarks({ activity: { ...none, promisesBroken: 2 }, promiseCycle: cycle('open'), location: pinned }).promise).toBe('open');
    expect(workMarks({ activity: none, promiseCycle: cycle('resolved', { resolvedBy: 'kept' }), location: pinned }).promise).toBe('kept');
    expect(workMarks({ activity: none, promiseCycle: cycle('resolved', { resolvedBy: 'paid' }), location: pinned }).promise).toBe('resolved');
    // `none` falls back to the month's counters (older behaviour)
    expect(workMarks({ activity: { ...none, promisesBroken: 1 }, promiseCycle: cycle('none'), location: pinned }).promise).toBe('broken');
  });
  it('paid earlier this month with a new open promise is not "done": the paid mark is muted', () => {
    const paid = { ...none, paidPoisha: 50000 };
    expect(workMarks({ activity: paid, promiseCycle: cycle('open'), location: pinned })).toMatchObject({ paid: 'paid', paidBeforePromise: true, promise: 'open' });
    // paid after the promise was made: a normal paid mark
    expect(workMarks({ activity: paid, promiseCycle: cycle('open', { paidAfterLatestPromise: true }), location: pinned }).paidBeforePromise).toBe(false);
    // no open promise: a normal paid mark
    expect(workMarks({ activity: paid, promiseCycle: cycle('resolved', { resolvedBy: 'paid' }), location: pinned }).paidBeforePromise).toBe(false);
    expect(workMarks({ activity: none, promiseCycle: cycle('open'), location: pinned }).paidBeforePromise).toBe(false);
  });

  it('an older server sends no activity: the marks are unknown, not "not done"', () => {
    const m = workMarks({ openPromise: promise, location: pinned });
    expect(m.known).toBe(false);
    expect(m.promise).toBe('open');
    expect(untouched(m)).toBe(false);
  });
});
