/**
 * FR-W-084 (contract 1.64.0, field-api FR-PRM-009): who made a promise, who owns it and who paid towards it, as one-line
 * names ("Karim · BRL01"). Display only: amounts are never added up here (CLAUDE.md §2.6).
 */
export interface PersonLike {
  id?: string | null;
  name?: string | null;
  branchCode?: string | null;
}

/** "name · code"; the name alone without a code; '' when nothing is known. */
export function personLine(p: PersonLike | null | undefined): string {
  const name = (p?.name ?? '').trim();
  if (!name) return '';
  return p?.branchCode ? `${name} · ${p.branchCode}` : name;
}

/** Who made it: `maker` (1.64.0), else the older `createdByName`, else the owner's name. */
export function makerOf(p: { maker?: PersonLike | null; createdByName?: string | null; owner?: PersonLike | null }): PersonLike | null {
  if (p.maker?.name) return p.maker;
  if (p.createdByName) return { name: p.createdByName };
  return p.owner?.name ? { name: p.owner.name } : null;
}

/** The owner, only when it is someone else than who made the promise. */
export function otherOwner(p: { maker?: PersonLike | null; createdBy?: string | null; owner?: PersonLike | null }): PersonLike | null {
  const makerId = p.maker?.id || p.createdBy;
  if (!p.owner?.id || !p.owner.name || p.owner.id === makerId) return null;
  return p.owner;
}

/**
 * "Promised by" for a customer (FR-PRM-009): the maker of the latest promise (`promiseCycle.latest`), not the open
 * promise with the earliest date (`openPromise`), which can be an older promise on another invoice.
 */
export function promisedByOf(c: { promiseCycle?: { latest?: { maker?: PersonLike | null; createdByName?: string | null } | null } | null; openPromise?: { createdByName?: string | null } | null }): string | null {
  const l = c.promiseCycle?.latest;
  if (l) return personLine(l.maker) || l.createdByName || null;
  return c.openPromise?.createdByName || null;
}

/** People who collected or are named on the ERP payments of an outcome, each once, in order. */
export function payersOf(o: { collections?: { collector?: PersonLike | null }[]; erpPayments?: { collector?: PersonLike | null; registeredBy?: { name?: string | null; branchCode?: string | null } | null }[] } | null | undefined): string[] {
  const out: string[] = [];
  const add = (s: string) => s && !out.includes(s) && out.push(s);
  for (const c of o?.collections ?? []) add(personLine(c.collector));
  for (const p of o?.erpPayments ?? []) add(personLine(p.collector ?? (p.registeredBy ? { name: p.registeredBy.name, branchCode: p.registeredBy.branchCode } : null)));
  return out;
}
