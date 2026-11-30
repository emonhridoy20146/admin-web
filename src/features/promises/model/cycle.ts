import type { components } from '@/shared/api/schema';

type Cycle = components['schemas']['CustomerPromiseCycle'];
type Activity = components['schemas']['CustomerActivity'];

export interface MonthSummary {
  made: number | null;
  kept: number | null;
  /** null on a server before 1.54.0, which counts partly kept with kept */
  partial: number | null;
  broken: number | null;
}

/**
 * FR-W-078: this Dhaka month's promises of a customer: made, kept in full, partly kept, broken. From
 * `promiseCycle.month` (1.54.0); an older server only has `activity` (kept and partly kept together), so `partial` is
 * then unknown instead of 0.
 */
export function monthSummary(c: { promiseCycle?: Cycle | null; activity?: Activity | null }): MonthSummary {
  const m = c.promiseCycle?.month;
  if (m) return { made: m.made, kept: m.kept, partial: m.partial, broken: m.broken };
  const a = c.activity;
  if (a) return { made: a.promisesMade, kept: a.promisesKept, partial: null, broken: a.promisesBroken };
  return { made: null, kept: null, partial: null, broken: null };
}

export interface BrokenRowVM {
  state: 'broken' | 'partial';
  brokenDate: string | null;
  days: number | null;
  breaks: number;
  byName: string | null;
  promisedPoisha: number;
  paidPoisha: number;
  /** share of the promised amount paid towards it, 0…1 */
  paidShare: number;
  latestId: string | null;
}

/** FR-W-078: one row of the broken-promise list from the customer's `promiseCycle`; null when not in the list. */
export function brokenRow(cy: Cycle | null | undefined): BrokenRowVM | null {
  if (!cy || (cy.state !== 'broken' && cy.state !== 'partial')) return null;
  const promised = cy.latest?.promisedAmountPoisha ?? 0;
  const paid = cy.latest?.paidTowardsPoisha ?? 0;
  return {
    state: cy.state,
    brokenDate: cy.brokenDate ?? null,
    days: cy.daysSinceBroken ?? null,
    breaks: Math.max(1, cy.breakCount),
    byName: cy.latest?.createdByName || null,
    promisedPoisha: promised,
    paidPoisha: paid,
    paidShare: promised > 0 ? Math.max(0, Math.min(1, paid / promised)) : 0,
    latestId: cy.latest?.id ?? null,
  };
}

export const PROMISE_TABS = ['broken', 'today', 'upcoming', 'all'] as const;
export type PromiseTab = (typeof PROMISE_TABS)[number];

/** Filters of the All tab; a link carrying one (dashboard, old bookmarks) opens All instead of Broken. */
const ALL_KEYS = ['status', 'nofollow', 'staff', 'range', 'from', 'to', 'cursor'];

/** FR-W-078: which tab the Promises page opens on. Broken by default; old list links keep opening the full list. */
export function tabOf(params: URLSearchParams): PromiseTab {
  const t = params.get('tab');
  if (t && (PROMISE_TABS as readonly string[]).includes(t)) return t as PromiseTab;
  if (ALL_KEYS.some((k) => params.get(k))) return 'all';
  if (params.get('drawer')) return 'all';
  return 'broken';
}
