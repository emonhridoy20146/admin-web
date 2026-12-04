'use client';
import Link from 'next/link';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { MfPage } from '@/features/mf-session';
import { useMfCan } from '@/shared/auth/mf-session';
import { PageHeader } from '@/shared/ui/page';
import { Badge } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';
import { Select } from '@/shared/ui/form';
import { ErrorBanner, Skeleton } from '@/shared/ui/feedback';
import { MoneyText } from '@/shared/ui/money';
import { ReasonDialog } from '@/shared/ui/reason-dialog';
import { formatDateTime, formatMoney, pickText } from '@/shared/lib/format';
import { useCollectionMutations, useCollections, type MfCollection } from '../api/hooks';

export function CollectionsPage() {
  return <MfPage permission="mf.collection.view" flag="mf.module.collections"><Inner /></MfPage>;
}

const STATUSES = ['received', 'verified', 'voided', 'conflict', 'resolved_applied', 'resolved_refunded', 'resolved_voided'];
const METHODS = ['cash', 'bkash', 'nagad', 'rocket', 'bank_transfer'];

function Inner() {
  const { t } = useTranslation('mf-collections');
  const canVoid = useMfCan('mf.collection.void');
  const canResolve = useMfCan('mf.collection.resolve');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [method, setMethod] = useState('');
  const [status, setStatus] = useState('');
  const [voiding, setVoiding] = useState<MfCollection | null>(null);
  const res = useCollections({ from: from || undefined, to: to || undefined, method: method || undefined, status: status || undefined });
  const m = useCollectionMutations();
  const totals = res.data?.totals;
  return (
    <>
      <PageHeader title={t('title')}><span>{t('subtitle')}</span></PageHeader>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} aria-label={t('from')} className="rounded-md border border-line bg-surface px-2 py-1.5 text-sm" />
        <input type="date" value={to} onChange={(e) => setTo(e.target.value)} aria-label={t('to')} className="rounded-md border border-line bg-surface px-2 py-1.5 text-sm" />
        <Select value={method} onChange={(e) => setMethod(e.target.value)} aria-label={t('method')}>
          <option value="">{t('allMethods')}</option>
          {METHODS.map((x) => <option key={x} value={x}>{x}</option>)}
        </Select>
        <Select value={status} onChange={(e) => setStatus(e.target.value)} aria-label={t('status')}>
          <option value="">{t('allStatuses')}</option>
          {STATUSES.map((x) => <option key={x} value={x}>{t(`s.${x}`)}</option>)}
        </Select>
        {canResolve ? <Link className="ml-auto text-sm text-primary hover:underline" href="/mf/collections/conflicts/">{t('conflictsLink')}</Link> : null}
      </div>
      {totals ? (
        <p className="mb-3 text-sm text-fg-secondary">
          {t('counted')}: <MoneyText poisha={totals.countedPoisha ?? 0} />
          {Object.entries((totals.byMethod ?? {}) as Record<string, number>).map(([k, v]) => <span key={k} className="ml-3">{k}: {formatMoney(v)}</span>)}
        </p>
      ) : null}
      {res.error ? <ErrorBanner error={res.error} onRetry={() => res.refetch()} /> : null}
      {res.isLoading ? <Skeleton className="h-64 w-full" /> : (
        <div className="overflow-x-auto rounded-md border border-line bg-surface shadow-e1">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-line bg-surface-sunken text-xs uppercase tracking-wide text-fg-tertiary"><tr>{['receipt', 'when', 'collector', 'method', 'amount', 'flags', 'status', ''].map((h) => <th key={h} className="px-3 py-2 font-medium">{h ? t(`cols.${h}`) : ''}</th>)}</tr></thead>
            <tbody className="divide-y divide-line">
              {(res.data?.items ?? []).map((c) => (
                <tr key={c.id}>
                  <td className="px-3 py-2 font-mono">{c.receiptNo}</td>
                  <td className="px-3 py-2">{formatDateTime(c.recordedAt)}</td>
                  <td className="px-3 py-2">{pickText(c.collector.name)}</td>
                  <td className="px-3 py-2">{c.method}</td>
                  <td className="px-3 py-2"><MoneyText poisha={c.amountPoisha} /></td>
                  <td className="px-3 py-2">{c.flags.map((f) => <Badge key={f} tone="warning" className="mr-1">{t(`flag.${f}`)}</Badge>)}</td>
                  <td className="px-3 py-2"><Badge tone={c.counted ? 'success' : c.status === 'conflict' ? 'danger' : 'neutral'}>{t(`s.${c.status}`)}</Badge></td>
                  <td className="px-3 py-2">{canVoid && c.counted ? <Button size="sm" variant="secondary" onClick={() => setVoiding(c)}>{t('void')}</Button> : null}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {res.data?.items.length ? null : <p className="p-4 text-sm text-fg-tertiary">{t('empty')}</p>}
        </div>
      )}
      {voiding ? (
        <ReasonDialog open onOpenChange={(o) => !o && setVoiding(null)} title={t('void')} description={`${voiding.receiptNo} · ${formatMoney(voiding.amountPoisha)}`} destructive confirmLabel={t('void')} minLength={5}
          onSubmit={(v) => m.void.mutateAsync({ id: voiding.id, reason: v.reason })} />
      ) : null}
    </>
  );
}
