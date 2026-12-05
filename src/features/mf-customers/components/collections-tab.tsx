'use client';
import { useTranslation } from 'react-i18next';
import { Receipt } from 'lucide-react';
import { formatDateTime, formatNumber } from '@/shared/lib/format';
import { useUi } from '@/shared/lib/ui-store';
import { Badge } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';
import { Card, CardHeader } from '@/shared/ui/card';
import { EmptyState, ErrorBanner, Skeleton } from '@/shared/ui/feedback';
import { MoneyText } from '@/shared/ui/money';
import { useMemberCollections } from '../api/detail-hooks';
import { COLLECTION_TONE, pickName } from '../model/detail';

/**
 * Receipts of this member. A collection is official only once the server has it (`received` and later); a voided one
 * is struck through and counts nowhere.
 */
export function CollectionsTab({ customerId }: { customerId: string }) {
  const { t } = useTranslation('mf-customers');
  const { t: ts } = useTranslation('mf-collections');
  const { t: tc } = useTranslation();
  const locale = useUi((s) => s.locale);
  useUi((s) => s.bnDigits);
  const q = useMemberCollections(customerId);
  const rows = q.data?.pages.flatMap((p) => p.items) ?? [];
  const counted = rows.filter((r) => r.counted);
  const total = counted.reduce((s, r) => s + r.amountPoisha, 0);
  if (q.isLoading) return <div className="space-y-3">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-16" />)}</div>;
  if (q.error) return <ErrorBanner error={q.error} onRetry={() => q.refetch()} />;
  return (
    <Card className="overflow-hidden">
      <CardHeader title={t('tabs.collections')} subtitle={rows.length ? t('d.collectionsSummary', { n: formatNumber(counted.length) }) : undefined} actions={rows.length ? <MoneyText poisha={total} className="text-lg font-semibold text-success" /> : undefined} />
      {rows.length === 0 ? <EmptyState icon={Receipt} title={t('d.noCollections')} /> : (
        <ul className="divide-y divide-line" data-testid="mf-collections">
          {rows.map((r) => {
            const voided = r.status === 'voided' || r.status === 'resolved_voided';
            return (
              <li key={r.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-3 gap-y-1 px-4 py-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-sm font-medium text-fg">{r.receiptNo}</span>
                    <Badge tone={COLLECTION_TONE[r.status] ?? 'neutral'}>{ts(`s.${r.status}`, { defaultValue: r.status })}</Badge>
                    {r.flags.map((f) => <Badge key={f} tone="warning">{ts(`flag.${f}`, { defaultValue: f })}</Badge>)}
                  </div>
                  <p className="mt-0.5 text-sm text-fg-secondary">{formatDateTime(r.recordedAt)} · {pickName(r.collector.name, locale) || '—'} · {tc(`method.${r.method}`, { defaultValue: r.method })}</p>
                  {r.note ? <p className="mt-0.5 text-sm text-fg-tertiary">{r.note}</p> : null}
                </div>
                <MoneyText poisha={r.amountPoisha} className={voided ? 'text-md font-semibold text-fg-tertiary line-through' : 'text-md font-semibold'} />
              </li>
            );
          })}
        </ul>
      )}
      {q.hasNextPage ? <div className="border-t border-line p-3"><Button size="sm" className="[@media(pointer:coarse)]:h-11" onClick={() => q.fetchNextPage()} loading={q.isFetchingNextPage}>{t('d.more')}</Button></div> : null}
    </Card>
  );
}
