import { describe, expect, it } from 'vitest';
import { ApiError } from '@/shared/api/problem';
import { refusalOf } from '../model/refusal';

/** field-api 2026-12-12: why a permission change was refused, in words instead of a generic "not allowed". */
describe('refusalOf', () => {
  const forbidden = (details: Record<string, unknown>) => new ApiError({ status: 403, code: 'FORBIDDEN', details });
  it('own permissions', () => expect(refusalOf(forbidden({ reason: 'OWN_PERMISSIONS' }))).toEqual({ key: 'refused.OWN_PERMISSIONS' }));
  it('a role above yours, with the role', () =>
    expect(refusalOf(forbidden({ reason: 'ROLE_ABOVE_YOURS', role: 'branch_manager' }))).toEqual({ key: 'refused.ROLE_ABOVE_YOURS', values: { role: 'branch_manager' } }));
  it('permissions you do not hold, listed', () =>
    expect(refusalOf(forbidden({ reason: 'PERMISSION_NOT_HELD', keys: ['settings.manage', 'user.manage', 7] }))).toEqual({ key: 'refused.PERMISSION_NOT_HELD', values: { keys: 'settings.manage, user.manage' } }));
  it('outside your branches (404)', () => expect(refusalOf(new ApiError({ status: 404, code: 'NOT_FOUND' }))).toEqual({ key: 'refused.OUT_OF_SCOPE' }));
  it('anything else keeps the shared message', () => {
    expect(refusalOf(forbidden({}))).toBeNull();
    expect(refusalOf(new ApiError({ status: 422, code: 'VALIDATION_FAILED' }))).toBeNull();
    expect(refusalOf(new Error('x'))).toBeNull();
  });
});
