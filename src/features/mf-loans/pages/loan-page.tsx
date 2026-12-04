'use client';
import Link from 'next/link';
import { Suspense, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useTranslation } from 'react-i18next';
import { MfPage } from '@/features/mf-session';
import { useMfCan } from '@/shared/auth/mf-session';
import { PageHeader, DescList, Section } from '@/shared/ui/page';
import { Button } from '@/shared/ui/button';
import { Badge } from '@/shared/ui/badge';
import { Field, Input, Select } from '@/shared/ui/form';
import { Dialog } from '@/shared/ui/overlay';
import { ErrorBanner, Skeleton } from '@/shared/ui/feedback';
import { MoneyText } from '@/shared/ui/money';
import { ReasonDialog } from '@/shared/ui/reason-dialog';
import { formatDate, formatDateTime, formatMoney } from '@/shared/lib/format';
import { newIdempotencyKey, useLoan, useLoanMutations } from '../api/hooks';
import { adjustmentValid, signedTakaToPoisha } from '../model/adjustment';

export function LoanPage() {
  return <MfPage permission="mf.loan.view" flag="mf.module.customers"><Suspense fallback={<Skeleton className="h-40 w-full" />}><Inner /></Suspense></MfPage>;
}

type Act = 'adjust' | 'close' | 'write-off' | 'cancel' | 'reopen';

function Inner() {
  const { t } = useTranslation('mf-loans');
  const id = useSearchParams().get('id');
  const q = useLoan(id);
  const m = useLoanMutations();
  const canAdjust = useMfCan('mf.loan.adjust');
  const [act, setAct] = useState<Act | null>(null);
  const l = q.data;
  if (q.error) return <ErrorBanner error={q.error} onRetry={() => q.refetch()} />;
  if (!l) return <Skeleton className="h-64 w-full" />;
  const label = `${l.loanNo} · ${formatMoney(l.outstandingPoisha)}`;
  const adv = l.outstandingPoisha < 0;
  return (
    <>
      <PageHeader title={l.loanNo} crumbs={[{ label: t('title'), href: '/mf/loans/' }, { label: l.loanNo }]}
        actions={canAdjust ? (
          <div className="flex flex-wrap gap-2">
            {l.status === 'active' || l.status === 'paid_off' ? <Button onClick={() => setAct('adjust')}>{t('adjust')}</Button> : null}
            {l.status === 'active' ? <><Button variant="secondary" onClick={() => setAct('close')}>{t('close')}</Button><Button variant="secondary" onClick={() => setAct('write-off')}>{t('writeOff')}</Button></> : null}
            {l.status !== 'active' && l.status !== 'paid_off' ? <Button variant="secondary" onClick={() => setAct('reopen')}>{t('reopen')}</Button> : null}
            {l.status === 'active' && l.paidPoisha === 0 ? <Button variant="secondary" onClick={() => setAct('cancel')}>{t('cancel')}</Button> : null}
          </div>
        ) : undefined}>
        <span className="flex flex-wrap items-center gap-2">
          <Badge tone={l.status === 'active' ? 'success' : 'neutral'}>{t(`s.${l.status}`)}</Badge>
          {l.maturedUnpaid ? <Badge tone="danger">{t('maturedUnpaid')}</Badge> : null}
          <Link className="text-primary hover:underline" href={`/mf/customers/view/?id=${l.customerId}`}>{t('openCustomer')}</Link>
        </span>
      </PageHeader>
      <DescList items={[
        { label: t('f.receivable'), value: <MoneyText poisha={l.openingReceivablePoisha} /> }, { label: t('f.asOf'), value: formatDate(l.receivableAsOf) },
        { label: t('f.adjustments'), value: <MoneyText poisha={l.adjustmentsPoisha} sign /> }, { label: t('f.paid'), value: <MoneyText poisha={l.paidPoisha} /> },
        { label: t('f.outstanding'), value: adv ? t('advance', { amount: formatMoney(-l.outstandingPoisha) }) : <MoneyText poisha={l.outstandingPoisha} /> }, { label: t('f.arrears'), value: <MoneyText poisha={l.arrearsPoisha} /> },
        { label: t('f.taken'), value: formatDate(l.takenOn) }, { label: t('f.maturity'), value: formatDate(l.maturityDate) },
      ]} />
      {l.lines?.length ? (
        <Section title={t('schedule')} className="mt-6">
          <ul className="divide-y divide-line rounded-md border border-line bg-surface text-sm">
            {l.lines.map((x) => <li key={x.seq} className="flex items-center justify-between px-4 py-2"><span>{x.seq}. {formatDate(x.dueDate)}</span><span className="flex items-center gap-3"><MoneyText poisha={x.amountPoisha} /><Badge tone={x.status === 'paid' ? 'success' : x.status === 'overdue' ? 'danger' : x.status === 'due' || x.status === 'partial' ? 'warning' : 'neutral'}>{t(`line.${x.status}`)}</Badge></span></li>)}
          </ul>
        </Section>
      ) : null}
      <Section title={t('adjustments')} className="mt-6">
        <ul className="divide-y divide-line rounded-md border border-line bg-surface text-sm">
          {l.adjustments.length ? l.adjustments.map((a) => <li key={a.id} className="px-4 py-2"><div className="flex justify-between"><span>{t(`kind.${a.kind}`, { defaultValue: a.kind })} · {a.reason}</span><MoneyText poisha={a.amountPoisha} sign /></div><div className="text-xs text-fg-tertiary">{formatDateTime(a.at)}</div></li>) : <li className="px-4 py-3 text-fg-tertiary">{t('noAdjustments')}</li>}
        </ul>
      </Section>
      {act === 'adjust' ? <AdjustDialog loanId={l.id} label={label} onClose={() => setAct(null)} /> : null}
      {act && act !== 'adjust' ? (
        <ReasonDialog open onOpenChange={(o) => !o && setAct(null)} title={t(act === 'write-off' ? 'writeOff' : act)} description={label} destructive={act === 'write-off' || act === 'cancel'} confirmLabel={t(act === 'write-off' ? 'writeOff' : act)} minLength={5}
          onSubmit={(v) => m.status.mutateAsync({ id: l.id, action: act, reason: v.reason })} />
      ) : null}
    </>
  );
}

const KINDS = ['correction', 'charge', 'waiver', 'other'] as const;
function AdjustDialog({ loanId, label, onClose }: { loanId: string; label: string; onClose: () => void }) {
  const { t } = useTranslation('mf-loans');
  const m = useLoanMutations();
  const [amount, setAmount] = useState('');
  const [kind, setKind] = useState<(typeof KINDS)[number]>('correction');
  const [reason, setReason] = useState('');
  const [key] = useState(() => newIdempotencyKey());
  const [error, setError] = useState<unknown>(null);
  const poisha = signedTakaToPoisha(amount);
  return (
    <Dialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={t('adjust')}
      description={`${label} — ${t('adjustHelp')}`}
      footer={<><Button variant="secondary" onClick={onClose}>{t('back')}</Button><Button disabled={!adjustmentValid(amount, reason)} loading={m.adjust.isPending} onClick={() => poisha !== null && m.adjust.mutateAsync({ id: loanId, key, body: { amountPoisha: poisha, kind, reason: reason.trim() } }).then(onClose, setError)}>{poisha !== null ? t('adjustConfirm', { amount: formatMoney(poisha, { sign: true }) }) : t('adjust')}</Button></>}
    >
      <div className="space-y-3">
        {error ? <ErrorBanner error={error} /> : null}
        <Field label={t('amountTaka')} help={t('amountHelp')} required>{(i) => <Input id={i} value={amount} inputMode="decimal" onChange={(e) => setAmount(e.target.value)} />}</Field>
        <Field label={t('kindLabel')}>{(i) => <Select id={i} value={kind} onChange={(e) => setKind(e.target.value as (typeof KINDS)[number])}>{KINDS.map((k) => <option key={k} value={k}>{t(`kind.${k}`)}</option>)}</Select>}</Field>
        <Field label={t('reason')} help={t('reasonHelp')} required>{(i) => <Input id={i} value={reason} onChange={(e) => setReason(e.target.value)} />}</Field>
      </div>
    </Dialog>
  );
}
