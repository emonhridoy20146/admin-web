'use client';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { MfPage } from '@/features/mf-session';
import { PageHeader } from '@/shared/ui/page';
import { Badge } from '@/shared/ui/badge';
import { Select } from '@/shared/ui/form';
import { ErrorBanner, Skeleton } from '@/shared/ui/feedback';
import { formatDateTime, pickText } from '@/shared/lib/format';
import { useVisits } from '../api/hooks';

export function VisitsPage() {
  return <MfPage permission="mf.visit.view" flag="mf.module.visits"><Inner /></MfPage>;
}

const OUTCOMES = ['paid', 'partial_paid', 'promised', 'not_home', 'refused', 'shifted_address', 'customer_sick', 'customer_dead', 'runaway', 'guarantor_contacted', 'other'];

function Inner() {
  const { t } = useTranslation('mf-field');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [outcome, setOutcome] = useState('');
  const res = useVisits({ from: from || undefined, to: to || undefined, outcome: outcome || undefined });
  return (
    <>
      <PageHeader title={t('visits.title')}><span>{t('visits.subtitle')}</span></PageHeader>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} aria-label={t('from')} className="rounded-md border border-line bg-surface px-2 py-1.5 text-sm" />
        <input type="date" value={to} onChange={(e) => setTo(e.target.value)} aria-label={t('to')} className="rounded-md border border-line bg-surface px-2 py-1.5 text-sm" />
        <Select value={outcome} onChange={(e) => setOutcome(e.target.value)} aria-label={t('visits.outcome')}>
          <option value="">{t('visits.allOutcomes')}</option>
          {OUTCOMES.map((o) => <option key={o} value={o}>{t(`outcome.${o}`, { defaultValue: o })}</option>)}
        </Select>
      </div>
      {res.error ? <ErrorBanner error={res.error} onRetry={() => res.refetch()} /> : null}
      {res.isLoading ? <Skeleton className="h-64 w-full" /> : (
        <div className="overflow-x-auto rounded-md border border-line bg-surface shadow-e1">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-line bg-surface-sunken text-xs uppercase tracking-wide text-fg-tertiary"><tr>{['when', 'staff', 'outcome', 'distance', 'flags', 'photos'].map((h) => <th key={h} className="px-3 py-2 font-medium">{t(`visits.cols.${h}`)}</th>)}</tr></thead>
            <tbody className="divide-y divide-line">
              {(res.data?.items ?? []).map((v) => (
                <tr key={v.id}>
                  <td className="px-3 py-2">{formatDateTime(v.checkInAt)}</td>
                  <td className="px-3 py-2">{pickText(v.user.name)}</td>
                  <td className="px-3 py-2">{t(`outcome.${v.outcome}`, { defaultValue: v.outcome })}</td>
                  <td className="px-3 py-2">{v.distanceToPinM != null ? `${Math.round(v.distanceToPinM)} m` : '—'}</td>
                  <td className="px-3 py-2">{(v.flags ?? []).map((f) => <Badge key={f} tone="warning" className="mr-1">{t(`flag.${f}`, { defaultValue: f })}</Badge>)}</td>
                  <td className="px-3 py-2">{v.photos?.length ?? 0}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {res.data?.items.length ? null : <p className="p-4 text-sm text-fg-tertiary">{t('visits.empty')}</p>}
        </div>
      )}
    </>
  );
}
