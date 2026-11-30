import { formatNumber } from '@/shared/lib/format';
import type { ErpSyncSummary } from '../api/queries';

// The separate header "Sync" button was folded into the ERP freshness chip's panel (FR-W-077, ADR-W34).

/**
 * Contract 1.44.0: what the sync could not do, shown only when there is something: ERP customer rows left out
 * (`skipped`) and branches whose pull failed (`failedBranches`, tried again by the next sync). Null when both are 0.
 */
export function syncProblems(r: Pick<ErpSyncSummary, 'skipped' | 'failedBranches'>, t: (key: string, opts?: Record<string, unknown>) => string): string | null {
  const parts = [r.skipped > 0 ? t('erp.syncSkipped', { n: formatNumber(r.skipped) }) : null, r.failedBranches > 0 ? t('erp.syncFailedBranches', { n: formatNumber(r.failedBranches) }) : null].filter(Boolean);
  return parts.length ? parts.join(' ') : null;
}
