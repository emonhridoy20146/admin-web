'use client';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { MfPage } from '@/features/mf-session';
import { PageHeader } from '@/shared/ui/page';
import { Badge } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';
import { ErrorBanner, Skeleton } from '@/shared/ui/feedback';
import { MoneyText } from '@/shared/ui/money';
import { ReasonDialog } from '@/shared/ui/reason-dialog';
import { formatDateTime, formatMoney, pickText } from '@/shared/lib/format';
import { useCollectionMutations, useConflicts, type MfCollection } from '../api/hooks';

export function ConflictsPage() {
  return <MfPage permission="mf.collection.resolve" flag="mf.module.collections"><Inner /></MfPage>;
}

type Action = 'apply_anyway' | 'void' | 'refund';

function Inner() {
  const { t } = useTranslation('mf-collections');
  const res = useConflicts();
  const m = useCollectionMutations();
  const [pick, setPick] = useState<{ c: MfCollection; action: Action } | null>(null);
  return (
    <>
      <PageHeader title={t('conflictsTitle')} crumbs={[{ label: t('title'), href: '/mf/collections/' }, { label: t('conflictsTitle') }]}><span>{t('conflictsSubtitle')}</span></PageHeader>
      {res.error ? <ErrorBanner error={res.error} onRetry={() => res.refetch()} /> : null}
      {res.isLoading ? <Skeleton className="h-48 w-full" /> : (
        <div className="space-y-2">
          {(res.data?.items ?? []).map((c) => (
            <div key={c.id} className="flex flex-wrap items-center gap-3 rounded-md border border-line bg-surface p-3 shadow-e1">
              <div className="min-w-48 flex-1">
                <div className="font-mono text-sm">{c.receiptNo} · <MoneyText poisha={c.amountPoisha} /></div>
                <div className="text-xs text-fg-tertiary">{pickText(c.collector.name)} · {formatDateTime(c.recordedAt)}</div>
              </div>
              <Badge tone="danger">{c.conflictCode ? t(`code.${c.conflictCode}`) : t('s.conflict')}</Badge>
              {(['apply_anyway', 'refund', 'void'] as const).map((a) => <Button key={a} size="sm" variant="secondary" onClick={() => setPick({ c, action: a })}>{t(`action.${a}`)}</Button>)}
            </div>
          ))}
          {res.data?.items.length ? null : <p className="p-4 text-sm text-fg-tertiary">{t('noConflicts')}</p>}
        </div>
      )}
      {pick ? (
        <ReasonDialog open onOpenChange={(o) => !o && setPick(null)} title={t(`action.${pick.action}`)} description={`${pick.c.receiptNo} · ${formatMoney(pick.c.amountPoisha)}`} destructive={pick.action !== 'apply_anyway'} confirmLabel={t(`action.${pick.action}`)} minLength={5}
          onSubmit={(v) => m.resolve.mutateAsync({ id: pick.c.id, body: { action: pick.action, note: v.reason, ...(pick.action === 'refund' ? { proofMediaId: 'office-proof' } : {}) } })} />
      ) : null}
    </>
  );
}
