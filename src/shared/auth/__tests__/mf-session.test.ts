import { beforeEach, describe, expect, it, vi } from 'vitest';
import { isMf } from '../../feature/useGate';
import { getBizPreference, setBizPreference, useMfSession, markMfOnly, type MfAuthResponse } from '../mf-session';
import { useSession } from '../session';

const resp = { accessToken: 't', expiresIn: 900, user: { id: 'u1', name: { bn: 'ডেমো' }, role: 'mf_super_admin', branches: [], homeBranchId: 'b1', permissions: ['mf.user.view'], flags: { 'mf.module.customers': false }, attendanceRequired: false, mustChangePassword: false, locale: 'bn', linkedFos: false } } as unknown as MfAuthResponse;

describe('MF session (ADR-MF-002)', () => {
  beforeEach(() => {
    useMfSession.getState().clear('idle');
    useSession.getState().clear();
  });
  it('mf.* keys are routed to the MF session, others to Howlader', () => {
    expect(isMf('mf.user.view')).toBe(true);
    expect(isMf('user.manage')).toBe(false);
    expect(isMf(['mf.a', 'mf.b'])).toBe(true);
    expect(isMf(['mf.a', 'user.manage'])).toBe(false);
    expect(isMf(undefined)).toBe(false);
  });
  it('holds the token in memory only and exposes permissions and flags from /mf/auth/me', () => {
    useMfSession.getState().set(resp);
    const s = useMfSession.getState();
    expect(s.status).toBe('authenticated');
    expect(s.permissions.has('mf.user.view')).toBe(true);
    expect(s.flags['mf.module.customers']).toBe(false);
    expect(JSON.stringify(globalThis.localStorage ?? {})).not.toContain('"t"');
  });
  it('an MF-only admin gets a display-only Howlader session with no Howlader permission', () => {
    markMfOnly(resp);
    const h = useSession.getState();
    expect(h.status).toBe('authenticated');
    expect(h.permissions.size).toBe(0);
    expect(h.accessToken).toBeNull();
    expect(h.flags['module.microfinance']).toBe(true);
  });
  it('the business choice is only a preference', () => {
    const store = new Map<string, string>();
    vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) });
    expect(getBizPreference()).toBe('fos');
    setBizPreference('mf');
    expect(getBizPreference()).toBe('mf');
    expect([...store.keys()]).toEqual(['biz']);
    vi.unstubAllGlobals();
  });
});
