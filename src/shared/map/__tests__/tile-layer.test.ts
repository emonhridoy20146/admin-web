import { describe, expect, it } from 'vitest';
import { chooseTiles, fromAppConfig, fromMapConfig, OSM, type MapConfigLike } from '../tile-layer';

const barikoi = { urlTemplate: 'https://map.barikoi.com/styles/tiles/{z}/{x}/{y}.png?key=k', attribution: '© Barikoi' };
const osmCfg = { urlTemplate: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png', attribution: '© OpenStreetMap contributors' };
const fb = { tileUrl: OSM.urlTemplate, attribution: '© OpenStreetMap contributors', maxZoom: 19 };
const mc = (o: Partial<MapConfigLike>): MapConfigLike => ({ provider: 'barikoi', tileUrl: barikoi.urlTemplate, styleUrl: null, attribution: '© Barikoi', maxZoom: 19, problem: null, fallback: fb, ...o });

describe('chooseTiles (today: /meta/app-config)', () => {
  it('uses the configured provider while it works, with no notice', () => {
    expect(chooseTiles(fromAppConfig(barikoi), false, false)).toEqual({ config: barikoi, notice: null });
  });
  it('falls back to OpenStreetMap with a notice when the configured tiles fail', () => {
    expect(chooseTiles(fromAppConfig(barikoi), false, true)).toEqual({ config: OSM, notice: 'fallback' });
  });
  it('says map images are down when OpenStreetMap itself fails', () => {
    expect(chooseTiles(fromAppConfig(osmCfg), false, true)).toEqual({ config: OSM, notice: 'down' });
  });
  it('no provider configured: OpenStreetMap is the normal default, no notice', () => {
    expect(chooseTiles(fromAppConfig(null), false, false)).toEqual({ config: OSM, notice: null });
  });
  it('the config could not be read: OpenStreetMap with a notice', () => {
    expect(chooseTiles(null, true, false)).toEqual({ config: OSM, notice: 'fallback' });
  });
});

describe('chooseTiles (contract 1.95.0: /maps/config)', () => {
  it('a working provider is drawn as sent', () => {
    expect(chooseTiles(fromMapConfig(mc({})), false, false).notice).toBeNull();
    expect(chooseTiles(fromMapConfig(mc({})), false, false).config.urlTemplate).toBe(barikoi.urlTemplate);
  });
  it('the server fell back (no key): its OSM tiles with a notice', () => {
    const r = chooseTiles(fromMapConfig(mc({ provider: 'osm', tileUrl: fb.tileUrl, problem: 'KEY_MISSING' })), false, false);
    expect(r).toMatchObject({ notice: 'fallback' });
    expect(r.config.urlTemplate).toBe(fb.tileUrl);
  });
  it('a vector-style-only provider cannot be drawn here: the backup, with a notice', () => {
    const r = chooseTiles(fromMapConfig(mc({ provider: 'maptiler', tileUrl: null, styleUrl: 'https://api.maptiler.com/maps/streets/style.json?key=k' })), false, false);
    expect(r).toMatchObject({ notice: 'fallback' });
    expect(r.config.urlTemplate).toBe(fb.tileUrl);
  });
  it('the provider tiles fail in the browser: the backup, with a notice', () => {
    expect(chooseTiles(fromMapConfig(mc({})), false, true).notice).toBe('fallback');
  });
});
