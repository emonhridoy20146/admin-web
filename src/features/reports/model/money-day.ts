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

/** Links from each figure to the list it counts (CLAUDE.md §3: every KPI links to its list). */
export function moneyDayLinks(date: string) {
  const day = `from=${date}&to=${date}`;
  return {
    collected: `/collections/?${day}`,
    notCounted: `/collections/?${day}&status=voided`,
    posted: `/collections/?${day}&status=posted`,
    waiting: `/collections/?${day}&status=received`,
    problem: '/collections/conflicts/',
    cash: '/cash/',
    mismatches: `/reports/?tab=reconciliation&date=${date}`,
    collector: (id: string) => `/collections/?${day}&collectorId=${id}`,
  };
}
