import { afterEach, describe, expect, it, vi } from 'vitest';
import { hardNavigate, isDeployChangeError, loginUrl, reloadForNewDeploy, watchDeployChange } from '../hard-nav';

/** 2026-12-02: the owner saw raw RSC text at /login/index.txt after a new deploy; auth redirects load the HTML page. */
const loc = () => {
  const assign = vi.fn();
  const reload = vi.fn();
  vi.stubGlobal('location', { ...window.location, assign, reload });
  return { assign, reload };
};
afterEach(() => vi.unstubAllGlobals());

describe('auth redirects are full page loads', () => {
  it('builds the login URL with next and reason', () => {
    expect(loginUrl()).toBe('/login/');
    expect(loginUrl({ next: '/admin/devices/' })).toBe('/login/?next=%2Fadmin%2Fdevices%2F');
    expect(loginUrl({ reason: 'expired' })).toBe('/login/?reason=expired');
  });
  it('navigates with location.assign, never to an .txt payload', () => {
    const { assign } = loc();
    hardNavigate(loginUrl({ next: '/admin/devices/' }));
    expect(assign).toHaveBeenCalledWith('/login/?next=%2Fadmin%2Fdevices%2F');
  });
});

describe('a new deploy reloads the page once', () => {
  it('knows chunk load failures', () => {
    expect(isDeployChangeError(Object.assign(new Error('Loading chunk 123 failed.'), { name: 'ChunkLoadError' }))).toBe(true);
    expect(isDeployChangeError(new TypeError('Failed to fetch dynamically imported module: /_next/static/chunks/x.js'))).toBe(true);
    expect(isDeployChangeError(new Error('Cannot read properties of undefined'))).toBe(false);
    expect(isDeployChangeError(undefined)).toBe(false);
  });
  it('reloads, but not twice within a minute', () => {
    const { reload } = loc();
    const store = new Map<string, string>();
    const s = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) };
    expect(reloadForNewDeploy(1_000_000, s)).toBe(true);
    expect(reloadForNewDeploy(1_030_000, s)).toBe(false);
    expect(reloadForNewDeploy(1_070_000, s)).toBe(true);
    expect(reload).toHaveBeenCalledTimes(2);
  });
  it('listens for rejected dynamic imports', () => {
    const { reload } = loc();
    window.sessionStorage.clear();
    const stop = watchDeployChange();
    const ev = new Event('unhandledrejection') as PromiseRejectionEvent;
    Object.defineProperty(ev, 'reason', { value: Object.assign(new Error('x'), { name: 'ChunkLoadError' }) });
    window.dispatchEvent(ev);
    stop();
    expect(reload).toHaveBeenCalledTimes(1);
  });
});
