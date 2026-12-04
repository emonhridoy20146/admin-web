/**
 * Typed client for `/api/v1/mf/*` (ADR-MF-002): same generated types, its own bearer (the MF token) and its own
 * refresh. A Howlader token is never sent here and the MF token is never sent to a Howlader route.
 */
import createClient from 'openapi-fetch';
import type { paths } from './schema';
import { apiBaseUrl } from './config';
import { useMfSession, refreshMf } from '../auth/mf-session';
import { getFormatPrefs } from '../lib/format';
import { toApiError, ApiError } from './problem';

function withMfAuth(req: Request): Request {
  const headers = new Headers(req.headers);
  const token = useMfSession.getState().accessToken;
  if (token) headers.set('Authorization', `Bearer ${token}`);
  headers.set('Accept-Language', getFormatPrefs().locale);
  headers.set('X-Client', 'web');
  return new Request(req, { headers, credentials: 'include' });
}

async function mfFetch(input: Request): Promise<Response> {
  const retry = input.clone();
  const res = await globalThis.fetch(withMfAuth(input));
  if (res.status !== 401) return res;
  const body = (await res.clone().json().catch(() => ({}))) as { code?: string };
  if (body.code !== 'TOKEN_EXPIRED' && body.code !== 'UNAUTHENTICATED') return res;
  if (!(await refreshMf())) return res;
  return globalThis.fetch(withMfAuth(retry));
}

export const mfApi = createClient<paths>({ baseUrl: apiBaseUrl(), fetch: mfFetch, querySerializer: { array: { style: 'form', explode: false } } });

/** Unwraps an openapi-fetch result: data or throws ApiError (TanStack Query). */
export async function unwrapMf<T>(p: Promise<{ data?: T; error?: unknown; response: Response }>): Promise<T> {
  let r: { data?: T; error?: unknown; response: Response };
  try {
    r = await p;
  } catch {
    throw new ApiError({ status: 0, code: 'NETWORK' });
  }
  if (r.error !== undefined || !r.response.ok) throw await toApiError(r.response, r.error);
  return r.data as T;
}
