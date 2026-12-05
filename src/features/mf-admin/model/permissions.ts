import type { components } from '@/shared/api/schema';

type S = components['schemas'];
export type PermissionDef = S['MfPermissionDef'];
export type Effective = S['MfEffectivePermission'];
export type Effect = 'inherit' | 'allow' | 'deny';

export const ROLES = ['mf_super_admin', 'mf_area_manager', 'mf_branch_manager', 'mf_field_staff', 'mf_viewer'] as const;
export type MfRole = (typeof ROLES)[number];
/** Roles a branch exception can target: the two all-branch roles are not tied to one branch. */
export const BRANCH_ROLES = ['mf_branch_manager', 'mf_field_staff', 'mf_viewer'] as const;

/**
 * Safety rail (client side; the server does not enforce it): these keys can never be taken away from a super admin,
 * so an override cannot lock everyone out of administration.
 */
export const SUPER_ADMIN_PROTECTED: readonly string[] = ['mf.rbac.view', 'mf.rbac.manage', 'mf.user.view', 'mf.user.manage', 'mf.branch.view', 'mf.settings.manage', 'mf.flag.manage'];
/** Keys a person can never switch off for their own account. */
export const SELF_PROTECTED: readonly string[] = ['mf.rbac.view', 'mf.rbac.manage'];

/** `mf.customer.nid.view` -> `customer` (the area is the second segment). */
export const groupOf = (key: string) => key.split('.')[1] ?? 'other';
/** `mf.customer.nid.view` -> `customer_nid_view`: i18n id (the catalog descriptions are English only). */
export const permId = (key: string) => key.replace(/^mf\./, '').replace(/\./g, '_');

export interface PermGroup {
  group: string;
  perms: PermissionDef[];
}
/** Catalog order kept; areas in first-seen order. */
export function groupPermissions(catalog: PermissionDef[]): PermGroup[] {
  const map = new Map<string, PermissionDef[]>();
  for (const p of catalog) {
    const g = groupOf(p.key);
    if (!map.has(g)) map.set(g, []);
    map.get(g)!.push(p);
  }
  return [...map].map(([group, perms]) => ({ group, perms }));
}

export const isNever = (p: PermissionDef, role: string | undefined) => !!role && !!p.neverFor?.includes(role);
export const roleDefault = (p: PermissionDef, role: string | undefined) => !!role && !!(p.defaults as Record<string, boolean> | undefined)?.[role];

export type CellState = 'on' | 'off' | 'never' | 'protected';
/** State of one role x permission cell of the matrix. */
export function cellState(p: PermissionDef, role: string): CellState {
  if (isNever(p, role)) return 'never';
  if (role === 'mf_super_admin' && SUPER_ADMIN_PROTECTED.includes(p.key)) return 'protected';
  return roleDefault(p, role) ? 'on' : 'off';
}

export interface LockInfo {
  kind: 'never' | 'protected' | 'self';
}
/** Why a row of the user editor cannot be changed (null = editable). */
export function lockFor(p: PermissionDef, role: string | undefined, isSelf: boolean): LockInfo | null {
  if (isNever(p, role)) return { kind: 'never' };
  if (role === 'mf_super_admin' && SUPER_ADMIN_PROTECTED.includes(p.key)) return { kind: 'protected' };
  if (isSelf && SELF_PROTECTED.includes(p.key)) return { kind: 'self' };
  return null;
}

/** User overrides now in force, read from the effective list (source `user`). */
export function userOverrides(effective: Effective[] | undefined): Record<string, Effect> {
  const out: Record<string, Effect> = {};
  for (const e of effective ?? []) if (e.source === 'user') out[e.key] = e.allowed ? 'allow' : 'deny';
  return out;
}

/** Staged edits that differ from what is saved. */
export function toChanges(current: Record<string, Effect>, staged: Record<string, Effect>) {
  return Object.entries(staged)
    .filter(([k, e]) => (current[k] ?? 'inherit') !== e)
    .map(([key, effect]) => ({ key, effect, from: current[key] ?? ('inherit' as Effect) }));
}

/** The value a key has with `effect` over a base (the value without an override at this level). */
export const resolveEffect = (effect: Effect, base: boolean) => (effect === 'inherit' ? base : effect === 'allow');

/** Does a change give more access than before? (used for the warning in the review dialog) */
export const grantsMore = (c: { effect: Effect; from: Effect }, base: boolean) => !resolveEffect(c.from, base) && resolveEffect(c.effect, base);
