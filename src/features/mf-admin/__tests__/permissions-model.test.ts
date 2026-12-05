import { describe, expect, it } from 'vitest';
import { cellState, groupOf, groupPermissions, grantsMore, lockFor, permId, toChanges, userOverrides, type PermissionDef } from '../model/permissions';

const def = (key: string, defaults: Record<string, boolean>, neverFor: string[] = []) => ({ key, description: { bn: '', en: '' }, defaults, neverFor }) as PermissionDef;

describe('mf permission model', () => {
  it('derives the area and the i18n id from the key', () => {
    expect(groupOf('mf.customer.nid.view')).toBe('customer');
    expect(groupOf('mf.location.history.view')).toBe('location');
    expect(permId('mf.customer.nid.view')).toBe('customer_nid_view');
  });
  it('groups in first-seen order', () => {
    const g = groupPermissions([def('mf.user.view', {}), def('mf.rbac.view', {}), def('mf.user.manage', {})]);
    expect(g.map((x) => [x.group, x.perms.length])).toEqual([['user', 2], ['rbac', 1]]);
  });
  it('cell states: never beats default; super admin keeps protected keys', () => {
    const manage = def('mf.rbac.manage', { mf_super_admin: true }, ['mf_area_manager']);
    expect(cellState(manage, 'mf_area_manager')).toBe('never');
    expect(cellState(manage, 'mf_super_admin')).toBe('protected');
    expect(cellState(manage, 'mf_viewer')).toBe('off');
    expect(cellState(def('mf.customer.view', { mf_viewer: true }), 'mf_viewer')).toBe('on');
  });
  it('locks: never, protected for a super admin, own access to manage permissions', () => {
    const manage = def('mf.rbac.manage', { mf_branch_manager: true });
    expect(lockFor(manage, 'mf_branch_manager', true)?.kind).toBe('self');
    expect(lockFor(manage, 'mf_branch_manager', false)).toBeNull();
    expect(lockFor(manage, 'mf_super_admin', false)?.kind).toBe('protected');
    expect(lockFor(def('mf.place.manage', {}, ['mf_field_staff']), 'mf_field_staff', false)?.kind).toBe('never');
  });
  it('reads user overrides and diffs staged edits against them', () => {
    const cur = userOverrides([{ key: 'a', allowed: true, source: 'user' }, { key: 'b', allowed: false, source: 'role' }, { key: 'c', allowed: false, source: 'user' }]);
    expect(cur).toEqual({ a: 'allow', c: 'deny' });
    expect(toChanges(cur, { a: 'allow', c: 'inherit', d: 'inherit', e: 'allow' })).toEqual([{ key: 'c', effect: 'inherit', from: 'deny' }, { key: 'e', effect: 'allow', from: 'inherit' }]);
  });
  it('flags changes that give more access', () => {
    expect(grantsMore({ effect: 'allow', from: 'inherit' }, false)).toBe(true);
    expect(grantsMore({ effect: 'deny', from: 'inherit' }, true)).toBe(false);
    expect(grantsMore({ effect: 'inherit', from: 'deny' }, true)).toBe(true);
  });
});
