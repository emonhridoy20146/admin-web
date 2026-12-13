'use client';
import { useEffect, useRef, useState } from 'react';
import type * as Leaflet from 'leaflet';
import { useMapConfig } from './use-tiles';

/**
 * One tile setup for every map in the panel (MapView, MapPicker). The provider comes from field-api's
 * `/meta/app-config` (`tileProvider`). OpenStreetMap is the default and the fallback:
 * - no provider configured → OSM, no notice (that is the normal default);
 * - the config could not be read, or the configured provider's tiles keep failing (bad key, host down, blocked by
 *   the CSP) → OSM, with a small notice on the map ("backup map in use");
 * - OSM itself fails too → the notice says map images could not load; pins, lines and the page's lists still work.
 */
export const OSM: TileConfig = { urlTemplate: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png', attribution: '© OpenStreetMap contributors', maxZoom: 19, subdomains: [] };

export interface TileConfig {
  urlTemplate: string;
  apiKeyRef?: string | null;
  attribution?: string | null;
  maxZoom?: number | null;
  subdomains?: string[] | null;
}

export type TileNotice = 'fallback' | 'down' | null;

/**
 * Field-api 1.95.0 `GET /maps/config?client=web` (FR-SET-005), the fields the panel uses. Typed here until the contract
 * is pinned (`pnpm gen:api`); `fromMapConfig` turns it into what the tile layer needs.
 */
export interface MapConfigLike {
  provider: string;
  tileUrl: string | null;
  styleUrl: string | null;
  attribution: string;
  minZoom?: number;
  maxZoom: number;
  problem: string | null;
  fallback: { tileUrl: string; attribution: string; maxZoom: number };
}

/** What the tile layer gets from either config: the tiles to try, the backup, and whether the server already gave up. */
export interface TileSource {
  configured: TileConfig | null;
  fallback: TileConfig;
  /** the server could not prepare the chosen map (no key, provider down) or the panel cannot draw it (vector only) */
  problem: boolean;
}

export function fromMapConfig(c: MapConfigLike): TileSource {
  const fallback: TileConfig = { urlTemplate: c.fallback.tileUrl, attribution: c.fallback.attribution, maxZoom: c.fallback.maxZoom, subdomains: [] };
  // a vector-style-only provider: the panel's maps draw raster tiles, so it must use the backup (contract rule)
  if (!c.tileUrl) return { configured: null, fallback, problem: true };
  return { configured: { urlTemplate: c.tileUrl, attribution: c.attribution, maxZoom: c.maxZoom, subdomains: [] }, fallback, problem: !!c.problem };
}

/** Today's `/meta/app-config.tileProvider` (null = none configured → OpenStreetMap, no notice). */
export function fromAppConfig(p: TileConfig | null | undefined): TileSource {
  return { configured: p?.urlTemplate ? p : null, fallback: OSM, problem: false };
}

/** Errors before any tile has loaded that count as "this provider does not work here". */
export const FAIL_AFTER = 4;

const isOsm = (c: TileConfig) => /(^|\.)tile\.openstreetmap\.org\//.test(c.urlTemplate.replace(/^https?:\/\//, ''));
const keyOf = (c: TileConfig | null) => (c ? [c.urlTemplate, c.apiKeyRef ?? '', c.attribution ?? '', c.maxZoom ?? 19, (c.subdomains ?? []).join('')].join('|') : '');

/**
 * Which tiles to use and what to tell the user, from the configured provider and how it went so far.
 * `failed` = the configured provider's tiles failed before any loaded.
 */
export function chooseTiles(src: TileSource | null, configError: boolean, failed: boolean): { config: TileConfig; notice: TileNotice } {
  const backup = src?.fallback ?? OSM;
  const configured = src?.configured ?? null;
  // the server already fell back (it sends the OSM template as `tileUrl` with a `problem`): say so, keep its tiles
  if (src?.problem) return { config: configured && !failed ? configured : backup, notice: configured && failed && isOsm(configured) ? 'down' : 'fallback' };
  if (configured && !failed) return { config: configured, notice: null };
  if (configured && failed) return { config: backup, notice: isOsm(configured) ? 'down' : 'fallback' };
  return { config: backup, notice: configError ? 'fallback' : null };
}

/**
 * Keeps one tile layer on `map` (once `created`), switches to OSM when the configured tiles fail, and returns the
 * notice to show. Tiles are only rebuilt when the provider changes, never on pan or zoom.
 */
export function useTiles(lf: typeof Leaflet | null, map: Leaflet.Map | null, created: boolean): TileNotice {
  // one place decides where the map comes from: `/maps/config` (contract 1.95.0); an older field-api (404) →
  // `/meta/app-config` as before; anything else failing → OpenStreetMap with the notice
  const { config: mc, older, legacy } = useMapConfig();
  const src = mc.data ? fromMapConfig(mc.data) : older && legacy.data !== undefined ? fromAppConfig(legacy.data as TileConfig | null) : null;
  const configured = src?.configured ?? null;
  const [failedKey, setFailedKey] = useState('');
  const [osmDown, setOsmDown] = useState(false);
  const layer = useRef<Leaflet.TileLayer | null>(null);
  const waiting = mc.isPending || (older && legacy.isPending);
  const configError = (mc.isError && !older) || (older && legacy.isError);
  const failed = !!configured && failedKey === keyOf(configured);
  const { config, notice } = chooseTiles(src, configError, failed);
  const key = keyOf(config);

  useEffect(() => {
    if (!created || !lf || !map || waiting) return;
    layer.current?.remove();
    let loaded = 0;
    let errors = 0;
    const tl = lf.tileLayer(config.urlTemplate.replace('{key}', config.apiKeyRef ?? ''), {
      attribution: config.attribution ?? '',
      maxZoom: config.maxZoom ?? 19,
      subdomains: config.subdomains?.length ? config.subdomains : 'abc',
    });
    tl.on('tileload', () => {
      loaded++;
      if (isOsm(config)) setOsmDown(false);
    });
    tl.on('tileerror', () => {
      errors++;
      if (loaded || errors < FAIL_AFTER) return;
      if (isOsm(config)) setOsmDown(true);
      else setFailedKey(key);
    });
    tl.addTo(map);
    layer.current = tl;
    return () => {
      tl.off();
      tl.remove();
      if (layer.current === tl) layer.current = null;
    };
    // the layer depends only on which tiles are used
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [created, lf, map, waiting, key]);

  if (osmDown && isOsm(config)) return 'down';
  return notice;
}
