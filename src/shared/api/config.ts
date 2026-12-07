export function apiBaseUrl(): string {
  if (process.env.NEXT_PUBLIC_API_MOCK === '1') return '/api/v1';
  return process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:4000/api/v1';
}
export const isMockApi = () => process.env.NEXT_PUBLIC_API_MOCK === '1';

/**
 * A file URL that points at field-api's own storage (`/api/v1/storage/…`, used when the API keeps files in its
 * database, field-api ADR-039) is sent through the same-origin API proxy when the app uses one (ADR-W19), so the
 * CSP can stay `'self'` and the browser never calls the API host. S3 / R2 URLs and everything else are unchanged.
 */
export function viaApiProxy(url: string): string;
export function viaApiProxy(url: string | undefined): string | undefined;
export function viaApiProxy(url: string | undefined): string | undefined {
  if (!url) return url;
  const base = apiBaseUrl();
  if (base.startsWith('/')) {
    try {
      const u = new URL(url);
      return u.pathname.startsWith('/api/v1/storage/') ? `${u.pathname}${u.search}` : url;
    } catch {
      return url;
    }
  }
  // Static export: the server builds presigned storage URLs using the browser's Origin header,
  // which points at the admin-web host — a static site that has no /api/v1/storage/ route.
  // Rewrite them to the actual API origin so the browser fetches the file from the server.
  try {
    const u = new URL(url);
    if (u.pathname.startsWith('/api/v1/storage/')) {
      const apiOrigin = new URL(base).origin;
      if (u.origin !== apiOrigin) return `${apiOrigin}${u.pathname}${u.search}`;
    }
  } catch {}
  return url;
}

/**
 * FR-W-081: the ERP's own web address, for "edit in the ERP" links on read-only ERP screens (payroll). A link only:
 * the panel never calls the ERP (CLAUDE.md §2.1). Unset → the screens say "edited in the ERP" without a link.
 */
export function erpWebUrl(): string | null {
  const u = process.env.NEXT_PUBLIC_ERP_WEB_URL;
  return u && /^https:\/\//.test(u) ? u.replace(/\/+$/, '') : null;
}
