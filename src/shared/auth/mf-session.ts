/**
 * Ashar Alo (microfinance) session (ADR-MF-002, FR-MF-021). A SECOND, separate session next to Howlader's: the MF access
 * token lives in memory only; the refresh token is the HttpOnly cookie `mf_rt` (Path /api/v1/mf/auth). A Howlader admin
 * with a linked MF account gets it silently through `POST /mf/auth/exchange`. The business choice (`fos` | `mf`) is the
 * only thing kept in localStorage: a preference, never a token.
 */
import { create } from 'zustand';
import type { components } from '../api/schema';
import { apiBaseUrl } from '../api/config';
import { useSession, type User } from './session';

export type MfMe = components['schemas']['MfMe'];
export type MfAuthResponse = components['schemas']['MfAuthResponse'];
export type MfStatus = 'idle' | 'loading' | 'authenticated' | 'none' | 'notLinked';

interface MfState {
  status: MfStatus;
  accessToken: string | null;
  me: MfMe | null;
  permissions: Set<string>;
  flags: Record<string, boolean>;
  set: (r: MfAuthResponse) => void;
  setStatus: (s: MfStatus) => void;
  clear: (status?: MfStatus) => void;
}

export const useMfSession = create<MfState>((set) => ({
  status: 'idle',
  accessToken: null,
  me: null,
  permissions: new Set(),
  flags: {},
  set: (r) => set({ status: 'authenticated', accessToken: r.accessToken, me: r.user, permissions: new Set(r.user.permissions), flags: r.user.flags }),
  setStatus: (status) => set({ status }),
  clear: (status = 'none') => set({ status, accessToken: null, me: null, permissions: new Set(), flags: {} }),
}));

const PREF = 'biz';
export type Biz = 'fos' | 'mf';
export function getBizPreference(): Biz {
  try {
    return globalThis.localStorage?.getItem(PREF) === 'mf' ? 'mf' : 'fos';
  } catch {
    return 'fos';
  }
}
export function setBizPreference(b: Biz): void {
  try {
    globalThis.localStorage?.setItem(PREF, b);
  } catch {
    /* a preference only */
  }
}

const base = () => `${apiBaseUrl()}/mf`;
const json = { 'Content-Type': 'application/json', 'X-Requested-With': 'fos-admin', 'X-Client': 'web' };

async function post(path: string, body: unknown, headers: Record<string, string> = {}): Promise<Response> {
  return fetch(`${base()}${path}`, { method: 'POST', credentials: 'include', headers: { ...json, ...headers }, body: JSON.stringify(body) });
}

let inflight: Promise<MfStatus> | null = null;

/** Single-flight: use the MF cookie, else exchange the Howlader token. Never throws; the result is the new status. */
export function ensureMfSession(): Promise<MfStatus> {
  const s = useMfSession.getState();
  if (s.status === 'authenticated') return Promise.resolve('authenticated');
  if (inflight) return inflight;
  useMfSession.getState().setStatus('loading');
  inflight = (async (): Promise<MfStatus> => {
    try {
      const r = await post('/auth/refresh', {});
      if (r.ok) {
        useMfSession.getState().set((await r.json()) as MfAuthResponse);
        return 'authenticated';
      }
      const fos = useSession.getState().accessToken;
      if (fos) {
        const e = await post('/auth/exchange', {}, { Authorization: `Bearer ${fos}` });
        if (e.ok) {
          useMfSession.getState().set((await e.json()) as MfAuthResponse);
          return 'authenticated';
        }
        const body = (await e.json().catch(() => ({}))) as { code?: string };
        const st: MfStatus = body.code === 'NOT_LINKED' ? 'notLinked' : 'none';
        useMfSession.getState().clear(st);
        return st;
      }
      useMfSession.getState().clear('none');
      return 'none';
    } catch {
      useMfSession.getState().clear('none');
      return 'none';
    } finally {
      setTimeout(() => (inflight = null), 0);
    }
  })();
  return inflight;
}

/** Re-reads the MF session after the access token expired (used by the MF client). */
export async function refreshMf(): Promise<boolean> {
  useMfSession.getState().clear('idle');
  return (await ensureMfSession()) === 'authenticated';
}

/** MF-only login (business choice "আশার আলো"). Throws the Problem body on failure. */
export async function mfLogin(login: string, password: string): Promise<MfAuthResponse> {
  const r = await post('/auth/login', { login, password });
  const body = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error((body as { title?: string }).title ?? 'login failed'), { problem: body, status: r.status });
  const out = body as MfAuthResponse;
  useMfSession.getState().set(out);
  setBizPreference('mf');
  markMfOnly(out);
  return out;
}

/**
 * An MF-only admin has no Howlader account: the shell still needs a "session", so it gets a display-only one that
 * holds no Howlader permission and only the master flag. Every Howlader page stays hidden and every Howlader call 401s.
 */
export function markMfOnly(r: MfAuthResponse): void {
  const pseudo = { id: r.user.id, name: r.user.name, role: 'viewer', mustChangePassword: false, locale: r.user.locale } as unknown as User;
  useSession.setState({ status: 'authenticated', accessToken: null, expiresAt: null, user: pseudo, permissions: new Set(), flags: { 'module.microfinance': true }, branchFlags: null });
}

/** Boot for the "আশার আলো" preference: the cookie alone restores an MF-only session. */
export async function bootMfOnly(): Promise<boolean> {
  if (getBizPreference() !== 'mf') return false;
  const r = await post('/auth/refresh', {});
  if (!r.ok) return false;
  const out = (await r.json()) as MfAuthResponse;
  useMfSession.getState().set(out);
  markMfOnly(out);
  return true;
}

export async function mfLogout(): Promise<void> {
  const token = useMfSession.getState().accessToken;
  useMfSession.getState().clear('none');
  if (token) await post('/auth/logout', {}, { Authorization: `Bearer ${token}` }).catch(() => undefined);
}

export function useMfCan(key: string | undefined): boolean {
  return useMfSession((s) => (key ? s.permissions.has(key) : true));
}
