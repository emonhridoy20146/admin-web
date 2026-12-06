/**
 * Ashar Alo inbox (FR-MF-208): turns a server item (`type` key, `severity`, `link`) into what the office reads. The server sends a
 * machine `type` such as `mf.collection.conflict`; the screen shows a sentence for the types it knows and a polite fallback for the rest.
 * Pure functions, no I/O.
 */

export type Severity = 'critical' | 'warning' | 'info';
export const SEVERITIES: readonly Severity[] = ['critical', 'warning', 'info'];
export const STATUSES = ['open', 'snoozed', 'resolved'] as const;
export type InboxStatus = (typeof STATUSES)[number];

/** The kinds of thing an item is about, for the type chips. A type the app does not know goes to `other`. */
export const GROUPS = ['collection', 'promise', 'pin', 'tracking', 'leave', 'device', 'other'] as const;
export type Group = (typeof GROUPS)[number];

/** Types with their own sentence (`inbox.types.<key>`). The key is the type with dots turned into underscores, without the `mf.` prefix. */
const KNOWN = new Set(['collection.conflict', 'promise.broken', 'pin.pending', 'tracking.gps_off', 'tracking.lost', 'leave.pending', 'device.pending']);

const strip = (type: string) => type.replace(/^mf\./, '');

/** `mf.collection.conflict` -> `collection_conflict`, or null when the app has no sentence for it. */
export function typeKey(type: string): string | null {
  const t = strip(type);
  return KNOWN.has(t) ? t.replace('.', '_') : null;
}

export function groupOf(type: string): Group {
  const g = strip(type).split('.')[0] ?? '';
  return (GROUPS as readonly string[]).includes(g) && g !== 'other' ? (g as Group) : 'other';
}

/** The server may send other words for severity; anything that is not clearly urgent or a warning reads as information. */
export function severityOf(raw: string | undefined): Severity {
  const s = (raw ?? '').toLowerCase();
  if (s === 'critical' || s === 'high' || s === 'urgent') return 'critical';
  if (s === 'warning' || s === 'medium') return 'warning';
  return 'info';
}

/** A title that is really a key ("mf.pin.pending") must never be shown to people. */
export const looksRaw = (s: string | undefined): boolean => !s || /^[a-z0-9_.:-]+$/i.test(s.trim());

/**
 * Where the action button goes. Only Microfinance pages (`/mf/...`) are allowed (business isolation); the path gets its trailing
 * slash like every other page link. Anything else gives null, so no button is drawn.
 */
export function linkOf(link: string | undefined): string | null {
  if (!link || !link.startsWith('/mf/') || link.startsWith('//')) return null;
  const m = /^([^?#]*)(.*)$/.exec(link)!;
  return `${m[1]!.endsWith('/') ? m[1] : `${m[1]}/`}${m[2]}`;
}

export interface Row { id: string; type: string; severity: string; status: string; title?: string; link?: string; branchId?: string; createdAt: string }

export interface Filters { severity: Severity | ''; group: Group | ''; }

export function applyFilters<T extends Row>(items: T[], f: Filters, skip?: 'severity' | 'group'): T[] {
  return items.filter((i) => (skip === 'severity' || !f.severity || severityOf(i.severity) === f.severity) && (skip === 'group' || !f.group || groupOf(i.type) === f.group));
}

export function countBy<T extends Row>(items: T[], f: Filters): { severity: Record<Severity, number>; group: Record<Group, number>; total: number } {
  const bySev = applyFilters(items, f, 'severity');
  const byGroup = applyFilters(items, f, 'group');
  return {
    severity: Object.fromEntries(SEVERITIES.map((s) => [s, bySev.filter((i) => severityOf(i.severity) === s).length])) as Record<Severity, number>,
    group: Object.fromEntries(GROUPS.map((g) => [g, byGroup.filter((i) => groupOf(i.type) === g).length])) as Record<Group, number>,
    total: applyFilters(items, f).length,
  };
}

/** Urgent first, then newest first. */
export function sortRows<T extends Row>(items: T[]): T[] {
  const rank = (i: T) => SEVERITIES.indexOf(severityOf(i.severity));
  return [...items].sort((a, b) => rank(a) - rank(b) || b.createdAt.localeCompare(a.createdAt));
}
