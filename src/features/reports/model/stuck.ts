import type { StuckKind } from '../api/reports';

/** The kinds field-api reports (1.91.0), in the order a manager should look at them: money first. */
export const STUCK_KINDS: StuckKind[] = [
  'collection_conflict', 'collection_failed', 'collection_posting_stuck', 'cash_not_deposited', 'deposit_has_not_counted',
  'handover_not_applied', 'device_sync_stale', 'selfie_upload_stuck', 'outbox_failed',
];

/** The item's own page in the panel, or null: the contract allows an API path there, which is not a page to open. */
export function stuckHref(link: string | null | undefined): string | null {
  if (!link || link[0] !== '/' || link[1] === '/' || link.startsWith('/api/') || link.startsWith('/v1/')) return null;
  return link;
}

/** "2 days 3 h" style age from minutes, coarse on purpose (how long a person has been waiting). */
export function ageParts(min: number): { d: number; h: number; m: number } {
  const d = Math.floor(min / 1440);
  const h = Math.floor((min % 1440) / 60);
  return { d, h, m: d || h ? 0 : min % 60 };
}
