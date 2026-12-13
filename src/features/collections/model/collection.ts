import { addDays } from '@/shared/lib/time';

export const RANGES = ['today', 'yesterday', '7d', '30d'] as const;
export type RangePreset = (typeof RANGES)[number];

export function rangeFor(preset: RangePreset, today: string): { from: string; to: string } {
  switch (preset) {
    case 'today':
      return { from: today, to: today };
    case 'yesterday':
      return { from: addDays(today, -1), to: addDays(today, -1) };
    case '7d':
      return { from: addDays(today, -6), to: today };
    case '30d':
      return { from: addDays(today, -29), to: today };
  }
}

export function presetFor(from: string, to: string, today: string): RangePreset | null {
  return (
    RANGES.find((r) => {
      const x = rangeFor(r, today);
      return x.from === from && x.to === to;
    }) ?? null
  );
}

/**
 * Money that does not count (owner report 2026-12-12: a payment removed in the ERP or voided must never look counted).
 * Contract 1.82.0: the server says it on every collection — `counted` and `notCountedReason` (`withdrawn` by the
 * collector, `voided` by the office, `refunded`, or `reversed_in_erp`: the office removed the payment in the ERP after
 * it was posted, the status stays `posted`). The panel follows `counted`, never a list of statuses; the status list
 * below is only for answers from an older server that does not send the field.
 */
export type NotCountedReason = 'withdrawn' | 'voided' | 'refunded' | 'reversed_in_erp';
interface Countable { status?: string | null; counted?: boolean; notCountedReason?: NotCountedReason | null; erpReversed?: boolean; voided?: { kind?: string } | null }
const NOT_COUNTED_STATUS: Record<string, NotCountedReason> = { voided: 'voided', resolved_voided: 'voided', resolved_refund: 'refunded' };

/** Why this collection is not money, or null when it counts. */
export function notCountedReason(c: Countable | null | undefined): NotCountedReason | null {
  if (!c) return null;
  if (c.counted === true) return null;
  if (c.notCountedReason) return c.notCountedReason;
  if (c.erpReversed) return 'reversed_in_erp';
  const byStatus = c.status ? NOT_COUNTED_STATUS[c.status] : undefined;
  if (byStatus) return c.status === 'voided' && c.voided?.kind === 'withdrawn' ? 'withdrawn' : byStatus;
  return c.counted === false ? 'voided' : null;
}
export function isNotCounted(c: Countable | null | undefined): boolean {
  return notCountedReason(c) !== null;
}

/** Recorded in the field, still counted, and not yet in the ERP (the "pending" look; summed apart from ERP money). */
export const PENDING_IN_FIELD = ['received', 'posting', 'posting_failed', 'conflict'] as const;
export function isPendingInField(c: Countable | null | undefined): boolean {
  return !!c?.status && (PENDING_IN_FIELD as readonly string[]).includes(c.status) && !isNotCounted(c);
}

/** FR-COL-009: only collections not yet in the ERP can be voided here; posted money is reversed in the ERP. */
export const VOIDABLE = ['received', 'posting', 'posting_failed'] as const;
export function canVoid(status?: string): boolean {
  return !!status && (VOIDABLE as readonly string[]).includes(status);
}

export const METHOD_ORDER = ['cash', 'bkash', 'nagad', 'rocket', 'bank_transfer', 'other_mobile'] as const;
export const METHOD_COLOR: Record<string, string> = {
  cash: 'bg-pay-cash',
  bkash: 'bg-pay-bkash',
  nagad: 'bg-pay-nagad',
  rocket: 'bg-pay-rocket',
  bank_transfer: 'bg-pay-bank',
  other_mobile: 'bg-pay-other',
};

export function orderedTotals(
  totals: Record<string, number> | undefined,
): { method: string; poisha: number; share: number }[] {
  const t = totals ?? {};
  const sum = Object.values(t).reduce((a, b) => a + b, 0);
  return METHOD_ORDER.filter((m) => (t[m] ?? 0) > 0).map((m) => ({
    method: m,
    poisha: t[m]!,
    share: sum ? t[m]! / sum : 0,
  }));
}
