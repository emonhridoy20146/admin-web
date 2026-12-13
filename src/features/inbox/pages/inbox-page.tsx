'use client';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { CheckCheck } from 'lucide-react';
import { PageHeader } from '@/shared/ui/page';
import { Card } from '@/shared/ui/card';
import { Button } from '@/shared/ui/button';
import { EmptyState, ErrorBanner, Skeleton } from '@/shared/ui/feedback';
import { FilterChip } from '@/shared/ui/primitives';
import { ReasonDialog } from '@/shared/ui/reason-dialog';
import { formatNumber } from '@/shared/lib/format';
import { oneOf, useUrlState } from '@/shared/lib/url-state';
import { useInboxPages, useResolveInbox, useSnooze, type InboxItem } from '../api/inbox';
import { InboxRow } from '../components/inbox-item';
import { DateRangeFilter, useDateRange } from '@/shared/ui/date-range-filter';
import { FEED_PRESETS } from '@/shared/lib/date-range';

const SEV = ['critical', 'high', 'medium', 'low'] as const;
const STATUSES = ['open', 'snoozed', 'resolved'] as const;

export function InboxPage() {
  const { t } = useTranslation('inbox');
  const { t: tc } = useTranslation();
  const url = useUrlState();
  const status = oneOf(url.get('status'), STATUSES, 'open');
  const sev = oneOf(url.get('severity'), ['', ...SEV] as const, '');
  const range = useDateRange({ presets: FEED_PRESETS, fallback: 'all', reset: [] });
  const q = useInboxPages(status, status === 'open' && sev ? sev : undefined, range);
  const snooze = useSnooze();
  const resolve = useResolveInbox();
  const [resolving, setResolving] = useState<InboxItem | null>(null);
  const items = useMemo(() => (q.data?.pages ?? []).flatMap((p) => p.items ?? []), [q.data]);
  const counts = q.data?.pages[0]?.counts ?? {};

  return (
    <>
      <PageHeader title={t('title')}>
        <span>{t('subtitle')}</span>
      </PageHeader>
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2">
        <div className="inline-flex w-fit rounded-md border border-line bg-surface p-0.5 shadow-e1" role="tablist">
          {STATUSES.map((s) => (
            <button
              key={s}
              role="tab"
              aria-selected={status === s}
              onClick={() => url.set({ status: s === 'open' ? null : s })}
              className={`h-8 rounded-sm px-3 text-sm font-medium transition-colors [@media(pointer:coarse)]:h-10 ${status === s ? 'bg-primary-subtle text-primary-subtle-fg' : 'text-fg-secondary hover:text-fg'}`}
            >
              {t(s)}
              {s === 'open' && counts.open != null && <span className="tabular ms-1.5 text-xs">{formatNumber(counts.open)}</span>}
            </button>
          ))}
        </div>
        <DateRangeFilter value={range} onChange={range.set} label={t('raised')} />
        </div>
        {status === 'open' && (
          <div className="scrollbar-thin -mx-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:px-0">
            <FilterChip selected={!sev} onClick={() => url.set({ severity: null })}>{t('all')}</FilterChip>
            {SEV.map((s) => (
              <FilterChip key={s} selected={sev === s} onClick={() => url.set({ severity: sev === s ? null : s })} count={counts[s]}>
                {tc(`severity.${s}`)}
              </FilterChip>
            ))}
          </div>
        )}
      </div>

      {q.error ? <ErrorBanner error={q.error} onRetry={() => q.refetch()} className="mb-4" /> : null}
      <Card className="overflow-hidden">
        {q.isLoading ? (
          <ul className="divide-y divide-line">
            {Array.from({ length: 6 }).map((_, i) => (
              <li key={i} className="flex items-center gap-3 px-5 py-4">
                <Skeleton className="size-9 rounded-md" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-3 w-32" />
                  <Skeleton className="h-4 w-3/5" />
                </div>
              </li>
            ))}
          </ul>
        ) : q.error && !q.data ? null : items.length === 0 ? (
          <EmptyState icon={CheckCheck} title={t('emptyTitle')} body={t('emptyBody')} />
        ) : (
          SEV.filter((s) => items.some((i) => i.severity === s)).map((s) => (
            <section key={s} aria-label={tc(`severity.${s}`)}>
              <h2 className="flex items-center gap-2 border-b border-line bg-surface-subtle px-5 py-2 text-xs font-semibold text-fg-secondary">
                {tc(`severity.${s}`)}
                {/* the server's count of this severity, not only the loaded rows */}
                <span className="tabular text-fg-tertiary">{formatNumber(status === 'open' && counts[s] != null ? counts[s]! : items.filter((i) => i.severity === s).length)}</span>
              </h2>
              <ul className="divide-y divide-line">
                {items.filter((i) => i.severity === s).map((i) => (
                  <InboxRow
                    key={i.id}
                    item={i}
                    onSnooze={status === 'open' ? () => snooze.mutate(i.id!, { onSuccess: () => toast.success(t('snoozedToast')) }) : undefined}
                    onResolve={status !== 'resolved' ? () => setResolving(i) : undefined}
                  />
                ))}
              </ul>
            </section>
          ))
        )}
      </Card>
      {q.hasNextPage && (
        <div className="mt-4 flex justify-center">
          <Button variant="secondary" loading={q.isFetchingNextPage} onClick={() => void q.fetchNextPage()} data-testid="inbox-more">
            {t('more', { n: formatNumber(items.length) })}
          </Button>
        </div>
      )}
      <ReasonDialog
        open={!!resolving}
        onOpenChange={(o) => !o && setResolving(null)}
        title={t('resolveTitle')}
        confirmLabel={t('resolveConfirm')}
        minLength={5}
        onSubmit={async (v) => {
          await resolve.mutateAsync({ id: resolving!.id!, reason: v.reason });
          toast.success(t('resolvedToast'));
        }}
      />
    </>
  );
}
