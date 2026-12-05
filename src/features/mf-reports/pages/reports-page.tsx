'use client';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { MfPage } from '@/features/mf-session';
import { PageHeader } from '@/shared/ui/page';
import { Input, Select } from '@/shared/ui/form';
import { ErrorBanner, Skeleton } from '@/shared/ui/feedback';
import { MoneyText } from '@/shared/ui/money';
import { pickText } from '@/shared/lib/format';
import { Button } from '@/shared/ui/button';
import { useMfCan } from '@/shared/auth/mf-session';
import { useCollectionsReport, useExport, usePortfolio } from '../api/hooks';

const today = () => new Date(Date.now() + 6 * 3600_000).toISOString().slice(0, 10);

export function MfReportsPage() {
  return <MfPage permission="mf.report.view"><Inner /></MfPage>;
}

function Inner() {
  const { t } = useTranslation('mf-reports');
  const [from, setFrom] = useState(today());
  const [to, setTo] = useState(today());
  const [groupBy, setGroupBy] = useState('day');
  const canExport = useMfCan('mf.report.export');
  const exp = useExport();
  const pf = usePortfolio();
  const col = useCollectionsReport({ from, to, groupBy });
  return (
    <>
      <PageHeader title={t('reports.title')}><span>{t('reports.subtitle')}</span></PageHeader>
      <div className="mb-2 flex items-center gap-2"><h2 className="text-base font-semibold">{t('reports.portfolio')}</h2>{canExport ? <Button size="sm" variant="secondary" disabled={exp.isPending} onClick={() => exp.mutate({ kind: 'portfolio' })}>{t('reports.exportCsv')}</Button> : null}</div>
      {exp.error ? <ErrorBanner error={exp.error} /> : null}
      {pf.error ? <ErrorBanner error={pf.error} onRetry={() => pf.refetch()} /> : null}
      {pf.isLoading || !pf.data ? <Skeleton className="mb-6 h-24 w-full" /> : (
        <table className="mb-6 w-full rounded-md border border-line bg-surface text-left text-sm shadow-e1">
          <thead className="border-b border-line bg-surface-sunken text-xs uppercase text-fg-tertiary"><tr>{['branch', 'loans', 'principal', 'outstanding'].map((h) => <th key={h} className="px-3 py-2 font-medium">{t(`reports.cols.${h}`)}</th>)}</tr></thead>
          <tbody className="divide-y divide-line">
            {pf.data.branches.map((b) => (
              <tr key={b.branchId}><td className="px-3 py-2">{pickText(b.name ?? undefined)}</td><td className="px-3 py-2">{b.loans}</td><td className="px-3 py-2"><MoneyText poisha={b.principalPoisha} /></td><td className="px-3 py-2"><MoneyText poisha={b.outstandingPoisha} /></td></tr>
            ))}
            <tr className="font-semibold"><td className="px-3 py-2">{t('reports.total')}</td><td className="px-3 py-2">{pf.data.totals.loans}</td><td className="px-3 py-2"><MoneyText poisha={pf.data.totals.principalPoisha} /></td><td className="px-3 py-2"><MoneyText poisha={pf.data.totals.outstandingPoisha} /></td></tr>
          </tbody>
        </table>
      )}
      <div className="mb-2 flex items-center gap-2"><h2 className="text-base font-semibold">{t('reports.collections')}</h2>{canExport ? <Button size="sm" variant="secondary" disabled={exp.isPending} onClick={() => exp.mutate({ kind: 'collections', params: { from, to, groupBy } })}>{t('reports.exportCsv')}</Button> : null}</div>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} aria-label={t('reports.from')} />
        <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} aria-label={t('reports.to')} />
        <Select value={groupBy} onChange={(e) => setGroupBy(e.target.value)} aria-label={t('reports.groupBy')}>
          {['day', 'staff', 'method'].map((g) => <option key={g} value={g}>{t(`reports.g.${g}`)}</option>)}
        </Select>
      </div>
      {col.error ? <ErrorBanner error={col.error} onRetry={() => col.refetch()} /> : null}
      {col.isLoading || !col.data ? <Skeleton className="h-32 w-full" /> : (
        <table className="w-full rounded-md border border-line bg-surface text-left text-sm shadow-e1">
          <thead className="border-b border-line bg-surface-sunken text-xs uppercase text-fg-tertiary"><tr>{['key', 'count', 'total'].map((h) => <th key={h} className="px-3 py-2 font-medium">{t(`reports.cols.${h}`)}</th>)}</tr></thead>
          <tbody className="divide-y divide-line">
            {col.data.items.map((r) => <tr key={r.key}><td className="px-3 py-2">{r.name ? pickText(r.name) : r.key}</td><td className="px-3 py-2">{r.count}</td><td className="px-3 py-2"><MoneyText poisha={r.totalPoisha} /></td></tr>)}
            <tr className="font-semibold"><td className="px-3 py-2">{t('reports.total')}</td><td className="px-3 py-2">{col.data.totals.count}</td><td className="px-3 py-2"><MoneyText poisha={col.data.totals.totalPoisha} /></td></tr>
          </tbody>
        </table>
      )}
    </>
  );
}
