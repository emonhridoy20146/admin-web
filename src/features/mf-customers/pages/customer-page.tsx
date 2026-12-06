'use client';
import Link from 'next/link';
import { Suspense, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useTranslation } from 'react-i18next';
import { ArrowRightLeft, Ban, RotateCcw, SearchX } from 'lucide-react';
import { MfPage } from '@/features/mf-session';
import { useMfCan, useMfSession } from '@/shared/auth/mf-session';
import { isApiError } from '@/shared/api/problem';
import { useUrlState } from '@/shared/lib/url-state';
import { PageHeader } from '@/shared/ui/page';
import { Button } from '@/shared/ui/button';
import { EmptyState, ErrorBanner, Skeleton } from '@/shared/ui/feedback';
import { PrintButton } from '@/shared/ui/print';
import { ReasonDialog } from '@/shared/ui/reason-dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/shared/ui/primitives';
import { pickText } from '@/shared/lib/format';
import { useUi } from '@/shared/lib/ui-store';
import { Dialog } from '@/shared/ui/overlay';
import { Field, Input, Select } from '@/shared/ui/form';
import { useCustomer, useCustomerMutations, useHistory, useTimeline } from '../api/hooks';
import { useNameLookups, type MfHistoryRow, type MfTimelineRow } from '../api/detail-hooks';
import { MemberFigures, MemberStatusRow, QuickActions } from '../components/member-header';
import { OverviewTab } from '../components/overview-tab';
import { LoansTab } from '../components/loans-tab';
import { CollectionsTab } from '../components/collections-tab';
import { PromisesTab, VisitsNotesTab } from '../components/activity-tab';
import { PinTab } from '../components/pin-tab';
import { HistoryTab, TimelineTab } from '../components/timeline-tab';
import { StatementButton } from '../components/statement';

const TABS = ['overview', 'loans', 'collections', 'visits', 'promises', 'pin', 'timeline', 'history'] as const;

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
  const locale = useUi((s) => s.locale);
  const url = useUrlState();
  const id = useSearchParams().get('id');
  const q = useCustomer(id);
  const tl = useTimeline(id);
  const hist = useHistory(id);
  const m = useCustomerMutations();
  const canEdit = useMfCan('mf.customer.edit');
  const canUsers = useMfCan('mf.user.view');
  const lookups = useNameLookups(locale, canUsers);
  const [dlg, setDlg] = useState<'close' | 'reopen' | 'transfer' | null>(null);
  const c = q.data;
  const tab = (TABS as readonly string[]).includes(url.get('tab')) ? url.get('tab') : 'overview';
  if (q.error && isApiError(q.error) && q.error.status === 404) return <EmptyState icon={SearchX} title={t('d.notFound')} className="mt-16" action={<Link href="/mf/customers/" className="text-primary hover:underline">{t('back')}</Link>} />;
  if (q.error) return <ErrorBanner error={q.error} onRetry={() => q.refetch()} />;
  if (!c) return <div className="space-y-4"><Skeleton className="h-10 w-72" /><Skeleton className="h-20" /><Skeleton className="h-64" /></div>;
  const alt = locale === 'bn' ? c.name.en : c.name.bn;
  const closed = c.status === 'closed';
  return (
    <>
      <PageHeader title={pickText(c.name)} crumbs={[{ label: t('title'), href: '/mf/customers/' }, { label: c.code }]}
        actions={(
          <div className="flex flex-wrap items-center gap-2 print:hidden">
            <StatementButton c={c} />
            <PrintButton name={`${c.code} ${pickText(c.name)}`} className="[@media(pointer:coarse)]:h-11" />
            {canEdit ? (
              closed
                ? <Button variant="secondary" className="[@media(pointer:coarse)]:h-11 border-success text-success" onClick={() => setDlg('reopen')} data-testid="mf-reopen"><RotateCcw className="size-4" aria-hidden />{t('reopen')}</Button>
                : <>
                    <Button variant="secondary" className="[@media(pointer:coarse)]:h-11" onClick={() => setDlg('transfer')}><ArrowRightLeft className="size-4" aria-hidden />{t('transfer')}</Button>
                    <Button variant="destructive" className="[@media(pointer:coarse)]:h-11" onClick={() => setDlg('close')} data-testid="mf-close"><Ban className="size-4" aria-hidden />{t('close')}</Button>
                  </>
            ) : null}
          </div>
        )}>
        <div className="space-y-2">
          {alt ? <p className="text-sm text-fg-tertiary" lang={locale === 'bn' ? 'en' : 'bn'}>{alt}</p> : null}
          <MemberStatusRow c={c} />
        </div>
      </PageHeader>
      <MemberFigures c={c} className="mb-3" />
      <QuickActions c={c} onTab={(x) => url.set({ tab: x })} />
      <Tabs value={tab} onValueChange={(v) => url.set({ tab: v === 'overview' ? null : v })}>
        <TabsList className="mb-4 print:hidden">
          {TABS.map((x) => <TabsTrigger key={x} value={x}>{t(`tabs.${x}`)}</TabsTrigger>)}
        </TabsList>
        <TabsContent value="overview"><OverviewTab c={c} /></TabsContent>
        <TabsContent value="loans"><LoansTab c={c} /></TabsContent>
        <TabsContent value="collections"><CollectionsTab customerId={c.id} /></TabsContent>
        <TabsContent value="visits"><VisitsNotesTab customerId={c.id} /></TabsContent>
        <TabsContent value="promises"><PromisesTab customerId={c.id} /></TabsContent>
        <TabsContent value="pin"><PinTab c={c} history={(hist.data?.items ?? []) as unknown as MfHistoryRow[]} lookups={lookups} /></TabsContent>
        <TabsContent value="timeline"><TimelineTab customerId={c.id} timeline={(tl.data?.items ?? []) as unknown as MfTimelineRow[]} loading={tl.isLoading} /></TabsContent>
        <TabsContent value="history"><HistoryTab rows={(hist.data?.items ?? []) as unknown as MfHistoryRow[]} lookups={lookups} loading={hist.isLoading} /></TabsContent>
      </Tabs>
      <ReasonDialog open={dlg === 'close'} onOpenChange={(o) => !o && setDlg(null)} title={t('close')} description={t('d.closeBody', { name: pickText(c.name), code: c.code })} minLength={5}
        codes={CLOSE_CODES.map((x) => [x, t(`closeCodes.${x}`)] as [string, string])} destructive confirmLabel={t('close')}
        typeToConfirm={{ word: c.code, label: t('d.typeCode', { code: c.code }), mismatch: t('d.typeCodeMismatch') }}
        onSubmit={(v) => m.close.mutateAsync({ id: c.id, body: { reason: v.reason, code: v.reasonCode as (typeof CLOSE_CODES)[number] } })} />
      <ReasonDialog open={dlg === 'reopen'} onOpenChange={(o) => !o && setDlg(null)} title={t('reopen')} description={`${pickText(c.name)} · ${c.code}`} minLength={5} confirmLabel={t('reopen')} onSubmit={(v) => m.reopen.mutateAsync({ id: c.id, reason: v.reason })} />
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
