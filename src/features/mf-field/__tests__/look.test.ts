import { describe, expect, it } from 'vitest';
import bn from '../i18n/bn.json';
import en from '../i18n/en.json';
import { CANCEL_CODES, PROMISE_STATUSES, RESOLVE_CODES } from '../api/hooks';
import { OUTCOME_LOOK, PROMISE_LOOK } from '../lib/look';

describe('promise and visit looks', () => {
  it('every promise status has a tone, an icon and a word in both languages', () => {
    for (const s of PROMISE_STATUSES) {
      expect(PROMISE_LOOK[s].tone).toBeTruthy();
      expect(PROMISE_LOOK[s].icon).toBeTruthy();
      expect((bn.promises.s as Record<string, string>)[s]).toBeTruthy();
      expect((en.promises.s as Record<string, string>)[s]).toBeTruthy();
    }
  });
  it('broken is red, kept is green, partly kept is its own orange, so colour carries the meaning', () => {
    expect(PROMISE_LOOK.broken.tone).toBe('danger');
    expect(PROMISE_LOOK.kept.tone).toBe('paid');
    expect(PROMISE_LOOK.partially_kept.tone).toBe('partial');
    expect(new Set([PROMISE_LOOK.broken.icon, PROMISE_LOOK.kept.icon, PROMISE_LOOK.partially_kept.icon]).size).toBe(3);
  });
  it('every reason code and visit outcome is worded', () => {
    for (const c of CANCEL_CODES) expect((bn.promises.cancel.codes as Record<string, string>)[c]).toBeTruthy();
    for (const c of RESOLVE_CODES) expect((bn.promises.resolve.codes as Record<string, string>)[c]).toBeTruthy();
    for (const o of Object.keys(OUTCOME_LOOK)) expect((bn.outcome as Record<string, string>)[o]).toBeTruthy();
  });
});
