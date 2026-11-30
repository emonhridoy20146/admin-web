import type { components } from '@/shared/api/schema';

export type ErpSyncStatus = components['schemas']['ErpSyncStatus'];
export type FreshnessLevel = 'ok' | 'warn' | 'danger';

/** Lag under 15 min is fresh, under 60 min late, otherwise (or never synced) stale (FR-W-077; same bands as the system page). */
export const WARN_AFTER_SEC = 15 * 60;
export const DANGER_AFTER_SEC = 60 * 60;

/** Seconds since `lastSyncAt` at `now`; -1 when the ERP was never synced. Counted on the client so the chip ages between polls. */
export function lagSecAt(status: Pick<ErpSyncStatus, 'lastSyncAt'>, now: number): number {
  if (!status.lastSyncAt) return -1;
  return Math.max(0, Math.round((now - Date.parse(status.lastSyncAt)) / 1000));
}

export function freshnessLevel(lagSec: number): FreshnessLevel {
  if (lagSec < 0) return 'danger';
  if (lagSec < WARN_AFTER_SEC) return 'ok';
  if (lagSec < DANGER_AFTER_SEC) return 'warn';
  return 'danger';
}

export interface SeenMarks {
  lastSyncAt: string | null;
  lastWebhookAt: string | null;
}

const later = (a: string | null | undefined, b: string | null | undefined) => !!a && (!b || Date.parse(a) > Date.parse(b));

/**
 * Whether new ERP data arrived since `prev`: `lastSyncAt` or `lastWebhookAt` moved on. The first status read only sets
 * the marks (`prev` null → false), so opening a page does not refetch everything twice.
 */
export function freshnessAdvanced(prev: SeenMarks | null, next: Partial<SeenMarks>): boolean {
  if (!prev) return false;
  return later(next.lastSyncAt, prev.lastSyncAt) || later(next.lastWebhookAt, prev.lastWebhookAt);
}

/** Merges new marks, keeping the later of each (a sync's own `lastSyncAt` and a later status read agree). */
export function mergeMarks(prev: SeenMarks | null, next: Partial<SeenMarks>): SeenMarks {
  const pick = (a: string | null | undefined, b: string | null | undefined) => (later(a, b) ? a! : (b ?? a ?? null));
  return { lastSyncAt: pick(next.lastSyncAt, prev?.lastSyncAt), lastWebhookAt: pick(next.lastWebhookAt, prev?.lastWebhookAt) };
}

/**
 * The light fallback that replaced the 2-minute "sync while a page is open" loop (ADR-W34). field-api now syncs on
 * its own (cron + ERP webhook, 1.56.0), so the page only asks for a queued run (`wait: false`, answered at once) when
 * the data is clearly behind: lag ≥ 10 min (or never synced), nothing already queued, and at most once per 10 min.
 */
export const FALLBACK_LAG_SEC = 10 * 60;
export const FALLBACK_EVERY_MS = 10 * 60_000;

export function shouldQueueFallbackSync(status: Pick<ErpSyncStatus, 'lastSyncAt' | 'pending'> | undefined, lastQueuedAt: number | null, now: number): boolean {
  if (!status) return false;
  if ((status.pending?.syncRequests ?? 0) > 0) return false;
  const lag = lagSecAt(status, now);
  if (lag >= 0 && lag < FALLBACK_LAG_SEC) return false;
  return lastQueuedAt == null || now - lastQueuedAt >= FALLBACK_EVERY_MS;
}

/** Total of what field-api is still working through (refreshes queued after an ERP timeout, queued runs, resuming branches). */
export function pendingTotal(p: ErpSyncStatus['pending'] | undefined): number {
  return (p?.refreshes ?? 0) + (p?.syncRequests ?? 0) + (p?.resumingBranches ?? 0);
}
