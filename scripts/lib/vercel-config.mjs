// Builds the Vercel Build Output API v3 routes for the static export (used by scripts/vercel-output.mjs).
// Kept free of side effects so scripts/lib/vercel-config.test.mjs can check it against a fake ./out.
import fs from 'node:fs';
import path from 'node:path';
import { BASE_HEADERS, htmlHeaders } from './csp.mjs';
import { apiProxy } from './api-proxy.mjs';

/** field-api's default tile provider (settings `map.tileProvider`, osm) serves from these hosts. */
export const DEFAULT_TILE_ORIGIN = 'https://tile.openstreetmap.org https://*.tile.openstreetmap.org';

/**
 * CSP origins for a Vercel build. API_ORIGIN defaults to the origin of NEXT_PUBLIC_API_BASE_URL (the URL the app
 * calls), so login can never be blocked by a forgotten env; TILE_ORIGIN defaults to OpenStreetMap so the maps load.
 * Set either env in the Vercel project to override API_ORIGIN. TILE_ORIGIN adds the chosen map service's hosts
 * (Settings → Maps, field-api 1.95.0) to OpenStreetMap, which always stays allowed: it is the panel's fallback map.
 */
export function cspEnv(env) {
  const out = { ...env };
  // ADR-W19: with the same-origin proxy the browser never calls the API origin, so 'self' is enough
  if (!out.API_ORIGIN && out.NEXT_PUBLIC_API_BASE_URL && !apiProxy(env)) {
    try {
      out.API_ORIGIN = new URL(out.NEXT_PUBLIC_API_BASE_URL).origin;
    } catch {
      // relative base URL (same origin): 'self' already covers it
    }
  }
  // OpenStreetMap always (the fallback map, field-api 1.95.0 MapConfig.fallback) plus the provider's hosts, if any
  out.TILE_ORIGIN = [DEFAULT_TILE_ORIGIN, ...String(env.TILE_ORIGIN ?? '').split(/\s+/).filter((h) => h && !DEFAULT_TILE_ORIGIN.split(' ').includes(h))].join(' ');
  return out;
}

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function htmlFiles(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return e.name === '_next' ? [] : htmlFiles(p);
    return e.name.endsWith('.html') ? [p] : [];
  });
}

/** Routes for .vercel/output/config.json. `env` must already be passed through cspEnv. */
export function vercelRoutes(outDir, env) {
  const proxy = apiProxy(env);
  const headerRoutes = [];
  let notFoundHeaders;
  for (const file of htmlFiles(outDir)) {
    const rel = path.relative(outDir, file).split(path.sep).join('/');
    const headers = { ...BASE_HEADERS, ...htmlHeaders(fs.readFileSync(file, 'utf8'), env) };
    if (rel === '404.html') notFoundHeaders = headers;
    if (rel.endsWith('index.html')) {
      const dir = rel.slice(0, -'index.html'.length); // '' or 'login/'
      headerRoutes.push({ src: `^/${esc(dir)}(?:index\\.html)?$`, headers, continue: true });
      if (dir === 'customers/view/') headerRoutes.push({ src: '^/customers/(?!view/)[^/]+/$', headers, continue: true });
    } else {
      headerRoutes.push({ src: `^/${esc(rel)}$`, headers, continue: true });
    }
  }

  const routes = [
    // ADR-W19: forward /api/v1/* to field-api (first, before the trailing-slash redirect below: a POST to
    // /api/v1/auth/refresh must not be redirected). The browser only talks to this origin, so the SameSite=Strict
    // refresh cookie is first-party. No `continue`: a forwarded request is answered by the API alone.
    ...(proxy ? [{ src: '^/api/v1/(.*)$', dest: `${proxy.target}/$1` }] : []),
    // 2026-12-02: an RSC payload opened as a page (`/login/index.txt?next=…` after a deploy changed the build) showed
    // raw flight text. The client router always sends `RSC: 1`; a request without it is a browser navigation, so it
    // goes to the page itself (query kept by Vercel).
    { src: '^/((?:[^/]+/)*)index\\.txt$', missing: [{ type: 'header', key: 'rsc' }], status: 308, headers: { Location: '/$1' } },
    // trailingSlash: true — paths without an extension get the slash (as `next dev` and serve-static do)
    { src: '^/((?:[^/]+/)*[^/.]+)$', status: 308, headers: { Location: '/$1/' } },
    { src: '^/.*$', headers: BASE_HEADERS, continue: true },
    { src: '^/_next/static/.*$', headers: { 'Cache-Control': 'public, max-age=31536000, immutable' }, continue: true },
    ...headerRoutes,
    { handle: 'filesystem' },
    // ADR-W02: one static page serves every customer id. `check: true` makes Vercel look the destination up in the
    // static files (what vercel.json `rewrites` compile to); without it the rewrite fell through to the 404 page.
    { src: '^/customers/(?!view/)[^/]+/$', dest: '/customers/view/index.html', check: true },
    { src: '^/customers/(?!view/)[^/]+/index\\.txt$', dest: '/customers/view/index.txt', check: true },
    { src: '^/(.*/)?$', dest: '/$1index.html', check: true },
    { handle: 'error' },
    { src: '^/.*$', dest: '/404.html', status: 404, ...(notFoundHeaders ? { headers: notFoundHeaders } : {}) },
  ];
  return { routes, pageCount: headerRoutes.length };
}
