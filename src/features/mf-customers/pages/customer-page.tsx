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
import { ErrorBanner, Skeleton } from '@/shared/ui/feedback';
import { MoneyText } from '@/shared/ui/money';
import { ReasonDialog } from '@/shared/ui/reason-dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/shared/ui/primitives';
import { formatDate, formatDateTime, pickText } from '@/shared/lib/format';
import { useMfSession } from '@/shared/auth/mf-session';
import { Dialog } from '@/shared/ui/overlay';
import { Field, Input, Select } from '@/shared/ui/form';
import { useCustomer, useCustomerMutations, useHistory, useTimeline } from '../api/hooks';
import { PayBadge } from '../components/pay-badge';
import { NewLoanDialog } from '../components/new-loan-dialog';

export function CustomerPage() {
  return (
    <MfPage permission="mf.customer.view" flag="mf.module.customers">
      <Suspense fallback={<Skeleton className="h-40 w-full" />}><Inner /></Suspense>
    </MfPage>
  );
}

const CLOSE_CODES = ['entered_by_mistake', 'left_area', 'deceased', 'other'] as const;

function Inner() {
  const { t } = useTranslation('mf-customers');
  const id = useSearchParams().get('id');
  const q = useCustomer(id);
  const tl = useTimeline(id);
  const hist = useHistory(id);
  const m = useCustomerMutations();
  const canEdit = useMfCan('mf.customer.edit');
  const canLoan = useMfCan('mf.loan.manage');
  const [loanDlg, setLoanDlg] = useState(false);
  const [dlg, setDlg] = useState<'close' | 'reopen' | 'transfer' | null>(null);
  const c = q.data;
  if (q.error) return <ErrorBanner error={q.error} onRetry={() => q.refetch()} />;
  if (!c) return <Skeleton className="h-64 w-full" />;
  return (
    <>
      <PageHeader title={pickText(c.name)} crumbs={[{ label: t('title'), href: '/mf/customers/' }, { label: c.code }]}
        actions={canEdit ? (
          <div className="flex gap-2">
            {c.status === 'closed' ? <Button variant="secondary" onClick={() => setDlg('reopen')}>{t('reopen')}</Button> : <Button variant="secondary" onClick={() => setDlg('close')}>{t('close')}</Button>}
          </div>
        ) : undefined}>
        <span className="flex flex-wrap items-center gap-2"><PayBadge state={c.payState} />{c.status === 'closed' ? <Badge tone="neutral">{t('status.closed')}</Badge> : null}<span>{c.branch.code} · {c.code}</span></span>
      </PageHeader>
      <Tabs defaultValue="overview">
        <TabsList>
          {['overview', 'loans', 'timeline', 'history'].map((x) => <TabsTrigger key={x} value={x}>{t(`tabs.${x}`)}</TabsTrigger>)}
        </TabsList>
        <TabsContent value="overview">
          <DescList items={[
            { label: t('f.father'), value: c.fatherName }, { label: t('f.mother'), value: c.motherName }, { label: t('f.phone'), value: <span className="font-mono">{c.phones.map((p) => p.number).join(', ')}</span> },
            { label: t('f.address'), value: c.address.line, full: true }, { label: t('f.nid'), value: c.nid ?? (c.nidLast4 ? `•••• ${c.nidLast4}` : '—') },
            { label: t('f.guarantor'), value: `${c.guarantor.name} · ${c.guarantor.phone}`, full: true }, { label: t('f.guarantorAddress'), value: c.guarantor.address, full: true },
            { label: t('f.outstanding'), value: <MoneyText poisha={c.totals.outstandingPoisha} /> }, { label: t('f.arrears'), value: <MoneyText poisha={c.totals.arrearsPoisha} /> },
          ]} />
          {canEdit ? <div className="mt-3"><Button size="sm" variant="secondary" onClick={() => setDlg('transfer')}>{t('transfer')}</Button></div> : null}
        </TabsContent>
        <TabsContent value="loans">
          <Section>
            <ul className="divide-y divide-line rounded-md border border-line bg-surface">
              {c.loans.map((l) => (
                <li key={l.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                  <div><Link className="font-mono text-primary hover:underline" href={`/mf/loans/view/?id=${l.id}`}>{l.loanNo}</Link><div className="text-xs text-fg-tertiary">{t('maturity')}: {formatDate(l.maturityDate)}</div></div>
                  <div className="flex items-center gap-3">{l.maturedUnpaid ? <Badge tone="danger">{t('pay.bad')}</Badge> : null}<Badge>{t(`loanStatus.${l.status}`, { defaultValue: l.status })}</Badge><MoneyText poisha={l.outstandingPoisha} /></div>
                </li>
              ))}
            </ul>
          </Section>
          {canLoan && c.status !== 'closed' ? <div className="mt-3"><Button size="sm" variant="secondary" onClick={() => setLoanDlg(true)}>{t('newLoan')}</Button></div> : null}
          {loanDlg ? <NewLoanDialog customerId={c.id} open onOpenChange={setLoanDlg} /> : null}
        </TabsContent>
        <TabsContent value="timeline">
          <ul className="divide-y divide-line rounded-md border border-line bg-surface">
            {(tl.data?.items ?? []).map((e) => <li key={`${e.kind}-${e.ref}`} className="flex justify-between gap-2 px-4 py-2 text-sm"><span>{t(`kind.${e.kind}`, { defaultValue: e.kind })} · <span className="text-fg-tertiary">{e.summary}</span></span><span className="text-fg-tertiary">{formatDateTime(e.at)}</span></li>)}
          </ul>
        </TabsContent>
        <TabsContent value="history">
          <ul className="divide-y divide-line rounded-md border border-line bg-surface">
            {(hist.data?.items ?? []).map((e) => <li key={e.id} className="flex justify-between gap-2 px-4 py-2 text-sm"><span className="font-mono text-xs">{e.action}</span><span className="text-fg-tertiary">{formatDateTime(e.at)}</span></li>)}
          </ul>
        </TabsContent>
      </Tabs>
      <ReasonDialog open={dlg === 'close'} onOpenChange={(o) => !o && setDlg(null)} title={t('close')} description={`${pickText(c.name)} · ${c.code}`} codes={CLOSE_CODES.map((x) => [x, t(`closeCodes.${x}`)] as [string, string])} destructive confirmLabel={t('close')} onSubmit={(v) => m.close.mutateAsync({ id: c.id, body: { reason: v.reason, code: v.reasonCode as (typeof CLOSE_CODES)[number] } })} />
      <ReasonDialog open={dlg === 'reopen'} onOpenChange={(o) => !o && setDlg(null)} title={t('reopen')} description={`${pickText(c.name)} · ${c.code}`} confirmLabel={t('reopen')} onSubmit={(v) => m.reopen.mutateAsync({ id: c.id, reason: v.reason })} />
      {dlg === 'transfer' ? <TransferDialog customerId={c.id} fromBranchId={c.branch.id} label={`${pickText(c.name)} · ${c.code}`} onClose={() => setDlg(null)} /> : null}
    </>
  );
}

function TransferDialog({ customerId, fromBranchId, label, onClose }: { customerId: string; fromBranchId: string; label: string; onClose: () => void }) {
  const { t } = useTranslation('mf-customers');
  const branches = (useMfSession((s) => s.me?.branches) ?? []).filter((b) => b.id !== fromBranchId);
  const m = useCustomerMutations();
  const [to, setTo] = useState('');
  const [reason, setReason] = useState('');
  const [error, setError] = useState<unknown>(null);
  const ok = !!to && reason.trim().length >= 5;
  return (
    <Dialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={t('transfer')}
      description={label}
      footer={<><Button variant="secondary" onClick={onClose}>{t('cancel')}</Button><Button disabled={!ok} loading={m.transfer.isPending} onClick={() => m.transfer.mutateAsync({ id: customerId, body: { toBranchId: to, reason: reason.trim() } }).then(onClose, setError)}>{t('transfer')}</Button></>}
    >
      <div className="space-y-3">
        {error ? <ErrorBanner error={error} /> : null}
        <Field label={t('transferTo')} required>{(id) => <Select id={id} value={to} onChange={(e) => setTo(e.target.value)}><option value="">—</option>{branches.map((b) => <option key={b.id} value={b.id}>{b.code} · {pickText(b.name)}</option>)}</Select>}</Field>
        <Field label={t('reason')} required>{(id) => <Input id={id} value={reason} onChange={(e) => setReason(e.target.value)} />}</Field>
      </div>
    </Dialog>
  );
}
