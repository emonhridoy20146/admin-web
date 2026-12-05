'use client';
import Link from 'next/link';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronDown, ExternalLink, HandCoins, Plus, SlidersHorizontal } from 'lucide-react';
import { useMfCan } from '@/shared/auth/mf-session';
import { cn } from '@/shared/lib/cn';
import { formatDate, formatNumber } from '@/shared/lib/format';
import { Badge } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';
import { Card } from '@/shared/ui/card';
import { EmptyState, Skeleton } from '@/shared/ui/feedback';
import { MoneyText } from '@/shared/ui/money';
import type { MfCustomer } from '../api/hooks';
import { useLoanSchedule } from '../api/detail-hooks';
import { NewLoanDialog } from './new-loan-dialog';

type Loan = MfCustomer['loans'][number];
const LOAN_TONE = { active: 'info', paid_off: 'success', closed: 'neutral', written_off: 'danger', cancelled: 'neutral' } as const;
const LINE_TONE = { paid: 'success', partial: 'warning', due: 'info', overdue: 'danger', upcoming: 'neutral' } as const;

function Fig({ label, children, strong }: { label: string; children: React.ReactNode; strong?: boolean }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-fg-tertiary">{label}</dt>
      <dd className={cn('tabular mt-0.5 text-base', strong && 'font-semibold')}>{children}</dd>
    </div>
  );
}

function LoanCard({ l }: { l: Loan }) {
  const { t } = useTranslation('mf-customers');
  const canAdjust = useMfCan('mf.loan.adjust');
  const [open, setOpen] = useState(false);
  const live = l.status === 'active';
  const sch = useLoanSchedule(live || open ? l.id : null);
  const lines = sch.data?.lines ?? [];
  const next = lines.find((x) => x.status !== 'paid');
  const plan = l.plan;
  return (
    <Card className="overflow-hidden" data-testid="mf-loan-card">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <HandCoins className="size-5 text-fg-tertiary" aria-hidden />
          <Link className="inline-flex items-center font-mono text-md font-semibold text-primary hover:underline [@media(pointer:coarse)]:min-h-11" href={`/mf/loans/view/?id=${l.id}`}>{l.loanNo}</Link>
          <Badge tone={LOAN_TONE[l.status]}>{t(`loanStatus.${l.status}`)}</Badge>
          {l.maturedUnpaid ? <Badge tone="danger">{t('pay.bad')}</Badge> : null}
          {l.dueToday ? <Badge tone="info">{t('d.dueToday')}</Badge> : null}
        </div>
        <div className="flex flex-wrap gap-2 print:hidden">
          <Link href={`/mf/loans/view/?id=${l.id}`} className="inline-flex h-9 items-center gap-1.5 rounded-sm border border-line-strong bg-surface px-3 text-sm font-medium text-fg shadow-e1 hover:bg-surface-hover [@media(pointer:coarse)]:h-11"><ExternalLink className="size-4" aria-hidden />{t('d.openLoan')}</Link>
          {canAdjust && (l.status === 'active' || l.status === 'paid_off') ? <Link href={`/mf/loans/view/?id=${l.id}`} className="inline-flex h-9 items-center gap-1.5 rounded-sm bg-primary px-3 text-sm font-medium text-primary-fg shadow-e1 hover:bg-primary-hover [@media(pointer:coarse)]:h-11"><SlidersHorizontal className="size-4" aria-hidden />{t('d.adjust')}</Link> : null}
        </div>
      </div>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-3 p-4 sm:grid-cols-3 lg:grid-cols-6">
        <Fig label={t('d.principal')}>{l.principalPoisha != null ? <MoneyText poisha={l.principalPoisha} /> : '—'}</Fig>
        <Fig label={t('d.receivable')}><MoneyText poisha={l.openingReceivablePoisha} /></Fig>
        <Fig label={t('d.paid')}><MoneyText poisha={l.paidPoisha} /></Fig>
        <Fig label={t('f.outstanding')} strong><MoneyText poisha={l.outstandingPoisha} />{l.outstandingPoisha < 0 ? <span className="block text-xs font-normal text-fg-tertiary">{t('d.advance')}</span> : null}</Fig>
        <Fig label={t('f.arrears')} strong><MoneyText poisha={l.arrearsPoisha} className={l.arrearsPoisha > 0 ? 'text-st-overdue' : undefined} />{l.missedCount > 0 ? <span className="block text-xs font-normal text-fg-tertiary">{t('d.missed', { n: formatNumber(l.missedCount) })}</span> : null}</Fig>
        <Fig label={t('d.nextDue')}>{next ? <>{formatDate(next.dueDate, { withYear: false })}<span className="block text-xs text-fg-tertiary"><MoneyText poisha={Math.max(0, next.amountPoisha - next.paidPoisha)} /></span></> : '—'}</Fig>
        <Fig label={t('d.takenOn')}>{formatDate(l.takenOn)}</Fig>
        <Fig label={t('maturity')}>{formatDate(l.maturityDate)}</Fig>
        <div className="col-span-2 min-w-0 sm:col-span-4">
          <dt className="text-xs text-fg-tertiary">{t('f.planOn')}</dt>
          <dd className="mt-0.5 text-base">{plan ? t('d.planLine', { freq: t(`freq.${plan.frequency}`), date: formatDate(plan.firstDueDate) }) : t('d.noPlan')}{plan ? <> <MoneyText poisha={plan.instalmentAmountPoisha} className="font-medium" /></> : null}</dd>
        </div>
      </dl>
      {plan ? (
        <div className="border-t border-line">
          <button type="button" aria-expanded={open} onClick={() => setOpen((v) => !v)} className="flex min-h-11 w-full items-center justify-between gap-2 px-4 text-start text-sm font-medium text-fg-secondary hover:bg-surface-hover print:hidden">
            {t('d.schedule')}
            <ChevronDown className={cn('size-4 transition-transform', open && 'rotate-180')} aria-hidden />
          </button>
          {open ? (
            sch.isLoading ? <div className="p-4"><Skeleton className="h-24 w-full" /></div> : (
              <ol className="max-h-80 divide-y divide-line overflow-y-auto border-t border-line" aria-label={t('d.schedule')}>
                {lines.map((x) => (
                  <li key={x.seq} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2 text-sm">
                    <span className="tabular w-8 text-fg-tertiary">{formatNumber(x.seq)}</span>
                    <span className="w-28">{formatDate(x.dueDate)}</span>
                    <Badge tone={LINE_TONE[x.status as keyof typeof LINE_TONE] ?? 'neutral'}>{t(`d.line.${x.status}`, { defaultValue: x.status })}</Badge>
                    <span className="ms-auto flex gap-3"><MoneyText poisha={x.paidPoisha} className="text-fg-secondary" /><span className="text-fg-tertiary">/</span><MoneyText poisha={x.amountPoisha} /></span>
                  </li>
                ))}
              </ol>
            )
          ) : null}
        </div>
      ) : null}
    </Card>
  );
}

export function LoansTab({ c }: { c: MfCustomer }) {
  const { t } = useTranslation('mf-customers');
  const canLoan = useMfCan('mf.loan.manage');
  const [dlg, setDlg] = useState(false);
  return (
    <div className="space-y-4">
      {canLoan && c.status !== 'closed' ? <div className="flex justify-end print:hidden"><Button variant="primary" className="[@media(pointer:coarse)]:h-11" onClick={() => setDlg(true)}><Plus className="size-4" aria-hidden />{t('newLoan')}</Button></div> : null}
      {c.loans.length === 0 ? <Card><EmptyState icon={HandCoins} title={t('d.noLoans')} /></Card> : c.loans.map((l) => <LoanCard key={l.id} l={l} />)}
      {dlg ? <NewLoanDialog customerId={c.id} open onOpenChange={setDlg} /> : null}
    </div>
  );
}
