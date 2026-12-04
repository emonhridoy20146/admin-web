import { describe, expect, it } from 'vitest';
import { mfFieldManifest } from '../manifest';
import bn from '../i18n/bn.json';
import en from '../i18n/en.json';

describe('mf-field manifest', () => {
  it('every route is gated by an MF key and a module flag', () => {
    for (const r of mfFieldManifest.routes ?? []) {
      expect(r.permission).toMatch(/^mf\./);
      expect(r.flag).toMatch(/^mf\.module\./);
    }
  });
  it('bn and en have the same keys', () => {
    const keys = (o: object, p = ''): string[] => Object.entries(o).flatMap(([k, v]) => (typeof v === 'object' && v ? keys(v, `${p}${k}.`) : [`${p}${k}`]));
    expect(keys(bn).sort()).toEqual(keys(en).sort());
  });
});
