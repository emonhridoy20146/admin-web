import { afterEach, describe, expect, it, vi } from 'vitest';
import { hardNavigate, hereForNext, isDeployChangeError, loginUrl, reloadForNewDeploy, safeNext, watchDeployChange } from '../hard-nav';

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

/** Study 2026-12-12: `/login/?next=https://…` was followed after sign-in (open redirect), and expiry lost the filters. */
describe('where to go after signing in', () => {
  it('keeps a path of the panel with its filters', () => {
    expect(safeNext('/customers/?filter=overdue&drawer=customer%3A1')).toBe('/customers/?filter=overdue&drawer=customer%3A1');
    expect(safeNext('/')).toBe('/');
  });
  it('refuses anything that is not a path of this panel', () => {
    for (const bad of ['https://evil.example/', '//evil.example/', '/\\evil.example', '\\\\evil.example', 'javascript:alert(1)', 'customers/', '/a\nb', '', null, undefined]) expect(safeNext(bad)).toBe('/');
  });
  it('never comes back to the login page itself', () => {
    expect(safeNext('/login/?next=/x')).toBe('/');
    expect(safeNext('/login')).toBe('/');
  });
  it('takes the current page with its query, and leaves next out for the overview', () => {
    vi.stubGlobal('location', { ...window.location, pathname: '/visits/', search: '?range=30d&drawer=v1' });
    expect(hereForNext()).toBe('/visits/?range=30d&drawer=v1');
    expect(loginUrl({ next: hereForNext(), reason: 'expired' })).toBe('/login/?next=%2Fvisits%2F%3Frange%3D30d%26drawer%3Dv1&reason=expired');
    expect(loginUrl({ next: '/' })).toBe('/login/');
  });
});
