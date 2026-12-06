'use client';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { AlarmClock, ArrowRight, CalendarClock, CornerDownRight, Download, Handshake, OctagonX, Percent, Plus, TriangleAlert } from 'lucide-react';
import { cn } from '@/shared/lib/cn';
import { useUi } from '@/shared/lib/ui-store';
import { useMfCan } from '@/shared/auth/mf-session';
import { formatDate, formatDateTime, formatDaySpan, formatMoney, formatNumber, formatPercent, pickText } from '@/shared/lib/format';
import { addDays, todayDhaka } from '@/shared/lib/time';
import { useUrlState } from '@/shared/lib/url-state';
import { PROMISE_PRESETS } from '@/shared/lib/date-range';
import { MfPage } from '@/features/mf-session';
import { PageHeader, DescList } from '@/shared/ui/page';
import { DataTable, useCursorPager, type Column } from '@/shared/ui/data-table';
import { EmptyState } from '@/shared/ui/feedback';
import { Badge } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';
import { DateRangeFilter, useDateRange } from '@/shared/ui/date-range-filter';
import { Field, Input, Textarea } from '@/shared/ui/form';
import { MoneyText } from '@/shared/ui/money';
import { Dialog, Drawer } from '@/shared/ui/overlay';
import { FilterChip, Tabs, TabsContent, TabsList, TabsTrigger } from '@/shared/ui/primitives';
import { ReasonDialog } from '@/shared/ui/reason-dialog';
import { ErrorBanner } from '@/shared/ui/feedback';
import {
  CANCEL_CODES, RESOLVE_CODES, fetchAllPromises, usePromise, usePromiseActions, usePromises, usePromiseSummary,
  type MfPromiseRow, type PromiseListFilters, type PromiseStatus,
} from '../api/hooks';
import { BranchFilter, MemberSearch, StaffFilter } from '../components/mf-filters';
import { StatStrip, StatTile } from '../components/stat-tile';
import { downloadCsv } from '../lib/csv';
import { PROMISE_LOOK } from '../lib/look';

export function PromisesPage() {
  return <MfPage permission="mf.promise.view" flag="mf.module.promises"><Inner /></MfPage>;
}

const TABS = ['broken', 'all'] as const;
type Tab = (typeof TABS)[number];
const BAD: PromiseStatus[] = ['broken', 'partially_kept'];
const ALL_STATUSES: PromiseStatus[] = ['open', 'kept', 'partially_kept', 'broken', 'resolved', 'cancelled', 'superseded'];

const needsFollowUp = (p: Pick<MfPromiseRow, 'status' | 'followUpId'>) => (p.status === 'broken' || p.status === 'partially_kept') && !p.followUpId;
const ratio = (p: Pick<MfPromiseRow, 'promisedAmountPoisha' | 'paidTowardPoisha'>) => (p.promisedAmountPoisha ? Math.max(0, Math.min(1, p.paidTowardPoisha / p.promisedAmountPoisha)) : 0);

export function PromiseBadge({ status, className }: { status: PromiseStatus; className?: string }) {
  const { t } = useTranslation('mf-field');
  const look = PROMISE_LOOK[status] ?? PROMISE_LOOK.open;
  return <Badge tone={look.tone} icon={look.icon} className={className} testId={`promise-status-${status}`}>{t(`promises.s.${status}`)}</Badge>;
}

function Inner() {
  const { t } = useTranslation('mf-field');
  useUi((s) => s.bnDigits);
  const url = useUrlState();
  const tab: Tab = (TABS as readonly string[]).includes(url.get('tab')) ? (url.get('tab') as Tab) : 'broken';
  // the broken list looks at all time; the full list at this month, until the person picks another range
  const range = useDateRange({ presets: PROMISE_PRESETS, fallback: tab === 'broken' ? 'all' : 'month', reset: ['cursor'] });
  const branch = url.get('branch');
  const staff = url.get('staff');
  const [search, setSearch] = useState(url.get('q'));
  useEffect(() => {
    const h = setTimeout(() => { if (search !== url.get('q')) url.set({ q: search || null, cursor: null }); }, 350);
    return () => clearTimeout(h);
  }, [search]); // eslint-disable-line react-hooks/exhaustive-deps
  const base = useMemo(() => ({ from: range.from || undefined, to: range.to || undefined, branchId: branch || undefined, userId: staff || undefined, q: url.get('q') || undefined }), [range.from, range.to, branch, staff, url]);
  const sum = usePromiseSummary(base);
  const s = sum.data;
  const badCount = s ? s.counts.broken + s.counts.partially_kept : undefined;
  const today = todayDhaka();
  const [exporting, setExporting] = useState(false);
  const status = url.get('status');
  const noFollow = url.get('nofollow') === '1';
  const listFilters: PromiseListFilters = useMemo(
    () => ({ ...base, status: status || (tab === 'broken' ? BAD.join(',') : undefined), noFollowUp: noFollow || undefined }),
    [base, status, tab, noFollow],
  );

  const exportCsv = async () => {
    setExporting(true);
    try {
      const rows = await fetchAllPromises(listFilters);
      if (!rows.length) return void toast(t('export.empty'));
      const tk = (p: number) => (p / 100).toFixed(2);
      downloadCsv(`promises-${today}.csv`, ['member', 'code', 'staff', 'branch', 'date', 'promised', 'collected', 'status', 'late', 'attempt', 'followUp'].map((k) => t(`promises.csv.${k}`)), rows.map((p) => [
        pickText(p.customer?.name), p.customer?.code, pickText(p.createdBy?.name), p.branch?.code, p.promisedDate, tk(p.promisedAmountPoisha), tk(p.paidTowardPoisha), t(`promises.s.${p.status}`), p.daysLate ?? 0, p.attempt ?? 1,
        needsFollowUp(p) ? t('promises.followUp.none') : p.followUpId ? t('promises.followUp.has') : '',
      ]));
      toast.success(t('export.done', { n: formatNumber(rows.length) }));
    } finally {
      setExporting(false);
    }
  };
  const go = (patch: Record<string, string | null>) => url.set({ cursor: null, ...patch });

  return (
    <>
      <PageHeader
        title={t('promises.title')}
        actions={<Button variant="secondary" loading={exporting} onClick={exportCsv} data-testid="promises-export"><Download className="size-4" aria-hidden />{exporting ? t('export.busy') : t('export.csv')}</Button>}
      >
        <span>{t('promises.subtitle')}</span>
      </PageHeader>

      <StatStrip label={t('promises.title')}>
        <StatTile testId="kpi-open-today" label={t('promises.kpi.openToday')} hint={t('promises.kpi.openTodayHint')} icon={Handshake} tone="info" loading={!s} value={s ? formatNumber(s.openToday) : ''}
          onClick={() => url.set({ tab: 'all', status: 'open', range: 'today', from: null, to: null, cursor: null, nofollow: null })} />
        <StatTile testId="kpi-due-week" label={t('promises.kpi.dueWeek')} hint={t('promises.kpi.dueWeekHint')} icon={CalendarClock} tone="info" loading={!s} value={s ? formatNumber(s.dueThisWeek) : ''}
          onClick={() => url.set({ tab: 'all', status: 'open', range: 'next7', from: null, to: null, cursor: null, nofollow: null })} />
        <StatTile testId="kpi-broken" label={t('promises.kpi.broken')} hint={s ? t('promises.kpi.brokenHint', { n: formatNumber(s.noFollowUp) }) : undefined} icon={OctagonX} tone={s && s.counts.broken > 0 ? 'danger' : 'default'} loading={!s} value={s ? formatNumber(s.counts.broken) : ''}
          onClick={() => url.set({ tab: 'broken', status: 'broken', cursor: null, nofollow: null })} />
        <StatTile testId="kpi-kept-rate" label={t('promises.kpi.keptRate')} icon={Percent} tone="success" loading={!s} value={s ? (s.keptRatePct == null ? '—' : formatPercent(s.keptRatePct / 100, { decimals: 0 })) : ''}
          hint={s ? (s.keptRatePct == null ? t('promises.kpi.none') : t('promises.kpi.keptRateHint', { paid: formatMoney(s.judgedCollectedPoisha), promised: formatMoney(s.judgedPromisedPoisha) })) : undefined} />
      </StatStrip>

      <Tabs value={tab} onValueChange={(v) => url.set({ tab: v === 'broken' ? null : v, status: null, nofollow: null, cursor: null, drawer: null })}>
        <TabsList className="mb-4" aria-label={t('promises.tabs.label')}>
          <TabsTrigger value="broken" data-testid="promise-tab-broken">
            {t('promises.tabs.broken')}
            {badCount != null && <span className={cn('tabular rounded-full px-1.5 text-xs', badCount ? 'bg-danger-bg text-danger' : 'bg-surface-hover text-fg-secondary')}>{formatNumber(badCount)}</span>}
          </TabsTrigger>
          <TabsTrigger value="all" data-testid="promise-tab-all">
            {t('promises.tabs.all')}
            {s && <span className="tabular rounded-full bg-surface-hover px-1.5 text-xs text-fg-secondary">{formatNumber(s.total)}</span>}
          </TabsTrigger>
        </TabsList>

        <div className="mb-3 flex flex-wrap items-center gap-2">
          <DateRangeFilter value={range} onChange={(c, r) => range.set(c, r)} label={t('promises.when')} />
          <BranchFilter value={branch} onChange={(id) => go({ branch: id, staff: null })} />
          <StaffFilter value={staff} branchId={branch} onChange={(id) => go({ staff: id })} label={t('filters.staff')} />
          <MemberSearch value={search} onChange={setSearch} placeholder={t('filters.searchMember')} />
        </div>

        <div className="mb-4 flex gap-2 overflow-x-auto pb-1" role="group" aria-label={t('promises.chips.label')}>
          {tab === 'broken' ? (
            <>
              <FilterChip selected={!status && !noFollow} onClick={() => go({ status: null, nofollow: null })} count={badCount != null ? formatNumber(badCount) : undefined}>{t('promises.chips.bad')}</FilterChip>
              {BAD.map((st) => <FilterChip key={st} selected={status === st} onClick={() => go({ status: st, nofollow: null })} count={s ? formatNumber(s.counts[st]) : undefined}>{t(`promises.s.${st}`)}</FilterChip>)}
            </>
          ) : (
            <>
              <FilterChip selected={!status && !noFollow} onClick={() => go({ status: null, nofollow: null })} count={s ? formatNumber(s.total) : undefined}>{t('promises.chips.all')}</FilterChip>
              {ALL_STATUSES.map((st) => <FilterChip key={st} selected={status === st} onClick={() => go({ status: st, nofollow: null })} count={s ? formatNumber(s.counts[st]) : undefined}>{t(`promises.s.${st}`)}</FilterChip>)}
            </>
          )}
          <FilterChip selected={noFollow} onClick={() => go({ nofollow: noFollow ? null : '1', status: null })} count={s ? formatNumber(s.noFollowUp) : undefined}>{t('promises.chips.noFollowUp')}</FilterChip>
        </div>

        <TabsContent value="broken"><PromiseList mode="broken" filters={listFilters} /></TabsContent>
        <TabsContent value="all"><PromiseList mode="all" filters={listFilters} /></TabsContent>
      </Tabs>
      <PromiseDrawer />
    </>
  );
}

function PromiseList({ mode, filters }: { mode: Tab; filters: PromiseListFilters }) {
  const { t } = useTranslation('mf-field');
  const locale = useUi((s) => s.locale);
  const url = useUrlState();
  const cursor = url.get('cursor');
  const [limit, setLimit] = useState(25);
  const pager = useCursorPager(cursor, (c) => url.set({ cursor: c }));
  const q = usePromises({ ...filters, cursor: cursor || undefined, limit });
  const today = todayDhaka();
  const reset = (fn: () => void) => () => { pager.reset(); fn(); };

  const when = (p: MfPromiseRow) => {
    const d = Math.round((Date.parse(`${p.promisedDate}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000);
    return (
      <span className="inline-flex flex-col">
        <span className="tabular">{formatDate(p.promisedDate, { withYear: false })}</span>
        <span className="text-xs text-fg-tertiary">{d === 0 ? t('rel.today') : d === 1 ? t('rel.tomorrow') : d > 0 ? t('rel.in', { n: formatDaySpan(d) }) : t('rel.ago', { n: formatDaySpan(-d) })}</span>
      </span>
    );
  };
  const columns: Column<MfPromiseRow>[] = [
    {
      id: 'member', header: t('promises.cols.member'), priority: 1, mobile: 'title',
      cell: (p) => (
        <span className="block min-w-0 text-start">
          <span className="block max-w-[220px] truncate font-medium text-fg" lang={locale}>{pickText(p.customer?.name, locale)}</span>
          <span className="block font-mono text-xs text-fg-tertiary">{p.customer?.code}</span>
        </span>
      ),
    },
    { id: 'staff', header: t('promises.cols.staff'), priority: 2, mobile: 'meta', cell: (p) => pickText(p.createdBy?.name, locale) || <span className="text-fg-tertiary">—</span> },
    { id: 'date', header: t('promises.cols.date'), priority: 1, mobile: 'meta', cell: when },
    { id: 'promised', header: t('promises.cols.promised'), priority: 1, align: 'end', mobile: 'amount', cell: (p) => <MoneyText poisha={p.promisedAmountPoisha} className="font-medium" /> },
    {
      id: 'collected', header: t('promises.cols.collected'), priority: 2, align: 'end', mobile: 'meta',
      cell: (p) => (
        <span className="inline-flex flex-col items-end">
          <MoneyText poisha={p.paidTowardPoisha} className={p.paidTowardPoisha > 0 ? 'font-medium text-st-paid' : 'text-fg-tertiary'} />
          {(p.status === 'broken' || p.status === 'partially_kept') && (p.shortfallPoisha ?? 0) > 0 && <span className="text-xs text-danger">{t('promises.shortfall', { amount: formatMoney(p.shortfallPoisha ?? 0) })}</span>}
        </span>
      ),
    },
    {
      id: 'status', header: t('promises.cols.status'), priority: 1, mobile: 'badges',
      cell: (p) => (
        <span className="inline-flex flex-wrap items-center gap-1">
          <PromiseBadge status={p.status} />
          {(p.attempt ?? 1) > 1 && <Badge tone="info" icon={CornerDownRight}>{t('promises.followUp.attempt', { n: formatNumber(p.attempt ?? 1) })}</Badge>}
          {/* on a phone the card has no follow-up column, so the marker sits with the status */}
          {needsFollowUp(p) && <Badge tone="danger" icon={TriangleAlert} testId="no-follow-up" className="sm:hidden">{t('promises.followUp.none')}</Badge>}
        </span>
      ),
    },
    {
      id: 'late', header: t('promises.cols.late'), priority: 2, align: 'end',
      cell: (p) => ((p.daysLate ?? 0) > 0 && p.status !== 'cancelled' && p.status !== 'superseded'
        ? <span className={cn('inline-flex items-center gap-1 text-sm', p.status === 'broken' || p.status === 'open' ? 'font-medium text-danger' : 'text-fg-secondary')}><AlarmClock className="size-3.5" aria-hidden />{t('days', { n: formatNumber(p.daysLate ?? 0) })}</span>
        : <span className="text-fg-tertiary">—</span>),
    },
    {
      id: 'followUp', header: t('promises.cols.followUp'), priority: 3,
      cell: (p) => (p.followUpId ? <Badge tone="info" icon={CornerDownRight}>{t('promises.followUp.has')}</Badge> : needsFollowUp(p) ? <span className="inline-flex items-center gap-1 text-sm font-medium text-danger"><TriangleAlert className="size-3.5" aria-hidden />{t('promises.followUp.none')}</span> : <span className="text-fg-tertiary">—</span>),
    },
  ];

  return (
    <DataTable
      tableId={`mf-promises-${mode}`}
      caption={t(`promises.tabs.${mode}`)}
      columns={columns}
      rows={q.data?.items}
      rowKey={(p) => p.id}
      loading={q.isLoading}
      error={q.error}
      onRetry={() => q.refetch()}
      onRowClick={(p) => url.set({ drawer: p.id }, { push: true })}
      activeRowKey={url.get('drawer') || null}
      empty={<EmptyState icon={Handshake} title={mode === 'broken' ? t('promises.emptyBroken') : t('promises.empty')} body={mode === 'broken' ? t('promises.emptyBrokenBody') : t('promises.emptyBody')} />}
      pager={{ page: pager.page, hasPrev: pager.hasPrev, hasNext: !!q.data?.nextCursor, onPrev: pager.prev, onNext: () => pager.next(q.data?.nextCursor), pageSize: limit, onPageSize: (n) => reset(() => setLimit(n))() }}
    />
  );
}

/** The drawer: outcome, chain (original → follow-ups), and the actions the person may take. */
function PromiseDrawer() {
  const { t } = useTranslation('mf-field');
  const locale = useUi((s) => s.locale);
  const url = useUrlState();
  const id = url.get('drawer') || null;
  const q = usePromise(id);
  const p = q.data ?? null;
  const canCreate = useMfCan('mf.promise.create');
  const canResolve = useMfCan('mf.promise.resolve');
  const act = usePromiseActions();
  const [cancelOpen, setCancelOpen] = useState(false);
  const [resolveOpen, setResolveOpen] = useState(false);
  const [followOpen, setFollowOpen] = useState(false);
  const name = pickText(p?.customer?.name, locale);
  const money = p ? formatMoney(p.promisedAmountPoisha) : '';
  const day = p ? formatDate(p.promisedDate) : '';
  const r = p ? ratio(p) : 0;
  const reasonText = p?.status === 'cancelled' ? [p.reasonCode ? t(`promises.reasonCode.${p.reasonCode}`, { defaultValue: p.reasonCode }) : '', p.cancelReason ?? ''].filter(Boolean).join(' · ') : '';

  return (
    <>
      <Drawer
        open={!!id}
        onOpenChange={(o) => !o && url.set({ drawer: null })}
        title={p ? <span lang={locale}>{name}</span> : ''}
        subtitle={p?.customer?.code}
        headerExtra={p ? <PromiseBadge status={p.status} /> : undefined}
        footer={p ? (
          <>
            {p.status === 'open' && canCreate && <Button variant="destructive" onClick={() => setCancelOpen(true)} data-testid="promise-cancel">{t('promises.cancel.action')}</Button>}
            {(p.status === 'open' || needsFollowUp(p)) && canResolve && <Button variant="secondary" onClick={() => setResolveOpen(true)} data-testid="promise-resolve">{t('promises.resolve.action')}</Button>}
            {needsFollowUp(p) && canCreate && <Button variant="primary" onClick={() => setFollowOpen(true)} data-testid="promise-follow-up"><Plus className="size-4" aria-hidden />{t('promises.followUp.action')}</Button>}
            <Link href={`/mf/customers/view/?id=${p.customerId}`} className="ms-auto inline-flex h-10 items-center gap-1.5 rounded-sm px-3 text-sm font-medium text-primary hover:bg-surface-hover">{t('promises.drawer.openMember')}<ArrowRight className="size-4 rtl:rotate-180" aria-hidden /></Link>
          </>
        ) : undefined}
      >
        {q.error ? <ErrorBanner error={q.error} onRetry={() => q.refetch()} /> : null}
        {p && (
          <div className="space-y-5">
            <div className="rounded-md border border-line px-4 py-3.5">
              <p className="text-xs font-medium text-fg-tertiary">{t('promises.drawer.promised')}</p>
              <MoneyText poisha={p.promisedAmountPoisha} className="text-xl font-semibold" />
              <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-surface-hover" role="img" aria-label={formatPercent(r)}>
                <div className="h-full rounded-full bg-st-paid" style={{ width: `${r * 100}%` }} />
              </div>
              <p className="mt-1.5 flex flex-wrap items-center gap-x-3 text-sm">
                <span className="text-st-paid">{t('promises.drawer.collected', { paid: formatMoney(p.paidTowardPoisha), pct: formatPercent(r) })}</span>
                {(p.shortfallPoisha ?? 0) > 0 && p.status !== 'open' && <span className="font-medium text-danger">{t('promises.drawer.shortfall', { amount: formatMoney(p.shortfallPoisha ?? 0) })}</span>}
              </p>
            </div>
            {(p.daysLate ?? 0) > 0 && (p.status === 'open' || p.status === 'broken' || p.status === 'partially_kept') && (
              <p className="flex items-center gap-2 rounded-sm bg-danger-bg px-3 py-2 text-sm text-danger"><AlarmClock className="size-4 shrink-0" aria-hidden />{t('promises.drawer.late', { n: formatNumber(p.daysLate ?? 0) })}</p>
            )}
            <DescList items={[
              { label: t('promises.cols.date'), value: day },
              { label: t('promises.drawer.staff'), value: pickText(p.createdBy?.name, locale) || '—' },
              { label: t('promises.drawer.branch'), value: pickText(p.branch?.name, locale) || p.branch?.code || '—' },
              { label: t('promises.drawer.made'), value: p.createdAt ? formatDateTime(p.createdAt) : '—' },
              ...(p.closedAt ? [{ label: t('promises.drawer.closed'), value: formatDateTime(p.closedAt) }] : []),
              ...(p.status === 'cancelled' ? [{ label: t('promises.drawer.cancelledBy'), value: pickText(p.cancelledBy?.name, locale) || '—' }, { label: t('promises.drawer.reason'), value: reasonText || '—', full: true }] : []),
              ...(p.status === 'resolved' ? [
                { label: t('promises.drawer.resolvedBy'), value: pickText(p.resolvedBy?.name, locale) || '—' },
                { label: t('promises.drawer.resolvedFrom'), value: p.resolvedFrom ? t(`promises.s.${p.resolvedFrom}`, { defaultValue: p.resolvedFrom }) : '—' },
                { label: t('promises.drawer.reason'), value: [p.reasonCode ? t(`promises.reasonCode.${p.reasonCode}`, { defaultValue: p.reasonCode }) : '', p.resolveNote ?? ''].filter(Boolean).join(' · ') || '—', full: true },
              ] : []),
            ]} />
            {p.chain.length > 1 && (
              <section aria-label={t('promises.chain.title')}>
                <h3 className="mb-2 text-sm font-semibold text-fg-secondary">{t('promises.chain.title')}</h3>
                <Chain chain={p.chain} currentId={p.id} onPick={(cid) => url.set({ drawer: cid }, { push: true })} />
              </section>
            )}
            {p.note && (
              <section>
                <h3 className="mb-1 text-sm font-semibold text-fg-secondary">{t('promises.drawer.note')}</h3>
                <p className="text-base text-fg" lang={/[ঀ-৿]/.test(p.note) ? 'bn' : 'en'}>{p.note}</p>
              </section>
            )}
          </div>
        )}
      </Drawer>

      {p && (
        <>
          <ReasonDialog
            open={cancelOpen} onOpenChange={setCancelOpen} destructive minLength={5}
            title={t('promises.cancel.title')} description={t('promises.cancel.desc', { name, amount: money, date: day })}
            codes={CANCEL_CODES.map((c) => [c, t(`promises.cancel.codes.${c}`)] as [string, string])} codeLabel={t('promises.cancel.reasonLabel')}
            confirmLabel={t('promises.cancel.action')}
            onSubmit={async ({ reason, reasonCode }) => { await act.cancel.mutateAsync({ id: p.id, reason, reasonCode }); toast.success(t('promises.cancel.done')); }}
          />
          <ReasonDialog
            open={resolveOpen} onOpenChange={setResolveOpen} minLength={5}
            title={t('promises.resolve.title')} description={t('promises.resolve.desc', { name, amount: money, date: day })}
            codes={RESOLVE_CODES.map((c) => [c, t(`promises.resolve.codes.${c}`)] as [string, string])} codeLabel={t('promises.cancel.reasonLabel')}
            confirmLabel={t('promises.resolve.action')}
            onSubmit={async ({ reason, reasonCode }) => { await act.resolve.mutateAsync({ id: p.id, note: reason, reasonCode }); toast.success(t('promises.resolve.done')); }}
          />
          <FollowUpDialog open={followOpen} onOpenChange={setFollowOpen} p={p} onCreated={(nid) => url.set({ drawer: nid }, { push: true })} />
        </>
      )}
    </>
  );
}

/** Original first, each follow-up under it; the open one is marked. Status is colour + icon + word. */
function Chain({ chain, currentId, onPick }: { chain: MfPromiseRow[]; currentId: string; onPick: (id: string) => void }) {
  const { t } = useTranslation('mf-field');
  const locale = useUi((s) => s.locale);
  return (
    <ol className="space-y-0" data-testid="promise-chain">
      {chain.map((c, i) => {
        const on = c.id === currentId;
        const look = PROMISE_LOOK[c.status];
        return (
          <li key={c.id} className="relative flex gap-2 pb-2 last:pb-0" aria-current={on ? 'step' : undefined}>
            <span className="flex w-5 shrink-0 flex-col items-center pt-3" aria-hidden>
              <span className={cn('size-2.5 rounded-full ring-2 ring-surface', on ? 'bg-primary' : c.status === 'broken' ? 'bg-danger' : c.status === 'kept' ? 'bg-success' : 'bg-fg-disabled')} />
              {i < chain.length - 1 && <span className="mt-1 w-px flex-1 bg-line" />}
            </span>
            <button type="button" disabled={on} onClick={() => onPick(c.id)} className={cn('flex min-w-0 flex-1 flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-md border px-3 py-2 text-start', on ? 'border-primary/40 bg-primary-subtle' : 'border-line bg-surface hover:bg-surface-hover')}>
              <span className="min-w-0">
                <span className="block text-xs text-fg-tertiary">{t('promises.chain.attempt', { n: formatNumber(c.attempt ?? i + 1) })} · {formatDate(c.promisedDate, { withYear: false })} · {pickText(c.createdBy?.name, locale)}</span>
                <MoneyText poisha={c.promisedAmountPoisha} className="text-sm font-semibold" />
                {c.paidTowardPoisha > 0 && c.status !== 'kept' && <span className="ms-1.5 text-xs text-st-paid">{t('promises.collectedOf', { paid: formatMoney(c.paidTowardPoisha) })}</span>}
              </span>
              <Badge tone={look.tone} icon={look.icon}>{t(`promises.s.${c.status}`)}</Badge>
            </button>
          </li>
        );
      })}
    </ol>
  );
}

/** The next promise of a broken or partly kept one: new date and amount, same member and loan; one key per opening. */
function FollowUpDialog({ open, onOpenChange, p, onCreated }: { open: boolean; onOpenChange: (o: boolean) => void; p: MfPromiseRow; onCreated: (id: string) => void }) {
  const { t } = useTranslation('mf-field');
  const locale = useUi((s) => s.locale);
  const { followUp } = usePromiseActions();
  const today = todayDhaka();
  const [clientId, setClientId] = useState(() => crypto.randomUUID());
  const [date, setDate] = useState(addDays(today, 3));
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [errors, setErrors] = useState<{ amount?: string; date?: string }>({});
  const [other, setOther] = useState(false);
  const picks: [string, string][] = [['today', today], ['tomorrow', addDays(today, 1)], ['d3', addDays(today, 3)], ['d7', addDays(today, 7)]];
  const reset = () => { setClientId(crypto.randomUUID()); setDate(addDays(today, 3)); setAmount(''); setNote(''); setErrors({}); setOther(false); followUp.reset(); };
  const submit = async () => {
    const e: typeof errors = {};
    if (!amount || Number(amount) <= 0) e.amount = t('promises.followUp.errAmount');
    if (!date || date < today) e.date = t('promises.followUp.errDate');
    setErrors(e);
    if (Object.keys(e).length) return;
    const made = await followUp.mutateAsync({ clientId, customerId: p.customerId, loanId: p.loanId ?? '', followUpOf: p.id, promisedDate: date, promisedAmountPoisha: Math.round(Number(amount) * 100), ...(note ? { note } : {}) });
    toast.success(t('promises.followUp.created'));
    reset();
    onOpenChange(false);
    if (made?.id) onCreated(made.id);
  };
  return (
    <Dialog
      open={open}
      onOpenChange={(o) => { if (!o) reset(); onOpenChange(o); }}
      title={t('promises.followUp.title')}
      description={t('promises.followUp.desc', { name: pickText(p.customer?.name, locale), date: formatDate(p.promisedDate), amount: formatMoney(p.promisedAmountPoisha), n: formatNumber((p.attempt ?? 1) + 1) })}
      footer={<><Button variant="secondary" onClick={() => { reset(); onOpenChange(false); }}>{t('actions.back', { ns: 'common' })}</Button><Button variant="primary" loading={followUp.isPending} onClick={submit} data-testid="follow-up-save">{t('promises.followUp.confirm')}{amount && Number(amount) > 0 ? ` · ${formatMoney(Math.round(Number(amount) * 100))}` : ''}</Button></>}
    >
      <div className="space-y-4 pb-2">
        {followUp.error ? <ErrorBanner error={followUp.error} /> : null}
        <div className="rounded-md border border-line bg-surface-subtle px-3 py-2.5 text-xs text-fg-secondary">{t('promises.followUp.was', { date: formatDate(p.promisedDate), amount: formatMoney(p.promisedAmountPoisha), paid: formatMoney(p.paidTowardPoisha) })}</div>
        <Field label={t('promises.followUp.amount')} help={t('promises.followUp.amountHelp')} error={errors.amount} required>
          {(id, desc) => <Input id={id} aria-describedby={desc} type="number" min={1} step="0.01" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} aria-invalid={!!errors.amount} />}
        </Field>
        <Field label={t('promises.followUp.date')} error={errors.date} required>
          {(id, desc) => (
            <div className="space-y-2">
              <div className="flex flex-wrap gap-2" role="group" aria-label={t('promises.followUp.date')}>
                {picks.map(([k, d]) => <FilterChip key={k} selected={!other && date === d} onClick={() => { setDate(d); setOther(false); }}>{t(`promises.followUp.pick.${k}`)}</FilterChip>)}
                <FilterChip selected={other} onClick={() => setOther(true)}>{t('promises.followUp.pick.other')}</FilterChip>
              </div>
              {other && <Input id={id} aria-describedby={desc} type="date" min={today} max={addDays(today, 60)} value={date} onChange={(e) => setDate(e.target.value)} aria-invalid={!!errors.date} />}
              <p className="tabular text-sm text-fg-secondary">{formatDate(date)}</p>
            </div>
          )}
        </Field>
        <Field label={t('promises.followUp.note')}>{(id) => <Textarea id={id} value={note} onChange={(e) => setNote(e.target.value)} rows={2} />}</Field>
      </div>
    </Dialog>
  );
}
