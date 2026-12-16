import type { TriValue } from '@/shared/ui/tri-state';
import type { FeatureFlag } from '../api/flags';

export type Overrides = Record<string, boolean>;

export function overridesOf(f: FeatureFlag): Overrides {
  return Object.fromEntries((f.branchOverrides ?? []).filter((o) => o.branchId).map((o) => [o.branchId!, !!o.enabled]));
}

export function triOf(o: Overrides, branchId: string): TriValue {
  return branchId in o ? (o[branchId] ? 'on' : 'off') : 'inherit';
}

export function applyTri(o: Overrides, branchId: string, v: TriValue): Overrides {
  const next = { ...o };
  if (v === 'inherit') delete next[branchId];
  else next[branchId] = v === 'on';
  return next;
}

export function toBody(o: Overrides): { branchId: string; enabled: boolean }[] {
  return Object.entries(o).map(([branchId, enabled]) => ({ branchId, enabled }));
}

/** Is the module on for this branch? (Flags default OFF: no flag → off.) */
export function isOnFor(defaultEnabled: boolean | undefined, o: Overrides, branchId: string): boolean {
  return branchId in o ? !!o[branchId] : !!defaultEnabled;
}

export function sameOverrides(a: Overrides, b: Overrides): boolean {
  const ka = Object.keys(a).sort();
  const kb = Object.keys(b).sort();
  return ka.join() === kb.join() && ka.every((k) => a[k] === b[k]);
}

/** Page sections (audit list B): money first, then field work, map, admin tools; microfinance on its own. */
export const FLAG_GROUPS = ['money', 'field', 'map', 'admin', 'microfinance', 'other'] as const;
export type FlagGroup = (typeof FLAG_GROUPS)[number];
const GROUP_OF: Record<string, FlagGroup> = {
  'module.collections': 'money', 'module.cash': 'money', 'module.promises': 'money', 'module.sms': 'money',
  'module.customers': 'field', 'module.tags': 'field', 'module.assignments': 'field', 'module.handovers': 'field', 'module.visits': 'field',
  'module.notes': 'field', 'module.attendance': 'field', 'module.cowork': 'field', 'module.targets': 'field', 'module.tasks': 'field',
  'module.prospects': 'field', 'module.requests': 'field',
  'module.location': 'map', 'module.stops': 'map', 'module.places': 'map',
  'module.inbox': 'admin', 'module.reports': 'admin', 'module.notifications': 'admin', 'module.devices': 'admin', 'module.search': 'admin',
  'module.sync': 'admin', 'module.activity': 'admin',
  'module.microfinance': 'microfinance',
};
/** A flag the panel does not know yet goes under "Other", never hidden. */
export function groupOf(key: string | undefined): FlagGroup {
  return (key && GROUP_OF[key]) || 'other';
}
