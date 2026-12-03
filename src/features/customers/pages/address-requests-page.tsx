'use client';
import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Check, MapPinHouse, TriangleAlert, X } from 'lucide-react';
import { useCan } from '@/shared/auth/session';
import { useUi } from '@/shared/lib/ui-store';
import { formatDateTime, formatRelative, pickText } from '@/shared/lib/format';
import { oneOf, useUrlState } from '@/shared/lib/url-state';
import { pageCountOf, parsePage } from '@/shared/lib/pages';
import { PageHeader } from '@/shared/ui/page';
import { DataTable, type Column } from '@/shared/ui/data-table';
import { EmptyState, ErrorBanner } from '@/shared/ui/feedback';
import { Segmented } from '@/shared/ui/primitives';
import { Badge, StatusBadge } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';
import { Dialog } from '@/shared/ui/overlay';
import { ReasonDialog } from '@/shared/ui/reason-dialog';
import { useAddressRequests, useDecideAddressRequest } from '../api/secondary-address';
import { useAddressErrorText } from '../components/customer-addresses';
import { REASON_MIN, REQUEST_STATUSES, changeStatusKey, personLine, sortRequests, textLangOf, type SecondaryAddressRequestItem } from '../model/secondary-address';

/** Rows per page (the server sends up to 200, newest first). */
export const ADDRESS_REQUEST_PAGE = 50;

/**
 * FR-W-085 (contract 1.65.0, FR-CUS-025): staff requests to change or remove a customer's secondary address, in the
 * header's branch scope. Approve asks to confirm; Reject asks for a reason (the requester sees it). Not optimistic.
 * Lives at `/address-requests` because hosts rewrite `/customers/<anything>/` to the customer page (ADR-W02, ADR-W41).
 */
export function AddressRequestsPage() {
  const { t } = useTranslation('customers');
  const locale = useUi((s) => s.locale);
  useUi((s) => s.bnDigits);
  const url = useUrlState();
  const status = oneOf(url.get('status'), REQUEST_STATUSES, 'pending');
  const allowed = useCan('customer.address.approve');
  const q = useAddressRequests(status, allowed);
  const decide = useDecideAddressRequest();
  const errorText = useAddressErrorText();
  const [approve, setApprove] = useState<SecondaryAddressRequestItem | null>(null);
  const [reject, setReject] = useState<SecondaryAddressRequestItem | null>(null);

  const all = useMemo(() => sortRequests(q.data ?? []), [q.data]);
  const pages = pageCountOf(all.length, ADDRESS_REQUEST_PAGE);
  const page = Math.min(parsePage(url.get('page')), pages);
  const rows = all.slice((page - 1) * ADDRESS_REQUEST_PAGE, page * ADDRESS_REQUEST_PAGE);
  const goPage = (n: number) => url.set({ page: n > 1 ? String(n) : null }, { push: true });
  const nameOf = (r: SecondaryAddressRequestItem | null) => (r ? pickText(r.customer.name, locale) || r.customer.code : '');
  const pending = status === 'pending';

  const columns: Column<SecondaryAddressRequestItem>[] = [
    {
      id: 'customer', header: t('addr.req.col.customer'), priority: 1, mobile: 'title',
      cell: (r) => (
        <span className="block min-w-0">
          <Link href={`/customers/${r.customer.id}/`} className="block truncate font-medium text-fg hover:text-primary hover:underline" lang={locale} onClick={(e) => e.stopPropagation()}>{nameOf(r)}</Link>
          <span className="block font-mono text-xs text-fg-tertiary">{r.customer.code}</span>
        </span>
      ),
    },
    {
      id: 'change', header: t('addr.req.col.change'), priority: 1, mobile: 'meta',
      cell: (r) => (
        <span className="block max-w-[280px] whitespace-normal">
          {r.kind === 'remove' ? (
            <span className="font-medium text-danger">{t('addr.req.changeRemove')}</span>
          ) : (
            <span className="font-medium text-fg" lang={textLangOf(r.text)}>{r.text}</span>
          )}
          {r.offlineConflict && <Badge tone="warning" icon={TriangleAlert} className="mt-1 flex w-fit" testId="offline-conflict">{t('addr.req.conflict')}</Badge>}
        </span>
      ),
    },
    {
      id: 'current', header: t('addr.req.col.current'), priority: 2, mobile: 'meta',
      cell: (r) => (r.customer.secondaryAddress ? <span className="block max-w-[240px] whitespace-normal text-fg-secondary" lang={textLangOf(r.customer.secondaryAddress)}>{r.customer.secondaryAddress}</span> : <span className="text-fg-tertiary">—</span>),
    },
    {
      id: 'erp', header: t('addr.req.col.erp'), priority: 3,
      cell: (r) => (r.customer.address ? <span className="block max-w-[240px] whitespace-normal text-fg-tertiary" lang={textLangOf(r.customer.address)}>{r.customer.address}</span> : <span className="text-fg-tertiary">—</span>),
    },
    {
      // on a card (< 640 px) below the three meta lines, with its own label
      id: 'reason', header: t('addr.req.col.reason'), priority: 2, mobile: 'badges',
      cell: (r) => (
        <span className="block max-w-[220px] whitespace-normal text-sm text-fg-secondary">
          <span className="text-fg-tertiary sm:hidden">{t('addr.req.col.reason')}: </span>
          {r.reason ? <span lang={textLangOf(r.reason)}>{r.reason}</span> : <span className="text-fg-tertiary">—</span>}
        </span>
      ),
    },
    {
      id: 'by', header: t('addr.req.col.by'), priority: 2, mobile: 'meta',
      cell: (r) => (
        <span className="block">
          <span className="block text-fg">{personLine(r.requestedBy)}</span>
          <span className="tabular block text-xs text-fg-tertiary" title={formatDateTime(r.requestedAt)}>{formatRelative(r.requestedAt)}</span>
        </span>
      ),
    },
    ...(!pending
      ? [{
          id: 'status', header: t('addr.req.col.status'), priority: 1, mobile: 'badges',
          cell: (r: SecondaryAddressRequestItem) => (
            <span className="block whitespace-normal">
              <StatusBadge status={changeStatusKey(r.status)} />
              {r.decidedBy && r.decidedAt && <span className="block text-xs text-fg-tertiary">{t('addr.req.decided', { who: personLine(r.decidedBy), when: formatDateTime(r.decidedAt) })}</span>}
              {r.decisionReason && <span className="block text-xs text-fg-secondary" lang={textLangOf(r.decisionReason)}>{r.decisionReason}</span>}
            </span>
          ),
        } satisfies Column<SecondaryAddressRequestItem>]
      : [{
          id: 'actions', header: t('addr.req.col.actions'), priority: 1, align: 'end', mobile: 'amount', hideable: false,
          cell: (r: SecondaryAddressRequestItem) => (
            <span className="flex justify-end gap-2">
              <Button size="sm" className="max-sm:h-11 [@media(pointer:coarse)]:h-11" aria-label={t('addr.req.rejectFor', { name: nameOf(r) })} onClick={() => setReject(r)}>
                <X className="size-4" aria-hidden />
                {t('addr.req.reject')}
              </Button>
              <Button size="sm" variant="primary" className="max-sm:h-11 [@media(pointer:coarse)]:h-11" aria-label={t('addr.req.approveFor', { name: nameOf(r) })} onClick={() => (decide.reset(), setApprove(r))}>
                <Check className="size-4" aria-hidden />
                {t('addr.req.approve')}
              </Button>
            </span>
          ),
        } satisfies Column<SecondaryAddressRequestItem>]),
  ];

  return (
    <>
      <PageHeader title={t('addr.req.title')}>
        <span>{t('addr.req.subtitle')}</span>
      </PageHeader>
      <Segmented
        className="mb-4"
        label={t('addr.req.status')}
        value={status}
        onChange={(v) => url.set({ status: v === 'pending' ? null : v, page: null })}
        options={REQUEST_STATUSES.map((s) => ({ value: s, label: t(`addr.req.tab.${s}`), count: s === status && q.data ? q.data.length : undefined }))}
      />
      <DataTable
        tableId="address-requests"
        caption={t('addr.req.title')}
        columns={columns}
        rows={q.isLoading ? undefined : rows}
        rowKey={(r) => r.id}
        loading={q.isLoading}
        error={q.error}
        onRetry={() => q.refetch()}
        empty={<EmptyState icon={MapPinHouse} title={t(pending ? 'addr.req.emptyPending' : 'addr.req.empty')} body={pending ? t('addr.req.emptyBody') : undefined} />}
        pager={
          all.length > ADDRESS_REQUEST_PAGE
            ? { page, hasPrev: page > 1, hasNext: page < pages, onPrev: () => goPage(page - 1), onNext: () => goPage(page + 1), onPage: goPage, pageCount: pages, pageSize: ADDRESS_REQUEST_PAGE, pageSizes: [ADDRESS_REQUEST_PAGE], onPageSize: () => undefined, total: all.length, rowsOnPage: rows.length }
            : undefined
        }
      />

      <Dialog
        open={!!approve}
        onOpenChange={(o) => !o && !decide.isPending && setApprove(null)}
        title={t('addr.req.approveTitle')}
        description={approve ? (approve.kind === 'remove' ? t('addr.req.approveRemove', { name: nameOf(approve) }) : t('addr.req.approveEdit', { name: nameOf(approve), text: approve.text ?? '' })) : undefined}
        footer={
          <>
            <Button onClick={() => setApprove(null)} disabled={decide.isPending}>{t('addr.req.back')}</Button>
            <Button
              variant="primary"
              loading={decide.isPending}
              onClick={() => decide.mutate({ id: approve!.id, decision: 'approve' }, { onSuccess: () => (toast.success(t('addr.req.approved')), setApprove(null)) })}
            >
              {t('addr.req.approve')}
            </Button>
          </>
        }
      >
        {decide.error ? <ErrorBanner error={decide.error} message={errorText(decide.error) ?? undefined} /> : null}
      </Dialog>
      <ReasonDialog
        open={!!reject}
        onOpenChange={(o) => !o && setReject(null)}
        title={t('addr.req.rejectTitle')}
        description={reject ? t('addr.req.rejectDesc', { name: nameOf(reject), who: personLine(reject.requestedBy) }) : undefined}
        minLength={REASON_MIN}
        destructive
        confirmLabel={t('addr.req.reject')}
        errorText={errorText}
        onSubmit={async ({ reason }) => {
          await decide.mutateAsync({ id: reject!.id, decision: 'reject', reason });
          toast.success(t('addr.req.rejected'));
        }}
      />
    </>
  );
}
