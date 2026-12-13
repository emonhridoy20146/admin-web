import { useSession, type LoginResponse } from './session';
import { apiBaseUrl } from '../api/config';

let inflight: Promise<boolean> | null = null;
type Listener = (reason: 'reused' | 'expired') => void;
const logoutListeners = new Set<Listener>();
export function onForcedLogout(l: Listener) {
  logoutListeners.add(l);
  return () => logoutListeners.delete(l);
}

/** One refresh request; the answer as given (the caller decides what a failure means). */
async function postRefresh(): Promise<Response> {
  return fetch(`${apiBaseUrl()}/auth/refresh`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'fos-admin', 'X-Client': 'web' },
    body: '{}',
  });
}

/** Wait before the one retry after `REFRESH_RACE` (exported for tests). */
export const RACE_RETRY_MS = 400;
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Tabs of this browser refresh one at a time (Web Locks), so they do not rotate the shared refresh cookie against
 * each other. Without the Locks API (old browsers) the refresh just runs.
 */
function oneTabAtATime<T>(fn: () => Promise<T>): Promise<T> {
  const locks = typeof navigator !== 'undefined' ? (navigator as Navigator & { locks?: LockManager }).locks : undefined;
  return locks ? (locks.request('fos-admin-refresh', fn) as Promise<T>) : fn();
}

/**
 * Single-flight silent refresh via the HttpOnly cookie (FR-W-002). Concurrent callers in a tab share one request, and
 * tabs take turns (see `oneTabAtATime`). field-api 1.86.0: a token rotated away less than 60 s ago still answers 200
 * with the same successor; `409 REFRESH_RACE` means another refresh won — wait a moment and try once more, never sign
 * out for it. Any other refusal signs out (`REFRESH_REUSED` with its own reason).
 */
export function refreshSession(): Promise<boolean> {
  if (inflight) return inflight;
  inflight = oneTabAtATime(async () => {
    try {
      let res = await postRefresh();
      let body = res.ok ? null : ((await res.json().catch(() => ({}))) as { code?: string });
      if (!res.ok && res.status === 409 && body?.code === 'REFRESH_RACE') {
        await wait(RACE_RETRY_MS);
        res = await postRefresh();
        body = res.ok ? null : ((await res.json().catch(() => ({}))) as { code?: string });
      }
      if (!res.ok) {
        // a second race in a row is not a sign-out either: this tab tries again on its next request
        if (res.status === 409 && body?.code === 'REFRESH_RACE') return false;
        useSession.getState().clear();
        logoutListeners.forEach((l) => l(body?.code === 'REFRESH_REUSED' ? 'reused' : 'expired'));
        return false;
      }
      useSession.getState().setFromLogin((await res.json()) as LoginResponse);
      return true;
    } catch {
      return false;
    } finally {
      setTimeout(() => (inflight = null), 0);
    }
  });
  return inflight;
}

/** Schedules a proactive refresh 60 s before access-token expiry. */
export function scheduleProactiveRefresh(): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const plan = () => {
    clearTimeout(timer);
    const exp = useSession.getState().expiresAt;
    if (!exp) return;
    const wait = Math.max(5_000, exp - Date.now() - 60_000);
    timer = setTimeout(() => void refreshSession(), wait);
  };
  plan();
  const unsub = useSession.subscribe((s, prev) => {
    if (s.expiresAt !== prev.expiresAt) plan();
  });
  return () => {
    clearTimeout(timer);
    unsub();
  };
}

/** test-only */
export function __resetRefreshForTests() {
  inflight = null;
}
