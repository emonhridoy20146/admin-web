/** FR-LOC-020 (contract 1.101.0): the kinds of one person's day; the server may add more, which the panel ignores. */
export const DAY_KINDS = ['attendance', 'visit', 'collection', 'stop', 'gps_off', 'silent'] as const;
export type DayKind = (typeof DAY_KINDS)[number];

export const isKnownKind = (k: string): k is DayKind => (DAY_KINDS as readonly string[]).includes(k);

type Item = { kind: string; refId?: string | null; data?: Record<string, unknown> | null };

/** How many of each kind the day has (unknown kinds left out). */
export function dayCounts(items: Item[]): Record<DayKind, number> {
  const out = Object.fromEntries(DAY_KINDS.map((k) => [k, 0])) as Record<DayKind, number>;
  for (const i of items) if (isKnownKind(i.kind)) out[i.kind] += 1;
  return out;
}

/** Where a line of the day opens: the visit or collection itself, or the customer a stop was at. */
export function itemHref(i: Item): string | null {
  if (i.kind === 'visit' && i.refId) return `/visits/?drawer=${encodeURIComponent(i.refId)}`;
  if (i.kind === 'collection' && i.refId) return `/collections/?drawer=collection:${encodeURIComponent(i.refId)}`;
  const customerId = typeof i.data?.customerId === 'string' ? i.data.customerId : null;
  if (i.kind === 'stop' && customerId) return `/customers/${encodeURIComponent(customerId)}/`;
  return null;
}
