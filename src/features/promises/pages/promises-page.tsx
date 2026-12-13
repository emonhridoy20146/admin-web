'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { ArrowRight, Handshake, Plus } from 'lucide-react';
import { cn } from '@/shared/lib/cn';
import { useUi } from '@/shared/lib/ui-store';
import { useCan } from '@/shared/auth/session';
import { formatDate, formatDateTime, formatMoney, formatNumber, formatPercent, pickText, formatDaySpan } from '@/shared/lib/format';
import { addDays, todayDhaka } from '@/shared/lib/time';
import { oneOf, useUrlState } from '@/shared/lib/url-state';
import { PageHeader, DescList } from '@/shared/ui/page';
import { DataTable, useCursorPager, type Column } from '@/shared/ui/data-table';
import { EmptyState, ErrorBanner } from '@/shared/ui/feedback';
import { Badge } from '@/shared/ui/badge';
import { DateRangeFilter, useDateRange } from '@/shared/ui/date-range-filter';
import { StaffSelect } from '@/shared/ui/staff-select';
import { PROMISE_PRESETS } from '@/shared/lib/date-range';
import { Select } from '@/shared/ui/form';
import { NoLocationBadge, NoLocationNote } from '@/shared/ui/no-location';
import { MoneyText } from '@/shared/ui/money';
import { Button } from '@/shared/ui/button';
import { Drawer } from '@/shared/ui/overlay';
import { ReasonDialog } from '@/shared/ui/reason-dialog';
import { useCancelPromise, useCustomerPromises, usePromise, usePromiseCount, usePromises, type PromiseItem } from '../api/promises';
import { AttemptBadge, PromiseChain, PROMISE_TONE } from '../components/promise-chain';
import type { FollowUpOf } from '../components/create-promise-dialog';
import { FilterChip, Tabs, TabsContent, TabsList, TabsTrigger } from '@/shared/ui/primitives';
import { useBrokenPromiseCount } from '@/shared/api/promise-broken';
import { BrokenList } from '../components/broken-list';
import { PROMISE_TABS, tabOf, type PromiseTab } from '../model/cycle';
import { canCancel, chainOf, daysTo, isLate, needsFollowUp, paidRatio, STATUSES } from '../model/promise';
import { CreatePromiseDialog } from '../components/create-promise-dialog';

const TONE = PROMISE_TONE;

/**
 * FR-W-078 (owner request 2026-11-30): the Promises page has four tabs, each with its count: **Broken** (the
 * broken-promise list, newest break first; the default) · **Today** (promised for today) · **Upcoming** (open, from
 * tomorrow) · **All** (every promise with the period, staff, status and "no follow-up" filters). The tab is in the link
 * (`tab=`); an old link with the All filters (dashboard numbers, bookmarks) opens All.
 */
export function PromisesPage() {
  const { t } = useTranslation('promises');
  useUi((s) => s.bnDigits);
  const canManage = useCan('promise.create');
  const url = useUrlState();
  const tab = tabOf(url.params);
  const today = todayDhaka();
  const tomorrow = addDays(today, 1);
  const broken = useBrokenPromiseCount();
  const todayN = usePromiseCount({ date: today });
  const upcomingN = usePromiseCount({ from: tomorrow, status: 'open' });
  const [createOpen, setCreateOpen] = useState(false);
  const count = (c: { n: number; more: boolean } | number | undefined) =>
    c == null ? null : typeof c === 'number' ? formatNumber(c) : `${formatNumber(c.n)}${c.more ? '+' : ''}`;
  const counts: Record<PromiseTab, string | null> = { broken: count(broken), today: count(todayN), upcoming: count(upcomingN), all: null };
  return (
    <>
      <PageHeader
        title={t('title')}
        print
        actions={
          canManage ? (
            <Button variant="primary" onClick={() => setCreateOpen(true)}>
              <Plus className="size-4" aria-hidden />
              {t('create')}
            </Button>
          ) : undefined
        }
      >
        <span>{t('subtitle')}</span>
      </PageHeader>
      <Tabs value={tab} onValueChange={(v) => url.set({ tab: v, page: null, size: null, cursor: null, drawer: null, customer: null })}>
        <TabsList className="mb-4" aria-label={t('tabs.label')}>
          {PROMISE_TABS.map((k) => (
            <TabsTrigger key={k} value={k} data-testid={`promise-tab-${k}`}>
              {t(`tabs.${k}`)}
              {counts[k] != null && (
                <span className={cn('tabular rounded-full px-1.5 text-xs', k === 'broken' && broken ? 'bg-danger-bg text-danger' : 'bg-surface-hover text-fg-secondary')}>{counts[k]}</span>
              )}
            </TabsTrigger>
          ))}
        </TabsList>
        <TabsContent value="broken"><BrokenList /></TabsContent>
        <TabsContent value="today"><PromiseList mode="today" /></TabsContent>
        <TabsContent value="upcoming"><PromiseList mode="upcoming" /></TabsContent>
        <TabsContent value="all"><PromiseList mode="all" /></TabsContent>
      </Tabs>
      <CreatePromiseDialog open={createOpen} onOpenChange={setCreateOpen} />
    </>
  );
}

/** One promise list: `all` with every filter, `today` (promised for today) and `upcoming` (open, from tomorrow). */
function PromiseList({ mode }: { mode: 'all' | 'today' | 'upcoming' }) {
  const { t } = useTranslation('promises');
  const locale = useUi((s) => s.locale);
  useUi((s) => s.bnDigits);
  const canManage = useCan('promise.create');
  const url = useUrlState();
  const today = todayDhaka();
  const range = useDateRange({ presets: PROMISE_PRESETS, reset: ['cursor'] });
  // 1.45.0: staff = who made the promise (createdBy); `nofollow` = broken without a follow-up (FR-PRM-006)
  const staff = url.get('staff');
  const noFollow = url.get('nofollow') === '1';
  const status = oneOf(url.get('status'), ['', ...STATUSES] as const, '');
  const cursor = url.get('cursor');
  const [limit, setLimit] = useState(25);
  const pager = useCursorPager(cursor, (c) => url.set({ cursor: c }));
  const fixed = mode === 'today' ? { date: today } : mode === 'upcoming' ? { from: addDays(today, 1), status: 'open' as const } : null;
  const q = usePromises(
    fixed
      ? { ...fixed, createdBy: staff || undefined, cursor: cursor || undefined, limit }
      : { from: range.from || undefined, to: range.to || undefined, createdBy: staff || undefined, brokenWithoutFollowUp: noFollow ? 'true' : undefined, status: status || undefined, cursor: cursor || undefined, limit },
  );
  const openId = url.get('drawer');
  const inList = q.data?.items.find((p) => p.id === openId) ?? null;
  // a chain step can be a promise outside this page of the list: it is found among the customer's promises
  const [drawerCustomer, setDrawerCustomer] = useState<string | null>(null);
  // a link to a promise that is not on this page (inbox, customer page, shared link) asks for that one promise; the
  // customer's promises then give the names and the chain
  const one = usePromise(openId || null, !!openId && !inList && !q.isPending && !drawerCustomer);
  const customerOf = inList?.customerId ?? one.data?.customerId;
  useEffect(() => {
    if (customerOf) setDrawerCustomer(customerOf);
  }, [customerOf]);
  const custPromises = useCustomerPromises(openId ? (customerOf ?? drawerCustomer) : null);
  const open = inList ?? custPromises.data?.find((p) => p.id === openId) ?? (one.data?.id === openId ? one.data : null) ?? null;
  const chain = open?.id ? chainOf(open.id, custPromises.data ?? [open]) : [];
  const [follow, setFollow] = useState<FollowUpOf | null>(null);
  const followOf = (p: Pick<PromiseItem, 'id' | 'promisedDate' | 'promisedAmountPoisha' | 'paidTowardsPoisha' | 'attempt' | 'erpPlanId'>): FollowUpOf | null =>
    open ? { id: p.id!, customerId: open.customerId, customerName: pickText(open.customer?.name, locale), promisedDate: p.promisedDate, promisedAmountPoisha: p.promisedAmountPoisha, paidTowardsPoisha: p.paidTowardsPoisha, attempt: p.attempt, erpPlanId: p.erpPlanId } : null;
  const [cancelOpen, setCancelOpen] = useState(false);
  const cancel = useCancelPromise();

  const when = (p: PromiseItem) => {
    const d = daysTo(p.promisedDate, today);
    const late = isLate(p, today);
    return (
      <span className="inline-flex flex-col">
        <span className="tabular">{formatDate(p.promisedDate, { withYear: false })}</span>
        <span className={cn('text-xs', late ? 'font-medium text-st-overdue' : 'text-fg-tertiary')}>
          {d === 0 ? t('rel.today') : d > 0 ? t('rel.in', { n: formatDaySpan(d) }) : t('rel.ago', { n: formatDaySpan(-d) })}
        </span>
      </span>
    );
  };

  const columns: Column<PromiseItem>[] = [
    {
      id: 'customer',
      header: t('col.customer'),
      priority: 1,
      mobile: 'title',
      cell: (p) => (
        <button type="button" onClick={() => url.set({ drawer: p.id ?? null }, { push: true })} className="block min-w-0 text-start">
          <span className="block max-w-[240px] truncate font-medium text-fg hover:text-primary" lang={locale}>{pickText(p.customer?.name, locale)}</span>
          <span className="block font-mono text-xs text-fg-tertiary">{p.customer?.code}</span>
        </button>
      ),
    },
    {
      id: 'amount',
      header: t('col.amount'),
      align: 'end',
      priority: 1,
      mobile: 'amount',
      cell: (p) => (
        <span className="inline-flex flex-col items-end">
          <MoneyText poisha={p.promisedAmountPoisha} className="font-medium" />
          {(p.paidTowardsPoisha ?? 0) > 0 && <span className="text-xs text-st-paid">{t('paidOf', { amount: formatMoney(p.paidTowardsPoisha ?? 0) })}</span>}
        </span>
      ),
    },
    {
      id: 'status',
      header: t('col.status'),
      priority: 1,
      mobile: 'badges',
      cell: (p) => (
        <span className="inline-flex flex-wrap items-center gap-1">
          <Badge tone={TONE[p.status ?? 'open'] ?? 'neutral'}>{t(`status.${p.status ?? 'open'}`)}</Badge>
          <AttemptBadge attempt={p.attempt} />
          {/* FR-W-080 (contract 1.58.0): made in the app without a location */}
          <NoLocationBadge flags={p.flags} reason={p.geoUnavailableReason} />
          {needsFollowUp(p) && <span className="text-xs font-medium text-danger">{t('followUp.none')}</span>}
        </span>
      ),
    },
    { id: 'date', header: t('col.date'), priority: 2, mobile: 'meta', cell: when },
    { id: 'owner', header: t('col.owner'), priority: 2, mobile: 'meta', cell: (p) => p.owner?.name ?? <span className="text-fg-tertiary">—</span> },
    { id: 'madeBy', header: t('col.madeBy'), priority: 3, mobile: 'meta', cell: (p) => p.createdByName || p.owner?.name || <span className="text-fg-tertiary">—</span> },
    { id: 'created', header: t('col.created'), priority: 4, cell: (p) => (p.createdAt ? formatDate(p.createdAt, { withYear: false }) : '—') },
  ];

  return (
    <>
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        {mode === 'all' ? <DateRangeFilter value={range} onChange={(c, r) => (pager.reset(), range.set(c, r))} label={t('when')} /> : <p className="text-sm text-fg-secondary">{t(`tabs.${mode}Hint`)}</p>}
        <div className="flex flex-wrap items-center gap-2">
          {mode === 'all' && <FilterChip selected={noFollow} onClick={() => (pager.reset(), url.set({ nofollow: noFollow ? null : '1', cursor: null }))}>{t('followUp.filter')}</FilterChip>}
          <StaffSelect value={staff} onChange={(id) => (pager.reset(), url.set({ staff: id, cursor: null }))} label={t('col.madeBy')} />
          {mode === 'all' && (
            <Select aria-label={t('col.status')} value={status} onChange={(e) => (pager.reset(), url.set({ status: e.target.value || null, cursor: null }))} className="h-9 sm:w-52">
              <option value="">{t('allStatus')}</option>
              {STATUSES.map((s) => <option key={s} value={s}>{t(`status.${s}`)}</option>)}
            </Select>
          )}
        </div>
      </div>

      {one.isError && <ErrorBanner error={one.error} message={t('openFailed')} className="mb-3" />}
      <DataTable
        tableId={`promises-${mode}`}
        caption={t(`tabs.${mode}`)}
        columns={columns}
        rows={q.data?.items}
        rowKey={(p) => p.id ?? p.clientId}
        loading={q.isLoading}
        error={q.error}
        onRetry={() => q.refetch()}
        empty={<EmptyState icon={Handshake} title={t('empty')} body={t('emptyBody')} />}
        pager={{ page: pager.page, hasPrev: pager.hasPrev, hasNext: !!q.data?.nextCursor, onPrev: pager.prev, onNext: () => pager.next(q.data?.nextCursor), pageSize: limit, onPageSize: (n) => (pager.reset(), setLimit(n)) }}
      />

      <Drawer
        open={!!open}
        onOpenChange={(o) => !o && url.set({ drawer: null })}
        title={open ? <span lang={locale}>{pickText(open.customer?.name, locale)}</span> : ''}
        subtitle={open?.customer?.code}
        headerExtra={open ? <Badge tone={TONE[open.status ?? 'open'] ?? 'neutral'}>{t(`status.${open.status ?? 'open'}`)}</Badge> : undefined}
        footer={
          open ? (
            <>
              {canCancel(open.status) && canManage && <Button variant="destructive" onClick={() => setCancelOpen(true)}>{t('cancel')}</Button>}
              {needsFollowUp(open) && canManage && (
                <Button variant="primary" onClick={() => setFollow(followOf(open))}>
                  <Plus className="size-4" aria-hidden />
                  {t('followUp.action')}
                </Button>
              )}
              <Link href={`/customers/${open.customer?.id ?? open.customerId}/`} className="ms-auto inline-flex h-9 items-center gap-1.5 rounded-sm px-3 text-sm font-medium text-primary hover:bg-surface-hover">
                {t('openCustomer')}
                <ArrowRight className="size-4 rtl:rotate-180" aria-hidden />
              </Link>
            </>
          ) : undefined
        }
      >
        {open && (
          <div className="space-y-5">
            <div className="rounded-md border border-line px-4 py-3.5">
              <p className="text-xs font-medium text-fg-tertiary">{t('col.amount')}</p>
              <MoneyText poisha={open.promisedAmountPoisha} className="text-xl font-semibold" />
              <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-surface-hover" role="img" aria-label={t('paidShare', { pct: formatPercent(paidRatio(open)) })}>
                <div className="h-full rounded-full bg-st-paid" style={{ width: `${paidRatio(open) * 100}%` }} />
              </div>
              <p className="mt-1.5 text-sm text-fg-secondary">{t('paidLine', { paid: formatMoney(open.paidTowardsPoisha ?? 0), pct: formatPercent(paidRatio(open)) })}</p>
            </div>
            <NoLocationNote flags={open.flags} reason={open.geoUnavailableReason} />
            {isLate(open, today) && <p className="rounded-sm bg-st-overdue-bg px-3 py-2 text-sm text-st-overdue">{t('lateHint', { n: formatDaySpan(-daysTo(open.promisedDate, today)) })}</p>}
            <DescList
              items={[
                { label: t('col.date'), value: formatDate(open.promisedDate) },
                { label: t('col.owner'), value: open.owner?.name ?? '—' },
                { label: t('col.madeBy'), value: open.createdByName || open.owner?.name || '—' },
                { label: t('col.created'), value: open.createdAt ? formatDateTime(open.createdAt) : '—' },
                { label: t('plan'), value: open.erpPlanId ? <span className="font-mono text-sm">{open.erpPlanId}</span> : '—' },
              ]}
            />
            {chain.length > 1 || (open.attempt ?? 1) > 1 || needsFollowUp(open) ? (
              <section>
                <h3 className="mb-2 text-sm font-semibold text-fg-secondary">{t('chain.title')}</h3>
                <PromiseChain
                  chain={chain}
                  currentId={open.id}
                  hrefOf={(p) => `/promises/?${new URLSearchParams({ ...Object.fromEntries(url.params), drawer: p.id! }).toString()}`}
                />
              </section>
            ) : null}
            {open.note && (
              <section>
                <h3 className="mb-1 text-sm font-semibold text-fg-secondary">{t('note')}</h3>
                <p className="text-base text-fg" lang={/[ঀ-৿]/.test(open.note) ? 'bn' : 'en'}>{open.note}</p>
              </section>
            )}
          </div>
        )}
      </Drawer>

      <CreatePromiseDialog
        open={!!follow}
        onOpenChange={(o) => !o && setFollow(null)}
        followUp={follow}
        onCreated={(id) => {
          setDrawerCustomer(open?.customerId ?? null);
          url.set({ drawer: id }, { push: true });
        }}
      />

      <ReasonDialog
        open={cancelOpen}
        onOpenChange={setCancelOpen}
        title={t('cancelTitle')}
        description={open ? t('cancelDesc', { name: pickText(open.customer?.name, locale), amount: formatMoney(open.promisedAmountPoisha), date: formatDate(open.promisedDate) }) : undefined}
        minLength={5}
        destructive
        confirmLabel={t('cancel')}
        onSubmit={async ({ reason }) => {
          await cancel.mutateAsync({ id: open!.id!, reason });
          toast.success(t('cancelled'));
          url.set({ drawer: null });
        }}
      />
    </>
  );
}
