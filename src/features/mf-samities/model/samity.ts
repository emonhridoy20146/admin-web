/** Samity (cluster) rules shared by the page, the dialog and the staff form. Pure functions, no clock, no network. */

export interface SamityBranchRef { id: string; name: { bn: string; en?: string }; code: string }

export interface MfSamity {
  id: string;
  branchId: string;
  branch: SamityBranchRef;
  code: string;
  name: { bn: string; en?: string };
  note?: string | null;
  active: boolean;
  memberCount: number;
  userCount: number;
  version: number;
  createdAt: string;
}

/** The short form carried by a staff member (`GET /mf/users` → `samities`). */
export interface SamityRef { id: string; code: string; name: { bn: string; en?: string }; branchId: string }

export const SAMITY_CODE_MIN = 2;
export const SAMITY_CODE_MAX = 12;
const CODE_RE = /^[A-Z0-9-]{2,12}$/;

/** What the user types becomes the code: upper case, no spaces. */
export function normalizeSamityCode(raw: string): string {
  return raw.replace(/\s+/g, '').toUpperCase();
}

/** `null` = valid. Otherwise the reason, used as an i18n key suffix. */
export function samityCodeProblem(raw: string): 'required' | 'format' | null {
  const c = normalizeSamityCode(raw);
  if (!c) return 'required';
  return CODE_RE.test(c) ? null : 'format';
}

/** Samities grouped by branch, in the order of `branchOrder` (branches without samities are left out), each group sorted by code. */
export function groupByBranch<T extends { branchId: string; code: string }>(items: T[], branchOrder: string[]): { branchId: string; items: T[] }[] {
  const rank = new Map(branchOrder.map((id, i) => [id, i]));
  const groups = new Map<string, T[]>();
  for (const it of items) groups.set(it.branchId, [...(groups.get(it.branchId) ?? []), it]);
  return [...groups.entries()]
    .sort(([a], [b]) => (rank.get(a) ?? 1e9) - (rank.get(b) ?? 1e9) || a.localeCompare(b))
    .map(([branchId, list]) => ({ branchId, items: [...list].sort((x, y) => x.code.localeCompare(y.code)) }));
}

/** Keeps only the samity ids that belong to one of `branchIds` (a branch was removed → its samities go). */
export function pruneSamityIds(ids: string[], samities: { id: string; branchId: string }[], branchIds: string[]): string[] {
  const ok = new Set(samities.filter((s) => branchIds.includes(s.branchId)).map((s) => s.id));
  return ids.filter((id) => ok.has(id));
}

/** Search over code and both names, case-insensitive. */
export function matchesSamity(s: Pick<MfSamity, 'code' | 'name'>, q: string): boolean {
  const needle = q.trim().toLowerCase();
  if (!needle) return true;
  return `${s.code} ${s.name.bn} ${s.name.en ?? ''}`.toLowerCase().includes(needle);
}
