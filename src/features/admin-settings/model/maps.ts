import type { components } from '@/shared/api/schema';

/**
 * Settings → Maps (FR-SET-005, contract 1.95.0). The owner picks the map service per client (`admin` = this panel,
 * `app` = the staff app), enters the keys (sensitive), and may allow offline areas. Shapes follow field-api's
 * `map.providers` / `map.keys` / `map.offline` settings; the server checks them again.
 */
export type MapProviderId = components['schemas']['MapProviderId'];
export const PROVIDERS: MapProviderId[] = ['osm', 'barikoi', 'google', 'maptiler', 'custom'];
export const KEYED: Exclude<MapProviderId, 'osm'>[] = ['barikoi', 'google', 'maptiler', 'custom'];
export type MapClient = 'admin' | 'app';
export const CLIENTS: MapClient[] = ['admin', 'app'];

export interface ClientChoice {
  provider: MapProviderId;
  url?: string;
  attribution?: string;
  minZoom?: number;
  maxZoom?: number;
}
export interface MapOffline {
  allowed: boolean;
  maxAreaKm2: number;
  maxZoom: number;
}
export interface MapDraft {
  providers: Record<MapClient, ClientChoice>;
  /** new keys typed on this page (empty = keep the saved one); never filled from the server */
  newKeys: Partial<Record<Exclude<MapProviderId, 'osm'>, string>>;
  /** saved keys to remove */
  removeKeys: Exclude<MapProviderId, 'osm'>[];
  offline: MapOffline;
  /** 1.97.0 `map.reverseGeocode`: address suggestions at a pin (Barikoi, needs its key); default on */
  reverseGeocode: boolean;
}

export const DEFAULT_PROVIDERS: Record<MapClient, ClientChoice> = { admin: { provider: 'osm' }, app: { provider: 'osm' } };
export const DEFAULT_OFFLINE: MapOffline = { allowed: false, maxAreaKm2: 100, maxZoom: 16 };

/** Key formats as the providers issue them (field-api `MAP_KEY_PATTERNS`): a wrong paste is caught before saving. */
export const KEY_PATTERNS: Record<Exclude<MapProviderId, 'osm'>, RegExp> = {
  google: /^AIza[0-9A-Za-z_-]{35}$/,
  maptiler: /^[A-Za-z0-9]{16,64}$/,
  barikoi: /^[A-Za-z0-9._:-]{8,128}$/,
  custom: /^[\x21-\x7e]{1,200}$/,
};

/** Hosts a provider's tiles come from: the hosting's CSP (`TILE_ORIGIN`) must allow them or the browser blocks the map. */
export function providerHosts(c: ClientChoice): string[] {
  if (c.url) {
    try {
      return [new URL(c.url.replace(/\{[a-z]+\}/g, '0')).origin];
    } catch {
      return [];
    }
  }
  return { osm: [], barikoi: ['https://map.barikoi.com'], google: ['https://tile.googleapis.com'], maptiler: ['https://api.maptiler.com'], custom: [] }[c.provider];
}

const objectOr = <T,>(v: unknown, d: T): T => (v && typeof v === 'object' && !Array.isArray(v) ? (v as T) : d);

/** The page's starting point from GET /settings. Saved key values are never copied into the draft. */
export function toMapDraft(settings: Record<string, unknown> | undefined): MapDraft {
  const p = objectOr<Partial<Record<MapClient, ClientChoice>>>(settings?.['map.providers'], {});
  return {
    providers: { admin: p.admin ?? DEFAULT_PROVIDERS.admin, app: p.app ?? DEFAULT_PROVIDERS.app },
    newKeys: {},
    removeKeys: [],
    offline: { ...DEFAULT_OFFLINE, ...objectOr<Partial<MapOffline>>(settings?.['map.offline'], {}) },
    reverseGeocode: settings?.['map.reverseGeocode'] !== false,
  };
}

/** Which providers have a saved key (for "Key saved" / "No key"; the value itself is never shown). */
export function savedKeys(settings: Record<string, unknown> | undefined): Set<string> {
  const k = objectOr<Record<string, unknown>>(settings?.['map.keys'], {});
  return new Set(Object.entries(k).filter(([, v]) => typeof v === 'string' && v.length > 0).map(([p]) => p));
}

export type MapIssue = { at: string; code: 'urlNeeded' | 'urlShape' | 'urlHttps' | 'zoomOrder' | 'keyShape' | 'offlineRange' };

/** What the server would refuse, said before saving (same rules as field-api's schemas). */
export function validateMapDraft(d: MapDraft): MapIssue[] {
  const out: MapIssue[] = [];
  for (const c of CLIENTS) {
    const x = d.providers[c];
    if (x.provider === 'custom' && !x.url) out.push({ at: `${c}.url`, code: 'urlNeeded' });
    if (x.url) {
      if (!/^https:\/\/\S+$/.test(x.url)) out.push({ at: `${c}.url`, code: 'urlHttps' });
      else if (!x.url.includes('style.json') && !(x.url.includes('{z}') && x.url.includes('{x}') && x.url.includes('{y}'))) out.push({ at: `${c}.url`, code: 'urlShape' });
    }
    if (x.minZoom != null && x.maxZoom != null && x.minZoom > x.maxZoom) out.push({ at: `${c}.zoom`, code: 'zoomOrder' });
  }
  for (const [p, v] of Object.entries(d.newKeys)) if (v && !KEY_PATTERNS[p as keyof typeof KEY_PATTERNS].test(v.trim())) out.push({ at: `key.${p}`, code: 'keyShape' });
  const o = d.offline;
  if (!(o.maxAreaKm2 >= 1 && o.maxAreaKm2 <= 5000 && o.maxZoom >= 10 && o.maxZoom <= 18)) out.push({ at: 'offline', code: 'offlineRange' });
  return out;
}

const clean = (c: ClientChoice): ClientChoice => {
  const out: ClientChoice = { provider: c.provider };
  if (c.url?.trim()) out.url = c.url.trim();
  if (c.attribution?.trim()) out.attribution = c.attribution.trim();
  if (c.minZoom != null) out.minZoom = c.minZoom;
  if (c.maxZoom != null) out.maxZoom = c.maxZoom;
  return out;
};

/**
 * The PATCH /settings `changes` for the draft, only what differs. `map.keys` is one sensitive object the server
 * replaces whole: the saved keys are merged in here, in memory, for the request only (never shown, never stored).
 */
export function mapChanges(d: MapDraft, settings: Record<string, unknown> | undefined): Record<string, unknown> {
  const changes: Record<string, unknown> = {};
  const was = toMapDraft(settings);
  const providers = { admin: clean(d.providers.admin), app: clean(d.providers.app) };
  if (JSON.stringify(providers) !== JSON.stringify({ admin: clean(was.providers.admin), app: clean(was.providers.app) })) changes['map.providers'] = providers;
  if (JSON.stringify(d.offline) !== JSON.stringify(was.offline)) changes['map.offline'] = d.offline;
  if (d.reverseGeocode !== was.reverseGeocode) changes['map.reverseGeocode'] = d.reverseGeocode;
  const typed = Object.entries(d.newKeys).filter(([, v]) => v && v.trim());
  if (typed.length || d.removeKeys.length) {
    const keys = { ...objectOr<Record<string, string>>(settings?.['map.keys'], {}) };
    for (const p of d.removeKeys) delete keys[p];
    for (const [p, v] of typed) keys[p] = v!.trim();
    changes['map.keys'] = keys;
  }
  return changes;
}

/** What the change dialog lists, in words: never a key value. */
export function changeSummary(changes: Record<string, unknown>, d: MapDraft): { kind: 'provider' | 'offline' | 'keyNew' | 'keyRemoved' | 'geocodeOn' | 'geocodeOff'; client?: MapClient; provider?: string }[] {
  const out: ReturnType<typeof changeSummary> = [];
  if (changes['map.providers']) for (const c of CLIENTS) out.push({ kind: 'provider', client: c, provider: d.providers[c].provider });
  for (const [p, v] of Object.entries(d.newKeys)) if (v?.trim()) out.push({ kind: 'keyNew', provider: p });
  for (const p of d.removeKeys) out.push({ kind: 'keyRemoved', provider: p });
  if (changes['map.offline']) out.push({ kind: 'offline' });
  if ('map.reverseGeocode' in changes) out.push({ kind: changes['map.reverseGeocode'] ? 'geocodeOn' : 'geocodeOff' });
  return out;
}
