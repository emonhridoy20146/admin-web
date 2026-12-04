import { describe, expect, it } from 'vitest';
import { mfReportsManifest } from '../manifest';
import bn from '../i18n/bn.json';
import en from '../i18n/en.json';

describe('mf-reports manifest', () => {
  it('every route is gated by an MF key (reports have no sub-flag: the master flag gates them)', () => {
    for (const r of mfReportsManifest.routes ?? []) {
      expect(r.permission).toMatch(/^mf\./);
    }
  });
  it('bn and en have the same keys', () => {
    const keys = (o: object, p = ''): string[] => Object.entries(o).flatMap(([k, v]) => (typeof v === 'object' && v ? keys(v, `${p}${k}.`) : [`${p}${k}`]));
    expect(keys(bn).sort()).toEqual(keys(en).sort());
  });
});
