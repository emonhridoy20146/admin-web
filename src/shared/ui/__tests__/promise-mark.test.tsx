import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { initI18n, i18n } from '@/shared/i18n';
import { setFormatPrefs } from '@/shared/lib/format';
import { PromiseMark } from '../badge';
import { inBrokenList, promiseMark, STATUS, toneClass } from '../status';

beforeAll(() => {
  initI18n({}, 'en');
});
afterEach(async () => {
  cleanup();
  await i18n.changeLanguage('en');
  setFormatPrefs({ locale: 'en', bnDigits: false });
});

const latest = { id: 'p', status: 'open' as const, createdDate: '2026-11-20', promisedDate: '2026-11-28', promisedAmountPoisha: 500000, paidTowardsPoisha: 0 };

/** FR-W-078 (contract 1.54.0 `CustomerPromiseCycle`): the promise marker of rows, map pins, ⌘K hits and the customer page. */
describe('promiseMark', () => {
  it('is nothing for none, an older server (no cycle) and resolved on a row', () => {
    expect(promiseMark(undefined)).toBeNull();
    expect(promiseMark({ state: 'none' })).toBeNull();
    expect(promiseMark({ state: 'resolved', resolvedBy: 'kept' })).toBeNull();
    expect(promiseMark('resolved')).toBeNull();
  });
  it('tells "paid, promise open" apart from "promise open" (paid earlier is never kept)', () => {
    expect(promiseMark({ state: 'open', paidAfterLatestPromise: true, latest })?.status).toBe('promise_paid_open');
    expect(promiseMark({ state: 'open', paidAfterLatestPromise: false, latest })).toMatchObject({ status: 'promise_open', date: '2026-11-28' });
  });
  it('broken and partly kept carry the days and the number of breaks', () => {
    expect(promiseMark({ state: 'broken', daysSinceBroken: 4, breakCount: 3 })).toMatchObject({ status: 'promise_broken', days: 4, breaks: 3 });
    expect(promiseMark({ state: 'partial', daysSinceBroken: 0, breakCount: 1 })).toMatchObject({ status: 'promise_partial', days: 0, breaks: 1 });
    expect(promiseMark('broken')).toMatchObject({ status: 'promise_broken', days: null, breaks: 0 });
  });
  it('shows resolved on the customer page only', () => {
    expect(promiseMark({ state: 'resolved', resolvedBy: 'paid' }, { withResolved: true })?.status).toBe('promise_resolved_paid');
    expect(promiseMark({ state: 'resolved', resolvedBy: 'kept' }, { withResolved: true })?.status).toBe('promise_resolved_kept');
  });
  it('broken list = broken or partly kept', () => {
    expect(inBrokenList('broken')).toBe(true);
    expect(inBrokenList({ state: 'partial' })).toBe(true);
    expect(inBrokenList({ state: 'open' })).toBe(false);
    expect(inBrokenList(undefined)).toBe(false);
  });
  it('broken is red, partly kept orange (tokens only), each with its own icon and label', () => {
    expect(STATUS.promise_broken!.tone).toBe('danger');
    expect(STATUS.promise_partial!.tone).toBe('partial');
    expect(toneClass.partial).toBe('bg-st-bad-suggested-bg text-st-bad-suggested');
    for (const s of ['promise_open', 'promise_paid_open', 'promise_broken', 'promise_partial', 'promise_resolved_kept', 'promise_resolved_paid']) {
      expect(STATUS[s]?.icon).toBeTruthy();
      expect(STATUS[s]?.label).toBe(`status.${s}`);
    }
  });
});

describe('<PromiseMark>', () => {
  it('reads "Promise broken · 5 days ×3" with the full sentence for screen readers', () => {
    render(<PromiseMark of={{ state: 'broken', daysSinceBroken: 5, breakCount: 3, paidAfterLatestPromise: false, latest }} />);
    const m = screen.getByTestId('promise-mark');
    expect(m).toHaveAttribute('data-status', 'promise_broken');
    expect(m.textContent).toContain('Promise broken · 5 days ×3');
    expect(m).toHaveAttribute('title', 'The latest promise broke 5 days ago and nothing was paid since. Broken 3 times in all.');
  });
  it('a single break has no ×1; partly kept reads "Partly kept"', () => {
    render(<PromiseMark of={{ state: 'partial', daysSinceBroken: 2, breakCount: 1 }} />);
    expect(screen.getByTestId('promise-mark').textContent).toMatch(/^Partly kept · 2 days\./);
  });
  it('in Bangla the partly kept marker is "আংশিক" with Bangla digits', async () => {
    await i18n.changeLanguage('bn');
    setFormatPrefs({ locale: 'bn', bnDigits: true });
    render(<PromiseMark of={{ state: 'partial', daysSinceBroken: 3, breakCount: 2 }} />);
    expect(screen.getByTestId('promise-mark').textContent).toContain('আংশিক · ৩ দিন ×২');
  });
  it('compact (⌘K) leaves the days out; a bare state works', () => {
    render(<PromiseMark of="broken" compact />);
    expect(screen.getByTestId('promise-mark').textContent).toMatch(/^Promise broken\./);
  });
});
