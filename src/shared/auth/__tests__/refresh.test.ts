import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { onForcedLogout, refreshSession, RACE_RETRY_MS } from '../refresh';
import { useSession } from '../session';

/** field-api 1.86.0: a lost refresh race is retried once and never signs out; reuse signs out with its reason. */
const ok = () => new Response(JSON.stringify({ accessToken: 't2', accessTokenExpiresAt: new Date(Date.now() + 900_000).toISOString(), user: { id: 'u1', role: 'super_admin' }, permissions: [], flags: {} }), { status: 200 });
const fail = (status: number, code: string) => new Response(JSON.stringify({ code }), { status });

describe('refreshSession', () => {
  const reasons: string[] = [];
  let off: () => void;
  beforeEach(() => {
    vi.useFakeTimers();
    reasons.length = 0;
    off = onForcedLogout((r) => reasons.push(r));
  });
  afterEach(() => {
    off();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });
  const run = async () => {
    const p = refreshSession();
    await vi.advanceTimersByTimeAsync(RACE_RETRY_MS + 50);
    return p;
  };

  it('a race lost once: waits, retries, stays signed in', async () => {
    const f = vi.fn().mockResolvedValueOnce(fail(409, 'REFRESH_RACE')).mockResolvedValueOnce(ok());
    vi.stubGlobal('fetch', f);
    expect(await run()).toBe(true);
    expect(f).toHaveBeenCalledTimes(2);
    expect(reasons).toEqual([]);
    expect(useSession.getState().status).toBe('authenticated');
  });

  it('a race lost twice: no sign-out, the next request tries again', async () => {
    useSession.getState().setFromLogin(await ok().json());
    vi.stubGlobal('fetch', vi.fn().mockImplementation(async () => fail(409, 'REFRESH_RACE')));
    expect(await run()).toBe(false);
    expect(reasons).toEqual([]);
    expect(useSession.getState().status).toBe('authenticated');
  });

  it('reuse signs out with its reason, without a retry', async () => {
    const f = vi.fn().mockImplementation(async () => fail(401, 'REFRESH_REUSED'));
    vi.stubGlobal('fetch', f);
    expect(await run()).toBe(false);
    expect(f).toHaveBeenCalledTimes(1);
    expect(reasons).toEqual(['reused']);
  });

  it('an expired refresh signs out as expired', async () => {
    vi.stubGlobal('fetch', vi.fn().mockImplementation(async () => fail(401, 'REFRESH_INVALID')));
    expect(await run()).toBe(false);
    expect(reasons).toEqual(['expired']);
  });

  it('tabs take turns through the Locks API when the browser has it', async () => {
    const request = vi.fn((_name: string, fn: () => Promise<unknown>) => fn());
    vi.stubGlobal('navigator', { ...navigator, locks: { request } });
    vi.stubGlobal('fetch', vi.fn().mockImplementation(async () => ok()));
    expect(await run()).toBe(true);
    expect(request).toHaveBeenCalledWith('fos-admin-refresh', expect.any(Function));
  });
});
