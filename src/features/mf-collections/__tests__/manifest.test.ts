import { describe, expect, it } from 'vitest';
import { mfCollectionsManifest } from '../manifest';
import bn from '../i18n/bn.json';
import en from '../i18n/en.json';

describe('mf-collections manifest', () => {
  it('routes are gated by an MF key and the collections flag; the conflicts page is not in the menu', () => {
    for (const r of mfCollectionsManifest.routes ?? []) {
      expect(r.permission).toMatch(/^mf\.collection\./);
      expect(r.flag).toBe('mf.module.collections');
    }
    expect((mfCollectionsManifest.routes ?? []).find((r) => r.path.endsWith('/conflicts'))?.hidden).toBe(true);
  });
  it('bn and en have the same keys', () => {
    const keys = (o: object, p = ''): string[] => Object.entries(o).flatMap(([k, v]) => (typeof v === 'object' && v ? keys(v, `${p}${k}.`) : [`${p}${k}`]));
    expect(keys(bn).sort()).toEqual(keys(en).sort());
  });
});
