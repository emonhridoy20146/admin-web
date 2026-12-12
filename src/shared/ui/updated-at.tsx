'use client';
import { RefreshCw } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { cn } from '../lib/cn';
import { formatTime } from '../lib/format';
import type { AutoRefreshState } from '../api/auto-refresh';

/**
 * FR-W-088: "Updated 10:42 AM · refreshes itself" with a refresh button, for list pages that reload on a timer.
 * `at` is `query.dataUpdatedAt` (0 before the first answer: nothing is shown). The time is Asia/Dhaka like every
 * other time in the panel. Not an "as of" for ERP values (that is `AsOf`): this says when the panel last asked.
 */
export function UpdatedAt({ at, fetching, state, onRefresh, className }: { at: number; fetching?: boolean; state: AutoRefreshState; onRefresh?: () => void; className?: string }) {
  const { t } = useTranslation();
  if (!at) return null;
  return (
    <span className={cn('inline-flex flex-wrap items-center gap-x-1.5 gap-y-1 text-sm text-fg-tertiary print:hidden', className)} data-testid="updated-at" data-state={state}>
      <span>{t('updated.at', { time: formatTime(new Date(at)) })}</span>
      {state !== 'off' && <span>· {t(`updated.${state}`)}</span>}
      {onRefresh && (
        <button
          type="button"
          onClick={onRefresh}
          disabled={fetching}
          aria-label={t('updated.now')}
          title={t('updated.now')}
          className="-my-2 grid size-11 place-items-center rounded-sm text-fg-secondary hover:bg-surface-hover hover:text-fg focus-visible:outline-2 focus-visible:outline-primary disabled:opacity-60 sm:size-9"
        >
          <RefreshCw className={cn('size-4', fetching && 'animate-spin')} aria-hidden />
        </button>
      )}
    </span>
  );
}
