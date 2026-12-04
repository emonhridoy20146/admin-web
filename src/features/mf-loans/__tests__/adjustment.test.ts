import { describe, expect, it } from 'vitest';
import { adjustmentValid, signedTakaToPoisha } from '../model/adjustment';

describe('adjustment form (FR-MF-064)', () => {
  it('signed taka become signed poisha; zero and junk are refused', () => {
    expect(signedTakaToPoisha('-500')).toBe(-50_000);
    expect(signedTakaToPoisha('−৫০০')).toBe(-50_000);
    expect(signedTakaToPoisha('+12.5')).toBe(1_250);
    expect(signedTakaToPoisha('0')).toBeNull();
    expect(signedTakaToPoisha('1.234')).toBeNull();
    expect(signedTakaToPoisha('x')).toBeNull();
  });
  it('needs an amount and a reason of at least 10 characters', () => {
    expect(adjustmentValid('-500', 'owner waived it')).toBe(true);
    expect(adjustmentValid('-500', 'short')).toBe(false);
    expect(adjustmentValid('', 'a long enough reason')).toBe(false);
  });
});
