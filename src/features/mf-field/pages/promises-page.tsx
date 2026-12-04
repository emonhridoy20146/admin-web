'use client';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { MfPage } from '@/features/mf-session';
import { PageHeader } from '@/shared/ui/page';
import { Badge } from '@/shared/ui/badge';
import { Select } from '@/shared/ui/form';
import { FilterChip } from '@/shared/ui/primitives';
import { ErrorBanner, Skeleton } from '@/shared/ui/feedback';
import { MoneyText } from '@/shared/ui/money';
import { formatDate, pickText } from '@/shared/lib/format';
import { usePromises } from '../api/hooks';

export function PromisesPage() {
  return <MfPage permission="mf.promise.view" flag="mf.module.promises"><Inner /></MfPage>;
}

const STATUSES = ['open', 'kept', 'partially_kept', 'broken', 'cancelled', 'superseded'];

function Inner() {
  const { t } = useTranslation('mf-field');
  const [status, setStatus] = useState('');
  const [noFollowUp, setNoFollowUp] = useState(false);
  const res = usePromises({ status: noFollowUp ? 'broken' : status || undefined, withoutFollowUp: noFollowUp || undefined });
  return (
    <>
      <PageHeader title={t('promises.title')}><span>{t('promises.subtitle')}</span></PageHeader>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Select value={status} onChange={(e) => setStatus(e.target.value)} aria-label={t('promises.status')} disabled={noFollowUp}>
          <option value="">{t('promises.allStatuses')}</option>
          {STATUSES.map((s) => <option key={s} value={s}>{t(`promises.s.${s}`)}</option>)}
        </Select>
        <FilterChip selected={noFollowUp} onClick={() => setNoFollowUp((v) => !v)}>{t('promises.withoutFollowUp')}</FilterChip>
      </div>
      {res.error ? <ErrorBanner error={res.error} onRetry={() => res.refetch()} /> : null}
      {res.isLoading ? <Skeleton className="h-64 w-full" /> : (
        <div className="overflow-x-auto rounded-md border border-line bg-surface shadow-e1">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-line bg-surface-sunken text-xs uppercase tracking-wide text-fg-tertiary"><tr>{['date', 'by', 'promised', 'paid', 'attempt', 'status'].map((h) => <th key={h} className="px-3 py-2 font-medium">{t(`promises.cols.${h}`)}</th>)}</tr></thead>
            <tbody className="divide-y divide-line">
              {(res.data?.items ?? []).map((p) => (
                <tr key={p.id}>
                  <td className="px-3 py-2">{formatDate(p.promisedDate)}</td>
                  <td className="px-3 py-2">{pickText(p.createdBy?.name)}</td>
                  <td className="px-3 py-2"><MoneyText poisha={p.promisedAmountPoisha} /></td>
                  <td className="px-3 py-2"><MoneyText poisha={p.paidTowardPoisha} /></td>
                  <td className="px-3 py-2">{p.attempt}</td>
                  <td className="px-3 py-2"><Badge tone={p.status === 'broken' ? 'danger' : p.status === 'kept' ? 'success' : 'neutral'}>{t(`promises.s.${p.status}`, { defaultValue: p.status })}</Badge></td>
                </tr>
              ))}
            </tbody>
          </table>
          {res.data?.items.length ? null : <p className="p-4 text-sm text-fg-tertiary">{t('promises.empty')}</p>}
        </div>
      )}
    </>
  );
}
