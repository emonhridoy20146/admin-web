import type { components } from '@/shared/api/schema';

type Item = components['schemas']['CustomerListItem'];
export type Activity = components['schemas']['CustomerActivity'];

/**
 * FR-W-037 (master FR-CUS-017, contract 1.24.0): the four work marks of a customer row. They say what has been done
 * with the customer in the current month, whatever filter the list is in, so nobody goes to the same door twice.
 *  - visit:   `today` | `month` | null
 *  - paid:    `paid` (ERP money this month) | `pending` (field money not in the ERP yet) | null
 *  - promise: `broken` (one broke this month, none open) | `open` (a promise is waiting) | `kept` | null
 *  - pin:     true when the customer has a usable map pin
 * `known` is false on a server before 1.24.0 (no `activity`): the marks are then left out instead of saying "not done".
 *
 * FR-W-078 (contract 1.54.0): with `promiseCycle` the promise mark follows the customer's latest promise, carried over
 * months: `open`, `broken`, `partial` (partly kept, rest unpaid), `kept` / `resolved` (paid after it broke). Money paid
 * earlier this month while a NEW promise is open (`paidBeforePromise`) must not look done: the paid mark is muted and
 * the open promise leads.
 */
export interface WorkMarks {
  known: boolean;
  visit: 'today' | 'month' | null;
  paid: 'paid' | 'pending' | null;
  /** paid this month, but before the open promise was made (the promise is still open) */
  paidBeforePromise: boolean;
  promise: 'open' | 'broken' | 'partial' | 'kept' | 'resolved' | null;
  pin: boolean;
}

export const hasPin = (c: Pick<Item, 'location'>): boolean => (c.location?.status === 'ok' || c.location?.status === 'overridden') && c.location.lat != null;

function promiseOf(c: Pick<Item, 'activity' | 'openPromise' | 'promiseCycle'>): WorkMarks['promise'] {
  const cy = c.promiseCycle;
  if (cy && cy.state !== 'none') return cy.state === 'resolved' ? (cy.resolvedBy === 'paid' ? 'resolved' : 'kept') : cy.state;
  const a = c.activity;
  if (c.openPromise) return 'open';
  if (!a) return null;
  return a.promisesBroken > 0 ? 'broken' : a.promisesKept > 0 ? 'kept' : null;
}

export function workMarks(c: Pick<Item, 'activity' | 'openPromise' | 'location' | 'promiseCycle'>): WorkMarks {
  const a = c.activity;
  const pin = hasPin(c);
  const promise = promiseOf(c);
  if (!a) return { known: false, visit: null, paid: null, paidBeforePromise: false, promise, pin };
  const paid = a.paidPoisha > 0 ? 'paid' : a.pendingPoisha > 0 ? 'pending' : null;
  return {
    known: true,
    visit: a.visitedToday ? 'today' : a.visitCount > 0 ? 'month' : null,
    paid,
    paidBeforePromise: !!paid && c.promiseCycle?.state === 'open' && !c.promiseCycle.paidAfterLatestPromise,
    promise,
    pin,
  };
}

/** Nothing done with the customer this month: not visited, nothing paid or pending, no promise. */
export const untouched = (m: WorkMarks): boolean => m.known && !m.visit && !m.paid && !m.promise;

type Person = components['schemas']['ActivityPerson'];
type Payer = components['schemas']['ActivityPayer'];

/** One name on a "who did it" line. `office` = an office payment the ERP has no name for (FR-CUS-021). */
export interface WhoVM {
  name: string;
  /** true: show the "Office" label instead of `name` */
  office: boolean;
  /** true: a staff member who no longer exists (empty name on a visit or promise) */
  removed: boolean;
  count?: number;
  amountPoisha?: number;
}

/**
 * FR-W-037 / master FR-CUS-021 (contract 1.44.0): who did this month's work on a customer. ERP money (`paid`) and
 * field money not in the ERP yet (`pending`) are kept apart, never added together (CLAUDE.md §2.6). A payer with
 * `source: unknown` (or no name) is the office. Missing lists (server before 1.44.0) give empty lists.
 */
export function monthPeople(a: Activity | undefined | null): { visits: WhoVM[]; promises: WhoVM[]; paid: WhoVM[]; pending: WhoVM[] } {
  const person = (p: Person): WhoVM => ({ name: p.name ?? '', office: false, removed: !p.name, count: p.count });
  const payer = (p: Payer): WhoVM => {
    const office = p.source === 'unknown' || !p.name;
    return { name: office ? '' : p.name, office, removed: false, amountPoisha: p.amountPoisha };
  };
  const payers = a?.paidBy ?? [];
  return {
    visits: (a?.visitedBy ?? []).map(person),
    promises: (a?.promisedBy ?? []).map(person),
    paid: payers.filter((p) => !p.pending).map(payer),
    pending: payers.filter((p) => p.pending).map(payer),
  };
}

/** The display name of the newest payer this month: `lastPaidByName`, else the office when something was paid. */
export function lastPaidBy(a: Activity | undefined | null): WhoVM | null {
  if (!a) return null;
  if (a.lastPaidByName) return { name: a.lastPaidByName, office: false, removed: false };
  const first = a.paidBy?.[0];
  if (first) return monthPeople({ ...a, paidBy: [first] })[first.pending ? 'pending' : 'paid'][0] ?? null;
  return null;
}

/**
 * FR-W-084 (contract 1.64.0, field-api FR-PRM-009, owner complaint 2026-12-03): who promised = the maker of the latest
 * promise (`promiseCycle.latest.maker`, "name · branch code"), whoever made it (staff or office). `openPromise` is the
 * open promise with the EARLIEST date and can be an older promise of someone else on another invoice, so it is only
 * the fallback for a server without `promiseCycle`.
 */
export function promisedByName(c: Pick<Item, 'openPromise' | 'promiseCycle'>): string | null {
  const l = c.promiseCycle?.latest;
  if (l) {
    const name = l.maker?.name || l.createdByName || '';
    if (name) return l.maker?.branchCode ? `${name} · ${l.maker.branchCode}` : name;
  }
  return c.openPromise?.createdByName || null;
}

/** The open promise a row shows: the latest promise while it is open (with its maker), else the server's earliest open one. */
export function openPromiseOf(c: Pick<Item, 'openPromise' | 'promiseCycle'>): { date: string; amountPoisha: number; byName: string | null } | null {
  const l = c.promiseCycle?.latest;
  if (l && l.status === 'open') return { date: l.promisedDate, amountPoisha: l.promisedAmountPoisha, byName: promisedByName(c) };
  // another open promise (its own maker): the latest one is closed, or the server has no `promiseCycle`
  return c.openPromise ? { date: c.openPromise.promisedDate, amountPoisha: c.openPromise.promisedAmountPoisha, byName: c.openPromise.createdByName || null } : null;
}
