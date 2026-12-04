'use client';
import Link from 'next/link';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { MfPage } from '@/features/mf-session';
import { PageHeader } from '@/shared/ui/page';
import { Badge } from '@/shared/ui/badge';
import { Select, SearchInput } from '@/shared/ui/form';
import { FilterChip } from '@/shared/ui/primitives';
import { ErrorBanner, Skeleton } from '@/shared/ui/feedback';
import { MoneyText } from '@/shared/ui/money';
import { formatDate, pickText } from '@/shared/lib/format';
import { useLoans } from '../api/hooks';

export function LoansPage() {
  return <MfPage permission="mf.loan.view" flag="mf.module.customers"><Inner /></MfPage>;
}

function Inner() {
  const { t } = useTranslation('mf-loans');
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('active');
  const [f, setF] = useState({ maturedUnpaid: false, dueToday: false, overdue: false });
  const res = useLoans({ q: q || undefined, status: status || undefined, ...Object.fromEntries(Object.entries(f).filter(([, v]) => v)) });
  return (
    <>
      <PageHeader title={t('title')}><span>{t('subtitle')}</span></PageHeader>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <SearchInput value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('search')} aria-label={t('search')} className="w-64" />
        <Select value={status} onChange={(e) => setStatus(e.target.value)} aria-label={t('status')}>
          <option value="">{t('allStatuses')}</option>
          {['active', 'paid_off', 'closed', 'written_off', 'cancelled'].map((s) => <option key={s} value={s}>{t(`s.${s}`)}</option>)}
        </Select>
        {(['maturedUnpaid', 'dueToday', 'overdue'] as const).map((k) => <FilterChip key={k} selected={f[k]} onClick={() => setF((c) => ({ ...c, [k]: !c[k] }))}>{t(`filters.${k}`)}</FilterChip>)}
      </div>
      {res.error ? <ErrorBanner error={res.error} onRetry={() => res.refetch()} /> : null}
      {res.isLoading ? <Skeleton className="h-64 w-full" /> : (
        <div className="overflow-x-auto rounded-md border border-line bg-surface shadow-e1">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-line bg-surface-sunken text-xs uppercase tracking-wide text-fg-tertiary"><tr>{['loanNo', 'customer', 'maturity', 'receivable', 'paid', 'outstanding', 'arrears', 'status'].map((h) => <th key={h} className="px-3 py-2 font-medium">{t(`cols.${h}`)}</th>)}</tr></thead>
            <tbody className="divide-y divide-line">
              {(res.data?.items ?? []).map((l) => (
                <tr key={l.id}>
                  <td className="px-3 py-2"><Link className="font-mono text-primary hover:underline" href={`/mf/loans/view/?id=${l.id}`}>{l.loanNo}</Link></td>
                  <td className="px-3 py-2"><Link className="hover:underline" href={`/mf/customers/view/?id=${l.customer.id}`}>{pickText(l.customer.name)}</Link><div className="text-xs text-fg-tertiary">{l.customer.fatherName}</div></td>
                  <td className="px-3 py-2">{formatDate(l.maturityDate)}</td>
                  <td className="px-3 py-2"><MoneyText poisha={l.openingReceivablePoisha} /></td>
                  <td className="px-3 py-2"><MoneyText poisha={l.paidPoisha} /></td>
                  <td className="px-3 py-2"><MoneyText poisha={l.outstandingPoisha} /></td>
                  <td className="px-3 py-2"><MoneyText poisha={l.arrearsPoisha} /></td>
                  <td className="px-3 py-2">{l.maturedUnpaid ? <Badge tone="danger">{t('maturedUnpaid')}</Badge> : <Badge tone={l.status === 'active' ? 'success' : 'neutral'}>{t(`s.${l.status}`)}</Badge>}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {res.data?.items.length ? null : <p className="p-4 text-sm text-fg-tertiary">{t('empty')}</p>}
        </div>
      )}
    </>
  );
}
