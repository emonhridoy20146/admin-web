'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useTranslation } from 'react-i18next';
import { ArrowRight, Handshake, Plus, SearchX } from 'lucide-react';
import { useCan } from '@/shared/auth/session';
import { useUi } from '@/shared/lib/ui-store';
import { useUrlState } from '@/shared/lib/url-state';
import { formatDate, formatMoney, formatNumber, pickText } from '@/shared/lib/format';
import type { components } from '@/shared/api/schema';
import { DataTable, useCursorPager, type Column } from '@/shared/ui/data-table';
import { EmptyState } from '@/shared/ui/feedback';
import { Badge, PromiseMark } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';
import { Input } from '@/shared/ui/form';
import { MoneyText } from '@/shared/ui/money';
import { Drawer } from '@/shared/ui/overlay';
import { StaffSelect } from '@/shared/ui/staff-select';
import { useCustomerPromiseHistory, useCustomerPromises, type HistoryFilter, type PromiseHistoryItem, type PromiseItem } from '../api/promises';
import { chainOf, needsFollowUp } from '../model/promise';
import { monthSummary } from '../model/cycle';
import { CreatePromiseDialog, type FollowUpOf } from './create-promise-dialog';
import { AttemptBadge, PromiseChain, PROMISE_TONE } from './promise-chain';
import { PromiseMonths, PromiseOutcome, PromiseWho } from './promise-outcome';
import { makerOf, payersOf, personLine } from '../model/who';

type Customer = components['schemas']['CustomerDetail'];

/**
 * FR-W-078 (contract 1.54.0, FR-PRM-007; FR-PRM-006 chains): the customer's promise history. On top: where the
 * customer stands now (`promiseCycle`: open, broken N days ×breaks, partly kept, resolved) and this month's promises
 * (made / kept / partly kept / broken). Below: every promise of the customer (all statuses, all months), newest made
 * first, paged, with who made it, the promised date and amount, what was paid towards it, its status and its place in
 * a follow-up chain; filter by who made it and by promised date. A row opens the chain in a drawer, where a broken one
 * can be followed up. A customer-detail tab contributed through the manifest, so the customers feature is not edited.
 * FR-W-084 (contract 1.64.0, field-api FR-PRM-009): from GET /customers/{id}/promise-history — who made each promise
 * and its owner ("name · branch code"), who paid towards it (field collector; ERP employee on the payment) in the row
 * and in full in the drawer, and the promises of every month of the history.
 */
export function CustomerPromiseHistoryTab({ customerId, customer }: { customerId: string; customer: Customer }) {
  const { t } = useTranslation('promises');
  const locale = useUi((s) => s.locale);
  useUi((s) => s.bnDigits);
  const canCreate = useCan('promise.create');
  const [filter, setFilter] = useState<HistoryFilter>({});
  const [cursor, setCursor] = useState<string | null>(null);
  const [limit, setLimit] = useState(25);
  const pager = useCursorPager(cursor ?? '', setCursor);
  const q = useCustomerPromiseHistory(customerId, filter, cursor, limit);
  const all = useCustomerPromises(customerId);
  // the open promise is in the link (`promise=`), so a chain step can be opened with a plain link
  const url = useUrlState();
  const openId = url.get('promise') || null;
  const setOpenId = (id: string | null) => url.set({ promise: id }, { push: !!id });
  const open = q.data?.items.find((p) => p.id === openId) ?? all.data?.find((p) => p.id === openId) ?? null;
  const chain = open?.id ? chainOf(open.id, all.data ?? [open]) : [];
  const [follow, setFollow] = useState<FollowUpOf | null>(null);
  const name = pickText(customer.name, locale);
  const month = monthSummary(customer);
  const filtered = !!(filter.createdBy || filter.from || filter.to);
  const setF = (f: Partial<HistoryFilter>) => {
    pager.reset();
    setCursor(null);
    setFilter((x) => ({ ...x, ...f }));
  };
  const hasOutcome = (p: PromiseItem | PromiseHistoryItem | null): p is PromiseHistoryItem => !!p && 'outcome' in p;
  const followOf = (p: PromiseItem): FollowUpOf => ({ id: p.id!, customerId, customerName: name, promisedDate: p.promisedDate, promisedAmountPoisha: p.promisedAmountPoisha, paidTowardsPoisha: p.paidTowardsPoisha, attempt: p.attempt, erpPlanId: p.erpPlanId });
  const byId = new Map((all.data ?? []).map((p) => [p.id, p]));

  const columns: Column<PromiseHistoryItem>[] = [
    {
      id: 'created',
      header: t('history.col.created'),
      priority: 1,
      mobile: 'title',
      cell: (p) => (
        <button type="button" className="block text-start" onClick={() => setOpenId(p.id ?? null)}>
          <span className="tabular block font-medium text-fg hover:text-primary">{formatDate(p.createdDate ?? p.createdAt ?? '', { withYear: true })}</span>
          <span className="block text-xs text-fg-tertiary" data-testid="history-made-by">{personLine(makerOf(p)) || '—'}</span>
        </button>
      ),
    },
    { id: 'by', header: t('history.col.by'), priority: 2, cell: (p) => <PromiseWho p={p} /> },
    { id: 'promised', header: t('history.col.promised'), priority: 1, mobile: 'meta', cell: (p) => <span className="tabular">{formatDate(p.promisedDate, { withYear: false })}</span> },
    {
      id: 'amount',
      header: t('history.col.amount'),
      align: 'end',
      priority: 1,
      mobile: 'amount',
      cell: (p) => (
        <span className="inline-flex flex-col items-end">
          <MoneyText poisha={p.promisedAmountPoisha} className="font-medium" />
          {p.status === 'partially_kept' && <span className="text-xs text-st-bad-suggested">{t('history.paidOfTotal', { paid: formatMoney(p.paidTowardsPoisha ?? 0), total: formatMoney(p.promisedAmountPoisha) })}</span>}
        </span>
      ),
    },
    { id: 'paid', header: t('history.col.paid'), align: 'end', priority: 2, cell: (p) => ((p.paidTowardsPoisha ?? 0) > 0 ? <MoneyText poisha={p.paidTowardsPoisha ?? 0} className="text-st-paid" /> : <span className="text-fg-tertiary">—</span>) },
    {
      id: 'payers',
      header: t('history.col.payers'),
      priority: 3,
      mobile: 'meta',
      cell: (p) => {
        const who = payersOf(p.outcome);
        return who.length ? <span className="text-sm text-fg-secondary" data-testid="history-payers">{who.join(', ')}</span> : <span className="text-fg-tertiary">—</span>;
      },
    },
    {
      id: 'status',
      header: t('history.col.status'),
      priority: 1,
      mobile: 'badges',
      cell: (p) => <Badge tone={PROMISE_TONE[p.status ?? 'open'] ?? 'neutral'} testId="history-status" status={p.status}>{t(`status.${p.status ?? 'open'}`)}</Badge>,
    },
    {
      id: 'chain',
      header: t('history.col.chain'),
      priority: 2,
      mobile: 'badges',
      cell: (p) => {
        const prev = p.followUpOf ? byId.get(p.followUpOf) : undefined;
        return (
          <span className="inline-flex flex-wrap items-center gap-1 text-xs">
            <AttemptBadge attempt={p.attempt} />
            {p.followUpOf && <span className="text-fg-secondary">{prev ? t('history.followsUp', { date: formatDate(prev.promisedDate, { withYear: false }) }) : t('history.followsUpAny')}</span>}
            {p.followUpId && <span className="text-fg-tertiary">{t('history.followedUp')}</span>}
            {needsFollowUp(p) && <span className="font-medium text-danger">{t('followUp.none')}</span>}
            {!p.followUpOf && !p.followUpId && !needsFollowUp(p) && (p.attempt ?? 1) < 2 && <span className="text-fg-tertiary">—</span>}
          </span>
        );
      },
    },
    { id: 'note', header: t('history.col.note'), priority: 4, cell: (p) => (p.note ? <span className="line-clamp-2 max-w-[240px] text-fg-secondary" lang={/[ঀ-৿]/.test(p.note) ? 'bn' : 'en'}>{p.note}</span> : <span className="text-fg-tertiary">—</span>) },
  ];

  return (
    <div className="space-y-5" data-testid="promise-history">
      <section aria-labelledby="ph-now" className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
        <div className="rounded-md border border-line bg-surface px-4 py-3">
          <h3 id="ph-now" className="text-xs font-medium text-fg-tertiary">{t('history.now')}</h3>
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5" data-testid="promise-now">
            {customer.promiseCycle && customer.promiseCycle.state !== 'none' ? <PromiseMark of={customer.promiseCycle} withResolved /> : <span className="text-sm text-fg-secondary">{t('history.noneNow')}</span>}
          </div>
          {customer.promiseCycle?.latest && (
            <p className="mt-1.5 text-xs text-fg-secondary">
              {t('history.latest', { date: formatDate(customer.promiseCycle.latest.promisedDate, { withYear: false }), amount: formatMoney(customer.promiseCycle.latest.promisedAmountPoisha), name: personLine(customer.promiseCycle.latest.maker) || customer.promiseCycle.latest.createdByName || '—' })}
            </p>
          )}
        </div>
        <div aria-label={t('history.month.title')} role="group" data-testid="promise-month">
          <h3 className="mb-1.5 text-xs font-medium text-fg-tertiary">{t('history.month.title')}</h3>
          <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-md border border-line bg-line sm:grid-cols-4 [&>*]:bg-surface">
            {(['made', 'kept', 'partial', 'broken'] as const).map((k) => (
              <div key={k} className="px-3 py-2" data-testid={`promise-month-${k}`}>
                <dt className="text-xs text-fg-tertiary">{t(`history.month.${k}`)}</dt>
                <dd className={k === 'broken' && (month[k] ?? 0) > 0 ? 'tabular text-lg font-semibold text-danger' : k === 'partial' && (month[k] ?? 0) > 0 ? 'tabular text-lg font-semibold text-st-bad-suggested' : 'tabular text-lg font-semibold text-fg'}>
                  {month[k] == null ? '—' : formatNumber(month[k]!)}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <section aria-labelledby="ph-all">
        <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-end sm:justify-between">
          <h3 id="ph-all" className="text-sm font-semibold text-fg-secondary">{t('history.title')}</h3>
          <div className="flex flex-wrap items-end gap-2">
            <StaffSelect value={filter.createdBy ?? ''} onChange={(id) => setF({ createdBy: id ?? undefined })} label={t('history.col.by')} />
            <label className="flex flex-col gap-1 text-xs text-fg-secondary">
              {t('history.from')}
              <Input type="date" value={filter.from ?? ''} max={filter.to || undefined} onChange={(e) => setF({ from: e.target.value || undefined })} className="h-9 w-40" />
            </label>
            <label className="flex flex-col gap-1 text-xs text-fg-secondary">
              {t('history.to')}
              <Input type="date" value={filter.to ?? ''} min={filter.from || undefined} onChange={(e) => setF({ to: e.target.value || undefined })} className="h-9 w-40" />
            </label>
            {filtered && <Button size="sm" variant="ghost" onClick={() => setF({ createdBy: undefined, from: undefined, to: undefined })}>{t('history.clear')}</Button>}
          </div>
        </div>
        <DataTable
          tableId="promise-history"
          caption={t('history.title')}
          columns={columns}
          rows={q.data?.items}
          rowKey={(p) => p.id ?? p.clientId}
          loading={q.isLoading}
          error={q.error}
          onRetry={() => q.refetch()}
          onRowClick={(p) => setOpenId(p.id ?? null)}
          activeRowKey={openId}
          empty={filtered ? <EmptyState icon={SearchX} title={t('history.emptyFiltered')} /> : <EmptyState icon={Handshake} title={t('chain.none')} />}
          pager={{ page: pager.page, hasPrev: pager.hasPrev, hasNext: !!q.data?.nextCursor, onPrev: pager.prev, onNext: () => pager.next(q.data?.nextCursor), pageSize: limit, onPageSize: (n) => (pager.reset(), setCursor(null), setLimit(n)) }}
        />
      </section>

      <PromiseMonths months={q.data?.months ?? []} />

      <Drawer
        open={!!open}
        onOpenChange={(o) => !o && setOpenId(null)}
        title={open ? formatDate(open.promisedDate) : ''}
        subtitle={open ? <MoneyText poisha={open.promisedAmountPoisha} /> : undefined}
        headerExtra={open ? <Badge tone={PROMISE_TONE[open.status ?? 'open'] ?? 'neutral'}>{t(`status.${open.status ?? 'open'}`)}</Badge> : undefined}
        footer={
          open ? (
            <>
              {needsFollowUp(open) && canCreate && (
                <Button variant="primary" onClick={() => setFollow(followOf(open))}>
                  <Plus className="size-4" aria-hidden />
                  {t('followUp.action')}
                </Button>
              )}
              <Link href={`/promises/?tab=all&range=all&drawer=${open.id}`} className="ms-auto inline-flex h-10 items-center gap-1.5 rounded-sm px-3 text-sm font-medium text-primary hover:bg-surface-hover">
                {t('history.openInPromises')}
                <ArrowRight className="size-4 rtl:rotate-180" aria-hidden />
              </Link>
            </>
          ) : undefined
        }
      >
        {open && (
          <div className="space-y-4">
            <p className="text-sm text-fg-secondary" data-testid="drawer-made-by">{t('history.madeBy', { date: formatDate(open.createdDate ?? open.createdAt ?? ''), name: personLine(makerOf(open)) || '—' })}</p>
            {hasOutcome(open) && open.owner?.id && open.owner.id !== (open.maker?.id || open.createdBy) && <p className="text-sm text-fg-secondary">{t('history.owner', { name: personLine(open.owner) })}</p>}
            {hasOutcome(open) && (
              <section>
                <h3 className="mb-2 text-sm font-semibold text-fg-secondary">{t('outcome.title')}</h3>
                <PromiseOutcome p={open} erpFetchedAt={q.data?.erpFetchedAt} />
              </section>
            )}
            <section>
              <h3 className="mb-2 text-sm font-semibold text-fg-secondary">{t('chain.title')}</h3>
              <PromiseChain chain={chain.length ? chain : [open]} currentId={open.id} hrefOf={(p) => `?tab=promises&promise=${p.id}`} />
            </section>
            {open.note && (
              <section>
                <h3 className="mb-1 text-sm font-semibold text-fg-secondary">{t('note')}</h3>
                <p className="text-base text-fg" lang={/[ঀ-৿]/.test(open.note) ? 'bn' : 'en'}>{open.note}</p>
              </section>
            )}
          </div>
        )}
      </Drawer>
      <CreatePromiseDialog open={!!follow} onOpenChange={(o) => !o && setFollow(null)} followUp={follow} onCreated={(id) => setOpenId(id)} />
    </div>
  );
}
