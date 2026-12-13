import { describe, expect, it } from 'vitest';
import { changeSummary, mapChanges, providerHosts, savedKeys, toMapDraft, validateMapDraft } from '../model/maps';

const GOOGLE = 'AIza' + 'a'.repeat(35);
const saved = { 'map.providers': { admin: { provider: 'osm' }, app: { provider: 'barikoi' } }, 'map.keys': { barikoi: 'saved-barikoi-key' }, 'map.offline': { allowed: false, maxAreaKm2: 100, maxZoom: 16 } };

describe('Settings → Maps model', () => {
  it('starts from the saved choice and never copies a saved key into the page', () => {
    const d = toMapDraft(saved);
    expect(d.providers.app.provider).toBe('barikoi');
    expect(d.newKeys).toEqual({});
    expect(JSON.stringify(d)).not.toContain('saved-barikoi-key');
    expect([...savedKeys(saved)]).toEqual(['barikoi']);
  });

  it('defaults when nothing is saved: OpenStreetMap for both, offline off', () => {
    const d = toMapDraft({});
    expect(d.providers).toEqual({ admin: { provider: 'osm' }, app: { provider: 'osm' } });
    expect(d.offline.allowed).toBe(false);
  });

  it('sends only what changed; a new key is merged with the saved ones (the server replaces the object)', () => {
    const d = toMapDraft(saved);
    expect(mapChanges(d, saved)).toEqual({});
    d.providers.admin = { provider: 'google' };
    d.newKeys.google = GOOGLE;
    const c = mapChanges(d, saved);
    expect(c['map.providers']).toEqual({ admin: { provider: 'google' }, app: { provider: 'barikoi' } });
    expect(c['map.keys']).toEqual({ barikoi: 'saved-barikoi-key', google: GOOGLE });
    expect(c['map.offline']).toBeUndefined();
    // the change list says what changed, never the key
    expect(JSON.stringify(changeSummary(c, d))).not.toContain(GOOGLE);
  });

  it('address suggestions (map.reverseGeocode, 1.97.0): on unless saved off, sent only when switched, listed in words', () => {
    expect(toMapDraft({}).reverseGeocode).toBe(true);
    expect(toMapDraft({ 'map.reverseGeocode': false }).reverseGeocode).toBe(false);
    const d = toMapDraft(saved);
    d.reverseGeocode = false;
    const c = mapChanges(d, saved);
    expect(c).toEqual({ 'map.reverseGeocode': false });
    expect(changeSummary(c, d)).toEqual([{ kind: 'geocodeOff' }]);
    d.reverseGeocode = true;
    expect(mapChanges(d, saved)).toEqual({});
  });

  it('removes a saved key', () => {
    const d = toMapDraft(saved);
    d.removeKeys = ['barikoi'];
    expect(mapChanges(d, saved)['map.keys']).toEqual({});
  });

  it('says what the server would refuse', () => {
    const d = toMapDraft({});
    d.providers.admin = { provider: 'custom' };
    d.newKeys.google = 'not-a-google-key';
    d.offline = { allowed: true, maxAreaKm2: 0, maxZoom: 16 };
    expect(validateMapDraft(d).map((i) => i.code).sort()).toEqual(['keyShape', 'offlineRange', 'urlNeeded']);
    d.providers.admin = { provider: 'custom', url: 'http://tiles.example.com/{z}/{x}/{y}.png' };
    expect(validateMapDraft(d).some((i) => i.code === 'urlHttps')).toBe(true);
    d.providers.admin = { provider: 'custom', url: 'https://tiles.example.com/tile.png' };
    expect(validateMapDraft(d).some((i) => i.code === 'urlShape')).toBe(true);
    d.providers.admin = { provider: 'custom', url: 'https://tiles.example.com/{z}/{x}/{y}.png?key={key}', minZoom: 15, maxZoom: 10 };
    expect(validateMapDraft(d).some((i) => i.code === 'zoomOrder')).toBe(true);
  });

  it('names the hosts the website must allow for a provider', () => {
    expect(providerHosts({ provider: 'osm' })).toEqual([]);
    expect(providerHosts({ provider: 'barikoi' })).toEqual(['https://map.barikoi.com']);
    expect(providerHosts({ provider: 'custom', url: 'https://tiles.example.com/{z}/{x}/{y}.png?key={key}' })).toEqual(['https://tiles.example.com']);
  });
});
