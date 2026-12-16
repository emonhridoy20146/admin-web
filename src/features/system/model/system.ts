import type { ErpStatus, SyncState } from '../api/system';
import type { SystemJob, SystemJobs } from '../api/system';

export type Level = 'ok' | 'warn' | 'bad';

/** Same bands as the header dot: under 15 minutes is fine, under an hour is a warning. */
export function erpLevel(e: Pick<ErpStatus, 'lagSec' | 'circuit' | 'mode' | 'outboxFailed'> | undefined): Level {
  if (!e) return 'warn';
  if (e.circuit === 'open' || (e.lagSec ?? 0) >= 3600) return 'bad';
  if (e.circuit === 'half_open' || (e.lagSec ?? 0) >= 900 || (e.outboxFailed ?? 0) > 0 || e.mode === 'record_only') return 'warn';
  return 'ok';
}

export const STUCK_MIN = 60;

const minutesAgo = (iso: string | undefined, now: Date) => (iso ? Math.max(0, Math.round((now.getTime() - Date.parse(iso)) / 60_000)) : null);

/** bad: the phone reported an error, or holds unsent work and has not pushed for an hour. warn: unsent work, or silent for an hour. */
export function syncLevel(s: SyncState, now: Date = new Date()): Level {
  const push = minutesAgo(s.lastPushAt, now);
  const pull = minutesAgo(s.lastPullAt, now);
  const pending = s.pendingReported ?? 0;
  if (s.lastError || (pending > 0 && (push === null || push >= STUCK_MIN))) return 'bad';
  if (pending > 0 || pull === null || pull >= STUCK_MIN) return 'warn';
  return 'ok';
}

export function sortSync(rows: SyncState[], now: Date = new Date()): SyncState[] {
  const rank = { bad: 0, warn: 1, ok: 2 } as const;
  return [...rows].sort((a, b) => rank[syncLevel(a, now)] - rank[syncLevel(b, now)] || (b.pendingReported ?? 0) - (a.pendingReported ?? 0) || (a.userName ?? '').localeCompare(b.userName ?? ''));
}

export function syncCounts(rows: SyncState[] | undefined, now: Date = new Date()): Record<Level, number> & { pending: number } {
  const out = { ok: 0, warn: 0, bad: 0, pending: 0 };
  for (const r of rows ?? []) {
    out[syncLevel(r, now)]++;
    out.pending += r.pendingReported ?? 0;
  }
  return out;
}

// ---------- 1.88.0 (FR-SYS-001): scheduled jobs and the queue to the ERP, in plain words for the owner ----------

/** Worst first: what needs a look comes to the top of the list. */
const JOB_ORDER: Record<SystemJob['state'], number> = { failed: 0, late: 1, never: 2, running: 3, ok: 4 };
export function sortJobs(jobs: SystemJob[] | undefined): SystemJob[] {
  return [...(jobs ?? [])].sort((a, b) => JOB_ORDER[a.state] - JOB_ORDER[b.state] || a.name.localeCompare(b.name));
}
export function jobLevel(state: SystemJob['state']): Level {
  return state === 'failed' ? 'bad' : state === 'late' || state === 'never' ? 'warn' : 'ok';
}
/** One verdict for the whole card: the scheduler stopped is the worst, then a failed job or failed sends. */
export function jobsLevel(j: SystemJobs | undefined): Level {
  if (!j) return 'warn';
  if (j.scheduler.stale) return 'bad';
  if (j.jobs.some((x) => x.state === 'failed') || j.outbox.some((o) => o.failed > 0)) return 'bad';
  if (j.jobs.some((x) => x.state === 'late') || j.outbox.some((o) => o.paused)) return 'warn';
  return 'ok';
}
/** "erp.customerRefresh" → "Erp customer refresh": readable without a list of every job name. */
export function jobLabel(name: string): string {
  const words = name.replace(/[._-]+/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2').trim().toLowerCase();
  return words ? words[0]!.toUpperCase() + words.slice(1) : name;
}

const SYNC_CODES = ['IDEMPOTENCY_MISMATCH'] as const;
/**
 * Audit list B (System page): the i18n key for a plain-words reading of a raw error; the raw text itself only goes in
 * "Technical details". A known code first (`CODE: …`), then a timeout, else the generic sentence.
 */
export function plainErrorKey(raw: string, kind: 'sync' | 'job'): string {
  const code = /^([A-Z][A-Z_]+)\b/.exec(raw)?.[1];
  if (kind === 'sync' && code && (SYNC_CODES as readonly string[]).includes(code)) return `sync.errors.${code}`;
  if (/time(d)? ?out/i.test(raw)) return 'errors.timeout';
  return kind === 'sync' ? 'sync.errors.generic' : 'errors.generic';
}
