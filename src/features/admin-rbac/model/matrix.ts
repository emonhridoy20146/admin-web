import type { Effective, OverrideChange, OverrideEntry, PermissionDef, Role } from '../api/rbac';

export type Effect = 'inherit' | 'allow' | 'deny';
export const ROLES = ['super_admin', 'area_manager', 'branch_manager', 'field_staff', 'viewer'] as const satisfies readonly Role[];

/** Contract 1.48.0 (ADR-065): a key this role can never hold; no override can grant it (e.g. user.manage for area_manager). */
export function neverFor(p: Pick<PermissionDef, 'neverFor'>, role: string | undefined): boolean {
  return !!role && !!p.neverFor?.includes(role as Role);
}

export interface ModuleGroup {
  module: string;
  perms: PermissionDef[];
}

/** Catalog order is preserved; modules in first-seen order. */
export function groupByModule(catalog: PermissionDef[]): ModuleGroup[] {
  const map = new Map<string, PermissionDef[]>();
  for (const p of catalog) {
    const m = p.module ?? 'other';
    if (!map.has(m)) map.set(m, []);
    map.get(m)!.push(p);
  }
  return [...map].map(([module, perms]) => ({ module, perms }));
}

/**
 * Current override effects at one level, from an effective-permissions response.
 * `level` = 'user' reads user overrides; 'branch' reads branch overrides (only visible where no user override masks them).
 */
export function currentOverrides(effective: Effective[] | undefined, level: 'user' | 'branch'): Record<string, Effect> {
  const out: Record<string, Effect> = {};
  for (const e of effective ?? []) if (e.key && e.source === level) out[e.key] = e.allowed ? 'allow' : 'deny';
  return out;
}

/** Current override effects of one role from the branch overrides list (contract 1.3.0). */
export function overridesForRole(items: OverrideEntry[] | undefined, role: string): Record<string, Effect> {
  const out: Record<string, Effect> = {};
  for (const e of items ?? []) if (e.key && e.effect && e.role === role) out[e.key] = e.effect;
  return out;
}

/** The value a key would have with `effect` applied over `base` (the inherited value). */
export function resolve(effect: Effect, base: boolean): boolean {
  return effect === 'inherit' ? base : effect === 'allow';
}

/** Diff staged edits against current overrides → minimal change list for the PUT body. */
export function toChanges(current: Record<string, Effect>, staged: Record<string, Effect>): OverrideChange[] {
  return Object.entries(staged)
    .filter(([k, e]) => (current[k] ?? 'inherit') !== e)
    .map(([key, effect]) => ({ key, effect }));
}

/** Bulk: set every non-reserved key of a module to one effect. */
export function stageModule(staged: Record<string, Effect>, group: ModuleGroup, effect: Effect): Record<string, Effect> {
  const next = { ...staged };
  for (const p of group.perms) if (!p.reserved && p.key) next[p.key] = effect;
  return next;
}

type Described = { key?: string; description?: string | { bn?: string; en?: string } | null };
const words = (p: Described) => {
  const d = p.description;
  const text = typeof d === 'string' ? d : [d?.en, d?.bn].filter(Boolean).join(' ');
  return `${p.key ?? ''} ${text}`.toLowerCase();
};

/**
 * Page audit (Permissions): the matrix is long, so it can be narrowed to one module and/or the keys whose name or
 * description holds the typed words (every word, any order, either language). Modules with no match are left out.
 */
export function filterGroups(groups: ModuleGroup[], query: string, module: string): ModuleGroup[] {
  const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
  return groups
    .filter((g) => !module || g.module === module)
    .map((g) => ({ module: g.module, perms: terms.length ? g.perms.filter((p) => { const w = words(p); return terms.every((x) => w.includes(x)); }) : g.perms }))
    .filter((g) => g.perms.length > 0);
}
