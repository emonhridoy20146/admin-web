'use client';
import Link from 'next/link';
import { CircleCheck, FilePlus2, List, UserRoundCheck } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { formatMoney, formatNumber, pickText } from '@/shared/lib/format';
import { Button } from '@/shared/ui/button';
import { Notice, Row } from './wizard-ui';
import type { MfCustomer } from '../api/hooks';
import { samityLabel, samityOf } from '../api/samity';
import { buildSchedule, type NewCustomerForm } from '../model/new-customer';

export interface Created { c: MfCustomer & { warnings?: { code: string; customers: unknown[] }[] }; f: NewCustomerForm; branchName: string; samityText: string }

/** After the save: green check, the new member code and name, a receipt of what was created, and what to do next. */
export function SuccessPanel({ done, onAnother }: { done: Created; onAnother: () => void }) {
  const { t } = useTranslation('mf-customers');
  const { c, f } = done;
  const name = pickText(c.name) || f.nameBn;
  const loan = c.loans?.[0];
  const sch = buildSchedule(f);
  const warn = c.warnings?.find((w) => w.code === 'PHONE_IN_USE');
  const recPoisha = loan?.openingReceivablePoisha;
  return (
    <div className="mx-auto max-w-2xl space-y-4" data-testid="new-customer-success">
      <section className="rounded-md border border-success/30 bg-surface p-6 text-center shadow-e1 sm:p-8">
        <span className="mx-auto grid size-16 place-items-center rounded-full bg-success-bg text-success"><CircleCheck className="size-9" aria-hidden /></span>
        <h2 className="mt-4 text-xl font-semibold text-fg" role="status" tabIndex={-1} id="new-customer-done">{t('wiz.ok.title')}</h2>
        <p className="mt-1 text-base text-fg-secondary">{t('wiz.ok.sub', { name, branch: done.branchName })}</p>
        <p className="mt-5 text-sm text-fg-tertiary">{t('wiz.ok.code')}</p>
        <p className="mt-1 inline-block rounded-md bg-success-bg px-4 py-1.5 font-mono text-2xl font-semibold tabular text-success" data-testid="new-customer-code">{c.code}</p>
      </section>
      <section className="rounded-md border border-line bg-surface shadow-e1">
        <h3 className="border-b border-line px-5 py-3 text-md font-semibold text-fg">{t('wiz.ok.receipt')}</h3>
        <dl className="grid grid-cols-1 gap-x-6 gap-y-3 p-5 sm:grid-cols-2">
          <Row label={t('wiz.ok.member')}>{name}</Row>
          <Row label={t('f.branch')}>{done.branchName}</Row>
          <Row label={t('samity.label')} none={t('wiz.review.none')}>{samityLabel(samityOf(c)) || done.samityText}</Row>
          <Row label={t('wiz.ok.guarantor')} none={t('wiz.review.none')}>{f.gName}</Row>
          <Row label={t('wiz.ok.loanNo')} mono>{loan?.loanNo ?? t('wiz.ok.pending')}</Row>
          <Row label={t('f.bookNo')} mono>{loan?.bookLoanNo ?? f.bookLoanNo.trim()}</Row>
          <Row label={t('wiz.ok.receivable')}>{typeof recPoisha === 'number' ? <span className="font-semibold tabular">{formatMoney(recPoisha)}</span> : ''}</Row>
          <Row label={t('wiz.ok.plan')}>{sch && sch.count ? t('wiz.ok.planValue', { n: formatNumber(sch.count), amount: formatMoney(sch.instalmentPoisha), freq: t(`freq.${f.frequency}`) }) : t('wiz.ok.noPlan')}</Row>
        </dl>
      </section>
      {warn ? <Notice tone="warning" role="status" title={t('wiz.ok.warnPhone', { n: warn.customers.length })} /> : null}
      <div className="flex flex-col gap-2 sm:flex-row sm:justify-center">
        <Link href={`/mf/customers/view/?id=${c.id}`} className="inline-flex h-11 items-center justify-center gap-2 rounded-md bg-primary px-5 text-base font-medium text-primary-fg hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"><UserRoundCheck className="size-4" aria-hidden />{t('wiz.ok.open')}</Link>
        <Button size="lg" onClick={onAnother}><FilePlus2 className="size-4" aria-hidden />{t('wiz.ok.another')}</Button>
        <Link href="/mf/customers/" className="inline-flex h-11 items-center justify-center gap-2 rounded-md border border-line-strong bg-surface px-5 text-base font-medium text-fg hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"><List className="size-4" aria-hidden />{t('wiz.ok.list')}</Link>
      </div>
    </div>
  );
}
