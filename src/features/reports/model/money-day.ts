import type { MoneyBuckets } from '../api/reports';

/** Collected money that counts (cash + other methods): one figure from the field, never mixed with the ERP's own. */
export function collectedPoisha(b: MoneyBuckets): number {
  return b.collected.cashPoisha + b.collected.nonCashPoisha;
}

/**
 * Each counted collection sits in exactly one ERP state and in exactly one of handed in / not handed in, so both
 * splits add up to what was collected. A difference means the answer is inconsistent: the page says so instead of
 * showing numbers that disagree (study rule: a KPI and its parts must agree).
 */
export function splitsAgree(b: MoneyBuckets): boolean {
  const total = collectedPoisha(b);
  const erp = b.erp.posted.poisha + b.erp.waiting.poisha + b.erp.problem.poisha;
  const hand = b.handedIn.poisha + b.notHandedIn.poisha;
  return erp === total && hand === total;
}

/**
 * Links from each figure to the list it counts (CLAUDE.md §3: every KPI links to its list). With `branchId` (a branch
 * card on the page) every link also selects that branch (`branch=`, read by the branch switcher), so a branch's figure
 * opens that branch's rows, not every branch's (audit list B).
 */
export function moneyDayLinks(date: string, branchId?: string) {
  const day = `from=${date}&to=${date}`;
  const b = branchId ? `branch=${encodeURIComponent(branchId)}` : '';
  const q = (path: string, query = '') => { const all = [query, b].filter(Boolean).join('&'); return all ? `${path}?${all}` : path; };
  return {
    collected: q('/collections/', day),
    notCounted: q('/collections/', `${day}&status=voided`),
    posted: q('/collections/', `${day}&status=posted`),
    waiting: q('/collections/', `${day}&status=received`),
    problem: q('/collections/conflicts/'),
    cash: q('/cash/'),
    mismatches: q('/reports/', `tab=reconciliation&date=${date}`),
    collector: (id: string) => q('/collections/', `${day}&collectorId=${id}`),
  };
}
