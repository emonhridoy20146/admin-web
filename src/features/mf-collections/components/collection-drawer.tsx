'use client';
import Link from 'next/link';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Ban, GitMerge, MapPin, MapPinOff } from 'lucide-react';
import { cn } from '@/shared/lib/cn';
import { useUi } from '@/shared/lib/ui-store';
import { useMfCan } from '@/shared/auth/mf-session';
import { formatDate, formatDateTime, formatMoney, pickText } from '@/shared/lib/format';
import { Drawer } from '@/shared/ui/overlay';
import { DescList } from '@/shared/ui/page';
import { Badge } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';
import { ErrorBanner, Skeleton } from '@/shared/ui/feedback';
import { MoneyText } from '@/shared/ui/money';
import { ReasonDialog } from '@/shared/ui/reason-dialog';
import { useCollection, useCollectionMutations, useLoanNo, type Member } from '../api/hooks';
import { METHOD_COLOR, type Row, type RowDetail } from '../model/collections';

/** Receipt drawer: who, what, when, the flags and the actions this user may take (void, resolve). Money actions are not optimistic. */
export function CollectionDrawer({ id, listRow, member, onClose }: { id: string | null; listRow?: Row; member?: Member; onClose: () => void }) {
  const { t } = useTranslation('mf-collections');
  const { t: tc } = useTranslation();
  const locale = useUi((s) => s.locale);
  const canVoid = useMfCan('mf.collection.void');
  const canResolve = useMfCan('mf.collection.resolve');
  const q = useCollection(id);
  const m = useCollectionMutations();
  const [voiding, setVoiding] = useState(false);
  const c: RowDetail | undefined = q.data ?? listRow;
  const loan = useLoanNo(c?.loanId || undefined);
  const memberName = pickText(c?.customer?.name ?? member?.name, locale);
  const memberCode = c?.customer?.code ?? member?.code;
  const status = c?.status as string | undefined;
  const geo = c?.geo;
  return (
    <>
      <Drawer
        open={!!id}
        onOpenChange={(o) => !o && onClose()}
        title={c ? <span className="font-mono">{c.receiptNo}</span> : <Skeleton className="h-5 w-48" />}
        subtitle={c ? memberName || undefined : undefined}
        headerExtra={c ? (
          <div className="flex flex-wrap gap-1.5">
            <Badge tone={c.counted ? 'success' : status === 'conflict' ? 'danger' : 'neutral'}>{t(`s.${status}`, { defaultValue: status })}</Badge>
            {c.flags.map((f) => <Badge key={f} tone="warning">{t(`flag.${f}`, { defaultValue: f })}</Badge>)}
          </div>
        ) : null}
        footer={c ? (
          <>
            {c.customerId ? <Link href={`/mf/customers/view/?id=${c.customerId}`} className="inline-flex h-10 items-center gap-2 rounded-sm border border-line-strong px-4 text-base font-medium hover:bg-surface-hover">{t('drawer.openMember')}</Link> : null}
            {canResolve && status === 'conflict' ? <Link href="/mf/collections/conflicts/" className="inline-flex h-10 items-center gap-2 rounded-sm border border-line-strong px-4 text-base font-medium hover:bg-surface-hover"><GitMerge className="size-4 text-danger" aria-hidden />{t('drawer.resolve')}</Link> : null}
            {canVoid && c.counted ? <Button variant="destructive" onClick={() => setVoiding(true)}><Ban className="size-4" aria-hidden />{t('void')}</Button> : null}
          </>
        ) : null}
      >
        <div className="space-y-5">
          {q.error && !listRow ? <ErrorBanner error={q.error} onRetry={() => q.refetch()} message={t('loadFailed')} /> : null}
          {!c ? <Skeleton className="h-40" /> : (
            <>
              <div className="rounded-md border border-line bg-surface-subtle p-4">
                <div className="text-sm text-fg-tertiary">{t('drawer.amount')}</div>
                <MoneyText poisha={c.amountPoisha} className="text-3xl font-semibold" />
                <div className="mt-1 flex items-center gap-1.5 text-sm text-fg-secondary">
                  <span className={cn('size-2 rounded-full', METHOD_COLOR[c.method] ?? 'bg-pay-other')} aria-hidden />
                  {tc(`method.${c.method}`, { defaultValue: c.method })}
                  <span aria-hidden>·</span>
                  {c.counted ? t('drawer.counted') : t('drawer.notCounted')}
                </div>
              </div>
              {c.conflictCode ? (
                <div className="rounded-md border border-danger/30 bg-danger-bg px-4 py-3 text-sm">
                  <div className="font-semibold text-danger">{t('drawer.conflict')} · {t(`code.${c.conflictCode}`, { defaultValue: c.conflictCode })}</div>
                </div>
              ) : null}
              {c.resolution ? (
                <div className="rounded-md border border-line px-4 py-3 text-sm">
                  <div className="font-semibold">{t('drawer.resolution')} · {t(`action.${c.resolution.action}`, { defaultValue: c.resolution.action })}</div>
                  {c.resolution.note ? <p className="mt-1 text-fg-secondary">{c.resolution.note}</p> : null}
                  <p className="mt-1 text-xs text-fg-tertiary">{t('drawer.by', { name: pickText(c.resolution.by?.name, locale) || '—', date: formatDateTime(c.resolution.at) })}</p>
                </div>
              ) : null}
              {c.void ? (
                <div className="rounded-md border border-line px-4 py-3 text-sm" data-testid="voided-block">
                  <div className="font-semibold">{t('drawer.voidedBlock')}</div>
                  <p className="mt-1 text-fg-secondary">{c.void.reason}</p>
                  <p className="mt-1 text-xs text-fg-tertiary">{t('drawer.by', { name: pickText(c.void.by?.name, locale) || '—', date: formatDateTime(c.void.at) })}</p>
                </div>
              ) : null}
              <DescList
                items={[
                  { label: t('drawer.member'), value: c.customerId ? <Link href={`/mf/customers/view/?id=${c.customerId}`} className="text-primary hover:underline" lang={locale}>{memberName || '—'}</Link> : '—' },
                  { label: t('drawer.memberCode'), value: <span className="font-mono text-sm">{memberCode ?? '—'}</span> },
                  { label: t('drawer.loan'), value: <span className="font-mono text-sm">{loan.data?.loanNo ?? '—'}</span> },
                  { label: t('drawer.collector'), value: <span lang={locale}>{pickText(c.collector.name, locale) || '—'}{c.collector.employeeCode ? <span className="ms-1 font-mono text-xs text-fg-tertiary">{c.collector.employeeCode}</span> : null}</span> },
                  { label: t('drawer.recorded'), value: formatDateTime(c.recordedAt) },
                  { label: t('drawer.received'), value: c.receivedAt ? formatDateTime(c.receivedAt) : '—' },
                  { label: t('drawer.businessDate'), value: formatDate(c.businessDate, { withYear: true }) },
                  { label: t('drawer.physicalReceipt'), value: <span className="font-mono text-sm">{c.physicalReceiptNo ?? '—'}</span> },
                  { label: t('drawer.txn'), value: <span className="font-mono text-sm">{c.transactionRef ?? '—'}</span> },
                  { label: t('drawer.payer'), value: c.payerName ?? '—' },
                  { label: t('drawer.outstandingAfter'), value: c.outstandingAfterPoisha != null ? <MoneyText poisha={c.outstandingAfterPoisha} /> : '—' },
                  { label: t('drawer.location'), value: geo ? <span className="inline-flex items-center gap-1"><MapPin className="size-3.5" aria-hidden />{t('drawer.located')}</span> : <span className="inline-flex items-center gap-1 text-warning"><MapPinOff className="size-3.5" aria-hidden />{t('drawer.notLocated')}</span> },
                  ...(c.note ? [{ label: t('drawer.note'), value: c.note, full: true }] : []),
                ]}
              />
            </>
          )}
        </div>
      </Drawer>
      {c ? (
        <ReasonDialog
          open={voiding}
          onOpenChange={setVoiding}
          title={t('voidTitle')}
          description={`${c.receiptNo} · ${formatMoney(c.amountPoisha)}`}
          destructive
          confirmLabel={t('void')}
          minLength={5}
          onSubmit={async (v) => { await m.void.mutateAsync({ id: c.id, reason: v.reason }); toast.success(t('voided')); void q.refetch(); }}
        />
      ) : null}
    </>
  );
}
