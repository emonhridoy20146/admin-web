'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ArrowRight, HeartHandshake, Plus } from 'lucide-react';
import { useCan } from '@/shared/auth/session';
import { useUi } from '@/shared/lib/ui-store';
import { formatDate, formatMoney, formatNumber, pickText } from '@/shared/lib/format';
import { oneOf, useUrlState } from '@/shared/lib/url-state';
import { parsePage, pageCountOf } from '@/shared/lib/pages';
import { DataTable, type Column } from '@/shared/ui/data-table';
import { EmptyState } from '@/shared/ui/feedback';
import { Badge, PromiseMark } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';
import { Drawer } from '@/shared/ui/overlay';
import { DescList } from '@/shared/ui/page';
import { BROKEN_PAGE_SIZE, BROKEN_PAGE_SIZES, customerPromisesQuery, useBrokenCustomers, useCustomerPromises, type BrokenCustomer } from '../api/promises';
import { brokenRow } from '../model/cycle';
import { chainOf } from '../model/promise';
import { CreatePromiseDialog, type FollowUpOf } from './create-promise-dialog';
import { PromiseChain, PROMISE_TONE } from './promise-chain';

/**
 * FR-W-077 (contract 1.54.0, FR-PRM-007; owner request 2026-11-30): the broken-promise list. Customers whose latest
 * promise broke with nothing paid, or was partly kept ("আংশিক") with the rest unpaid, from any month until they pay or
 * make a new promise; newest break first. Each row: the marker (red broken ×N / orange partly kept), when it broke and
 * how many days ago, who took the promise, paid of promised, and "Follow up" (a new promise that follows the broken
 * one; promise.create). A row opens the customer's promise chain.
 */
export function BrokenList() {
  const { t } = useTranslation('promises');
  const locale = useUi((s) => s.locale);
  useUi((s) => s.bnDigits);
  const canManage = useCan('promise.create');
  const url = useUrlState();
  const qc = useQueryClient();
  const page = parsePage(url.get('page'));
  const size = Number(oneOf(url.get('size'), BROKEN_PAGE_SIZES.map(String), String(BROKEN_PAGE_SIZE)));
  const q = useBrokenCustomers(page, size);
  const total = q.data?.total;
  const openId = url.get('customer') || null;
  const open = q.data?.items.find((c) => c.id === openId) ?? null;
  const chainData = useCustomerPromises(openId);
  const openRow = brokenRow(open?.promiseCycle);
  const chain = openRow?.latestId ? chainOf(openRow.latestId, chainData.data ?? []) : [];
  const [follow, setFollow] = useState<FollowUpOf | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  // the follow-up carries the broken promise's attempt number and plan, so its chain is read first
  const startFollowUp = async (c: BrokenCustomer) => {
    const r = brokenRow(c.promiseCycle);
    if (!r?.latestId || !c.id) return;
    setBusy(c.id);
    try {
      const all = await qc.fetchQuery(customerPromisesQuery(c.id));
      const p = all.find((x) => x.id === r.latestId);
      const latest = c.promiseCycle!.latest!;
      setFollow({ id: r.latestId, customerId: c.id, customerName: pickText(c.name, locale), promisedDate: latest.promisedDate, promisedAmountPoisha: latest.promisedAmountPoisha, paidTowardsPoisha: latest.paidTowardsPoisha, attempt: p?.attempt, erpPlanId: p?.erpPlanId });
    } catch {
      toast.error(t('broken.loadFailed'));
    } finally {
      setBusy(null);
    }
  };

  const columns: Column<BrokenCustomer>[] = [
    {
      id: 'customer',
      header: t('col.customer'),
      priority: 1,
      mobile: 'title',
      cell: (c) => (
        <span className="block min-w-0">
          <span className="block max-w-[240px] truncate font-medium text-fg" lang={locale}>{pickText(c.name, locale)}</span>
          <span className="block font-mono text-xs text-fg-tertiary">{c.code}</span>
        </span>
      ),
    },
    { id: 'state', header: t('col.status'), priority: 1, mobile: 'badges', cell: (c) => <PromiseMark of={c.promiseCycle} /> },
    {
      id: 'broke',
      header: t('broken.col.broke'),
      priority: 2,
      mobile: 'meta',
      cell: (c) => {
        const r = brokenRow(c.promiseCycle);
        return r?.brokenDate ? (
          <span className="inline-flex flex-col">
            <span className="tabular">{formatDate(r.brokenDate, { withYear: false })}</span>
            {r.days != null && <span className="text-xs text-fg-tertiary">{t('broken.daysAgo', { n: formatNumber(r.days) })}</span>}
          </span>
        ) : (
          <span className="text-fg-tertiary">—</span>
        );
      },
    },
    {
      id: 'breaks',
      header: t('broken.col.breaks'),
      align: 'end',
      priority: 3,
      cell: (c) => {
        const r = brokenRow(c.promiseCycle);
        return <span className={r && r.breaks > 1 ? 'tabular font-semibold text-danger' : 'tabular text-fg-secondary'}>{t('broken.times', { n: formatNumber(r?.breaks ?? 1) })}</span>;
      },
    },
    { id: 'by', header: t('col.madeBy'), priority: 2, mobile: 'meta', cell: (c) => brokenRow(c.promiseCycle)?.byName ?? <span className="text-fg-tertiary">—</span> },
    {
      id: 'amount',
      header: t('broken.col.paid'),
      align: 'end',
      priority: 1,
      mobile: 'amount',
      cell: (c) => {
        const r = brokenRow(c.promiseCycle);
        if (!r) return null;
        return (
          <span className="inline-flex flex-col items-end">
            <span className="tabular text-sm">
              <span className={r.paidPoisha > 0 ? 'font-medium text-st-bad-suggested' : 'text-fg-secondary'}>{formatMoney(r.paidPoisha)}</span>
              <span className="text-fg-tertiary"> / </span>
              <span className="font-medium text-fg">{formatMoney(r.promisedPoisha)}</span>
            </span>
            <span className="mt-1 h-1 w-20 overflow-hidden rounded-full bg-surface-hover" aria-hidden>
              <span className="block h-full rounded-full bg-st-bad-suggested" style={{ width: `${r.paidShare * 100}%` }} />
            </span>
          </span>
        );
      },
    },
    {
      id: 'action',
      header: t('broken.col.action'),
      priority: 1,
      mobile: 'meta',
      cell: (c) =>
        canManage ? (
          <Button
            size="sm"
            variant="subtle"
            onClick={(e) => {
              e.stopPropagation();
              void startFollowUp(c);
            }}
            disabled={busy === c.id}
            aria-label={t('broken.followUpFor', { name: pickText(c.name, locale) })}
            data-testid="broken-follow-up"
          >
            <Plus className="size-3.5" aria-hidden />
            {t('broken.followUp')}
          </Button>
        ) : null,
    },
  ];

  return (
    <>
      <p className="mb-3 text-sm text-fg-secondary">{t('broken.hint')}</p>
      <DataTable
        tableId="promises-broken"
        caption={t('tabs.broken')}
        columns={columns}
        rows={q.data?.items}
        rowKey={(c) => c.id!}
        loading={q.isLoading}
        error={q.error}
        onRetry={() => q.refetch()}
        onRowClick={(c) => url.set({ customer: c.id ?? null }, { push: true })}
        activeRowKey={openId}
        empty={<EmptyState icon={HeartHandshake} title={t('broken.empty')} body={t('broken.emptyBody')} />}
        pager={{
          page,
          hasPrev: page > 1,
          hasNext: !!q.data?.hasNext,
          onPrev: () => url.set({ page: page > 2 ? String(page - 1) : null }),
          onNext: () => url.set({ page: String(page + 1) }),
          onPage: (n) => url.set({ page: n > 1 ? String(n) : null }),
          pageCount: total != null ? pageCountOf(total, size) : undefined,
          pageSize: size,
          pageSizes: [...BROKEN_PAGE_SIZES],
          onPageSize: (n) => url.set({ size: n === BROKEN_PAGE_SIZE ? null : String(n), page: null }),
          total,
          rowsOnPage: q.isPlaceholderData ? undefined : q.data?.items.length,
          busy: q.isFetching && q.isPlaceholderData,
        }}
      />

      <Drawer
        open={!!open}
        onOpenChange={(o) => !o && url.set({ customer: null })}
        title={open ? <span lang={locale}>{pickText(open.name, locale)}</span> : ''}
        subtitle={open?.code}
        headerExtra={open ? <PromiseMark of={open.promiseCycle} /> : undefined}
        footer={
          open ? (
            <>
              {canManage && openRow && (
                <Button variant="primary" onClick={() => void startFollowUp(open)} disabled={busy === open.id}>
                  <Plus className="size-4" aria-hidden />
                  {t('followUp.action')}
                </Button>
              )}
              <Link href={`/customers/${open.id}/?tab=promises`} className="ms-auto inline-flex h-10 items-center gap-1.5 rounded-sm px-3 text-sm font-medium text-primary hover:bg-surface-hover">
                {t('broken.openHistory')}
                <ArrowRight className="size-4 rtl:rotate-180" aria-hidden />
              </Link>
            </>
          ) : undefined
        }
      >
        {open && openRow && (
          <div className="space-y-5">
            <DescList
              items={[
                { label: t('broken.col.broke'), value: openRow.brokenDate ? `${formatDate(openRow.brokenDate)}${openRow.days != null ? ` · ${t('broken.daysAgo', { n: formatNumber(openRow.days) })}` : ''}` : '—' },
                { label: t('broken.col.breaks'), value: t('broken.times', { n: formatNumber(openRow.breaks) }) },
                { label: t('col.madeBy'), value: openRow.byName ?? '—' },
                { label: t('broken.col.paid'), value: t('history.paidOfTotal', { paid: formatMoney(openRow.paidPoisha), total: formatMoney(openRow.promisedPoisha) }) },
                { label: t('col.owner'), value: open.assignee?.name ?? '—' },
              ]}
            />
            {chain.length > 0 && (
              <section>
                <h3 className="mb-2 text-sm font-semibold text-fg-secondary">{t('chain.title')}</h3>
                <PromiseChain chain={chain} currentId={openRow.latestId} hrefOf={(p) => `/promises/?tab=all&range=all&drawer=${p.id}`} />
              </section>
            )}
            {chain.length === 0 && open.promiseCycle?.latest && (
              <Badge tone={PROMISE_TONE[open.promiseCycle.latest.status] ?? 'neutral'}>{t(`status.${open.promiseCycle.latest.status}`)}</Badge>
            )}
          </div>
        )}
      </Drawer>

      <CreatePromiseDialog
        open={!!follow}
        onOpenChange={(o) => !o && setFollow(null)}
        followUp={follow}
        onCreated={() => {
          setFollow(null);
          url.set({ customer: null });
        }}
      />
    </>
  );
}
