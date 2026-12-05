'use client';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Ban, Banknote, Calculator, Download, ListFilter, GitMerge, Receipt, ReceiptText, TriangleAlert, X, type LucideIcon } from 'lucide-react';
import { MfPage } from '@/features/mf-session';
import { useMfCan, useMfSession } from '@/shared/auth/mf-session';
import { cn } from '@/shared/lib/cn';
import { useUi } from '@/shared/lib/ui-store';
import { formatDateTime, formatNumber, formatPercent, formatTime, pickText } from '@/shared/lib/format';
import { rangeParams } from '@/shared/lib/date-range';
import { oneOf, useUrlState } from '@/shared/lib/url-state';
import { PageHeader } from '@/shared/ui/page';
import { DataTable, useCursorPager, type Column } from '@/shared/ui/data-table';
import { DateRangeFilter, rangeLabel, useDateRange } from '@/shared/ui/date-range-filter';
import { Badge } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';
import { Card } from '@/shared/ui/card';
import { SearchInput, Select } from '@/shared/ui/form';
import { EmptyState, Skeleton } from '@/shared/ui/feedback';
import { MoneyText } from '@/shared/ui/money';
import { Segmented } from '@/shared/ui/primitives';
import { ALL_CAP, useAllCollections, useCollections, useCollectionsReport, useFieldStaff, useMemberResolver, useMembers } from '../api/hooks';
import { CollectionDrawer } from '../components/collection-drawer';
import { StaffView, daysFromReport, dayRowsOf, staffFromReport, staffRowsOf } from '../components/staff-view';
import { FLAGS, METHOD_COLOR, METHOD_ORDER, STATUSES, kpisOf, matchesSearch, orderedMethods, takaOf, toCsv, type Row } from '../model/collections';

export function CollectionsPage() {
  return <MfPage permission="mf.collection.view" flag="mf.module.collections"><Inner /></MfPage>;
}

const VIEWS = ['list', 'staff'] as const;
const SORTS = ['amount', '-amount', 'recordedAt', '-recordedAt'] as const;

function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function Inner() {
  const { t } = useTranslation('mf-collections');
  const { t: tc } = useTranslation();
  const locale = useUi((s) => s.locale);
  useUi((s) => s.bnDigits);
  const me = useMfSession((s) => s.me);
  const canResolve = useMfCan('mf.collection.resolve');
  const url = useUrlState();
  const range = useDateRange({ reset: ['cursor'] });
  const { from, to } = range;
  const view = oneOf(url.get('view'), VIEWS, 'list');
  const branchId = url.get('branchId');
  const collectorId = url.get('collectorId');
  const method = url.get('method');
  const status = oneOf(url.get('status'), ['', ...STATUSES] as const, '');
  const flag = oneOf(url.get('flag'), ['', ...FLAGS] as const, '');
  const sort = oneOf(url.get('sort'), ['', ...SORTS] as const, '');
  const cursor = url.get('cursor');
  const [limit, setLimit] = useState(25);
  const [search, setSearch] = useState(url.get('q'));
  const [exporting, setExporting] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const pager = useCursorPager(cursor, (c) => url.set({ cursor: c }));
  const resolveMembers = useMemberResolver();

  const filters = { from: from || undefined, to: to || undefined, branchId: branchId || undefined, collectorId: collectorId || undefined, method: method || undefined, status: status || undefined, flag: flag || undefined };
  const list = useCollections({ ...filters, cursor: cursor || undefined, limit });
  const all = useAllCollections(filters);
  const staffList = useFieldStaff();
  const truncated = !!all.data?.truncated;
  const reportQ = { from: from || undefined, to: to || undefined, branchId: branchId || undefined };
  const staffReport = useCollectionsReport({ ...reportQ, groupBy: 'staff' }, view === 'staff' && truncated);
  const dayReport = useCollectionsReport({ ...reportQ, groupBy: 'day' }, view === 'staff' && truncated);

  const pageRows = list.data?.items;
  const members = useMembers(pageRows);
  const memberName = (r: Row) => pickText(r.customer?.name ?? members.get(r.customerId)?.name, locale);
  const set = (patch: Record<string, string | null>) => { pager.reset(); url.set({ ...patch, cursor: null }); };

  const shown = useMemo(() => {
    let rows = (pageRows ?? []).filter((r) => matchesSearch(r, search, memberName));
    if (sort) {
      const desc = sort.startsWith('-');
      const key = sort.replace('-', '') as 'amount' | 'recordedAt';
      rows = [...rows].sort((a, b) => { const x = key === 'amount' ? a.amountPoisha : a.recordedAt; const y = key === 'amount' ? b.amountPoisha : b.recordedAt; return (x < y ? -1 : x > y ? 1 : 0) * (desc ? -1 : 1); });
    }
    return rows;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pageRows, search, sort, members, locale]);

  // KPI strip: the money comes from the server's totals (official); counts and the average from the rows when the period fits
  const totals = list.data?.totals;
  const kpi = all.data && !truncated ? kpisOf(all.data.rows) : null;
  const byMethod = orderedMethods(totals?.byMethod);
  const totalPoisha = totals?.countedPoisha ?? kpi?.totalPoisha ?? 0;
  const loadingKpi = list.isLoading || all.isLoading;

  const branches = me?.branches ?? [];
  const staffOptions = (staffList.data ?? []).filter((u) => !branchId || (u.branchIds ?? []).includes(branchId));
  const collectorKnown = staffOptions.some((u) => u.id === collectorId);
  const collectorName = pickText(staffOptions.find((u) => u.id === collectorId)?.name ?? (staffList.data ?? []).find((u) => u.id === collectorId)?.name ?? all.data?.rows.find((r) => r.collector.id === collectorId)?.collector.name, locale);
  const activeFilters = [branchId, collectorId, method, status, flag, search].filter(Boolean).length;
  const clearAll = () => { setSearch(''); set({ branchId: null, collectorId: null, method: null, status: null, flag: null, q: null }); };

  const sortBy = (s: string) => url.set({ sort: s === sort ? null : s });
  const columns: Column<Row>[] = [
    {
      id: 'member', header: t('cols.member'), priority: 1, mobile: 'title',
      cell: (r) => (
        <div className="min-w-0">
          <span className="block max-w-[220px] truncate font-medium" lang={locale}>{memberName(r) || (members.size || r.customer ? '—' : '…')}</span>
          <span className="block font-mono text-xs text-fg-tertiary">{r.receiptNo}</span>
        </div>
      ),
    },
    { id: 'amount', header: t('cols.amount'), align: 'end', priority: 1, mobile: 'amount', sortKey: 'amount', cell: (r) => <MoneyText poisha={r.amountPoisha} className={cn('font-medium', !r.counted && 'text-fg-tertiary line-through')} /> },
    {
      id: 'status', header: t('cols.status'), priority: 1, mobile: 'badges',
      cell: (r) => <span className="inline-flex flex-wrap items-center gap-1"><Badge tone={r.counted ? 'success' : r.status === 'conflict' ? 'danger' : 'neutral'}>{t(`s.${r.status}`, { defaultValue: r.status })}</Badge>{r.flags.length ? <span className="sm:hidden">{r.flags.slice(0, 2).map((f) => <Badge key={f} tone="warning" className="ms-1">{t(`flag.${f}`, { defaultValue: f })}</Badge>)}</span> : null}</span>,
    },
    { id: 'method', header: t('cols.method'), priority: 2, mobile: 'meta', cell: (r) => <span className="inline-flex items-center gap-1.5"><span className={cn('size-2 rounded-full', METHOD_COLOR[r.method] ?? 'bg-pay-other')} aria-hidden />{tc(`method.${r.method}`, { defaultValue: r.method })}</span> },
    { id: 'collector', header: t('cols.collector'), priority: 2, mobile: 'meta', cell: (r) => <span lang={locale}>{pickText(r.collector.name, locale) || '—'}</span> },
    { id: 'recordedAt', header: t('cols.when'), priority: 3, mobile: 'subtitle', sortKey: 'recordedAt', cell: (r) => (from && from === to ? formatTime(r.recordedAt) : formatDateTime(r.recordedAt)) },
    {
      id: 'flags', header: t('cols.flags'), priority: 4,
      cell: (r) => (r.flags.length ? <span className="inline-flex items-center gap-1"><Badge tone="warning">{t(`flag.${r.flags[0]}`, { defaultValue: r.flags[0] })}</Badge>{r.flags.length > 1 ? <span className="tabular text-xs text-fg-tertiary">+{formatNumber(r.flags.length - 1)}</span> : null}</span> : <span className="text-fg-tertiary">—</span>),
    },
  ];

  const drawer = url.get('drawer');
  const drawerId = drawer.startsWith('collection:') ? drawer.slice(11) : null;
  const drawerRow = pageRows?.find((r) => r.id === drawerId) ?? all.data?.rows.find((r) => r.id === drawerId);

  const periodName = range.choice !== 'custom' ? tc(`range.${range.choice}`) : rangeLabel(range);
  const fileName = (suffix: string) => `collections-${from || 'all'}${to && to !== from ? `_${to}` : ''}${suffix}.csv`;

  async function exportCsv() {
    setExporting(true);
    try {
      if (view === 'staff') {
        const rows = (truncated ? staffFromReport(staffReport.data?.items ?? []) : staffRowsOf(all.data?.rows ?? []));
        download(fileName('-staff'), toCsv([t('cols.staff'), t('cols.receipts'), t('cols.total'), t('cols.share'), t('cols.cash'), t('cols.other'), t('cols.first'), t('cols.last'), t('cols.avg')],
          rows.map((r) => [pickText(r.name, locale), r.count, takaOf(r.totalPoisha), (r.share * 100).toFixed(1), r.partial ? '' : takaOf(r.cashPoisha), r.partial ? '' : takaOf(r.otherPoisha), r.first ?? '', r.last ?? '', takaOf(r.avgPoisha)])));
        toast.success(t('export.done', { n: formatNumber(rows.length) }));
        return;
      }
      const rows = (all.data?.rows ?? []).filter((r) => matchesSearch(r, search, memberName));
      const found = await resolveMembers(rows.filter((r) => !r.customer?.name && !members.has(r.customerId)).map((r) => r.customerId));
      const mem = (r: Row) => r.customer?.name ? r.customer : (members.get(r.customerId) ?? found.get(r.customerId));
      download(fileName(''), toCsv([t('cols.receipt'), t('cols.when'), t('cols.member'), t('drawer.memberCode'), t('cols.collector'), t('cols.method'), t('cols.amount'), t('cols.status'), t('drawer.counted'), t('cols.flags')],
        rows.map((r) => [r.receiptNo, r.recordedAt, pickText(mem(r)?.name, locale), (mem(r) as { code?: string } | undefined)?.code, pickText(r.collector.name, locale), r.method, takaOf(r.amountPoisha), r.status, r.counted ? 1 : 0, r.flags.join(' ')])));
      toast.success(truncated ? t('export.partial', { n: formatNumber(rows.length) }) : t('export.done', { n: formatNumber(rows.length) }));
    } finally {
      setExporting(false);
    }
  }

  const staffRows = truncated ? staffFromReport(staffReport.data?.items ?? []) : staffRowsOf(all.data?.rows ?? []);
  const dayRows = truncated ? daysFromReport(dayReport.data?.items ?? []) : dayRowsOf(all.data?.rows ?? []);

  return (
    <>
      <PageHeader
        title={t('title')}
        print
        actions={
          <>
            <Button variant="secondary" onClick={() => void exportCsv()} disabled={exporting || all.isLoading} aria-label={t('export.csv')}>
              <Download className="size-4" aria-hidden />
              {exporting ? t('export.busy') : t('export.csv')}
            </Button>
            {canResolve ? (
              <Link href="/mf/collections/conflicts/" className="inline-flex h-10 items-center gap-2 rounded-sm border border-line-strong bg-surface px-4 text-base font-medium shadow-e1 hover:bg-surface-hover">
                <GitMerge className="size-4 text-danger" aria-hidden />
                {t('conflictsLink')}
              </Link>
            ) : null}
          </>
        }
      >
        <span>{t('subtitle')}</span>
      </PageHeader>

      <div className="mb-3 flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <DateRangeFilter value={range} onChange={(c, r) => { pager.reset(); range.set(c, r); }} label={t('period')} />
          <Segmented value={view} label={t('viewLabel')} options={VIEWS.map((v) => ({ value: v, label: t(`views.${v}`) }))} onChange={(v) => set({ view: v === 'list' ? null : v })} className="sm:ms-auto" />
        </div>
        <Button variant="secondary" size="sm" className="self-start sm:hidden" aria-expanded={filtersOpen} aria-controls="mfc-filters" onClick={() => setFiltersOpen((o) => !o)}>
          <ListFilter className="size-4" aria-hidden />
          {t('filters')}{activeFilters ? ` (${formatNumber(activeFilters)})` : ''}
        </Button>
        <div id="mfc-filters" className={cn('grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center', filtersOpen ? 'grid' : 'hidden sm:flex')} role="group" aria-label={t('filters')}>
          <Select aria-label={t('branch')} value={branchId} onChange={(e) => set({ branchId: e.target.value || null, collectorId: null })} className="h-9 sm:w-40 [@media(pointer:coarse)]:h-11">
            <option value="">{t('allBranches')}</option>
            {branches.map((b) => <option key={b.id} value={b.id}>{b.code} · {pickText(b.name, locale)}</option>)}
          </Select>
          <Select aria-label={t('collector')} value={collectorId} onChange={(e) => set({ collectorId: e.target.value || null })} className="h-9 sm:w-52 [@media(pointer:coarse)]:h-11" data-testid="collector-select">
            <option value="">{t('allCollectors')}</option>
            {collectorId && !collectorKnown ? <option value={collectorId}>{collectorName || t('collectorOne')}</option> : null}
            {staffOptions.map((u) => <option key={u.id} value={u.id}>{pickText(u.name, locale)}</option>)}
          </Select>
          <Select aria-label={t('method')} value={method} onChange={(e) => set({ method: e.target.value || null })} className="h-9 sm:w-36 [@media(pointer:coarse)]:h-11">
            <option value="">{t('allMethods')}</option>
            {METHOD_ORDER.slice(0, 5).map((m) => <option key={m} value={m}>{tc(`method.${m}`)}</option>)}
          </Select>
          <Select aria-label={t('status')} value={status} onChange={(e) => set({ status: e.target.value || null })} className="h-9 sm:w-40 [@media(pointer:coarse)]:h-11">
            <option value="">{t('allStatuses')}</option>
            {STATUSES.map((s) => <option key={s} value={s}>{t(`s.${s}`)}</option>)}
          </Select>
          <Select aria-label={t('flagFilter')} value={flag} onChange={(e) => set({ flag: e.target.value || null })} className="h-9 sm:w-44 [@media(pointer:coarse)]:h-11">
            <option value="">{t('allFlags')}</option>
            {FLAGS.map((f) => <option key={f} value={f}>{t(`flag.${f}`)}</option>)}
          </Select>
          {view === 'list' ? (
            <SearchInput
              value={search}
              onChange={(e) => { setSearch(e.target.value); url.set({ q: e.target.value || null }); }}
              placeholder={t('search')}
              aria-label={t('search')}
              title={t('searchNote')}
              className="col-span-2 sm:w-72"
            />
          ) : null}
          {activeFilters > 0 ? (
            <Button variant="ghost" size="sm" onClick={clearAll} className="col-span-2 justify-self-start sm:col-span-1">
              <X className="size-4" aria-hidden />
              {t('clearFilters')}
            </Button>
          ) : null}
        </div>
      </div>

      <section aria-label={t('kpi.total')} className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4" data-testid="kpi-strip">
        <Stat label={t('kpi.total')} sub={`${t('kpi.excludesVoided')} · ${periodName}`} loading={loadingKpi} testId="kpi-total" wide icon={Banknote} tone="success"><MoneyText poisha={totalPoisha} className="text-2xl font-semibold tracking-tight text-success" /></Stat>
        <Stat label={t('kpi.receipts')} loading={loadingKpi} testId="kpi-receipts" icon={ReceiptText} tone="primary">{kpi ? <span className="tabular text-2xl font-semibold">{formatNumber(kpi.receipts)}</span> : <span className="tabular text-2xl font-semibold">{all.data ? t('kpi.atLeast', { n: formatNumber(all.data.rows.filter((r) => r.counted).length) }) : '—'}</span>}</Stat>
        <Stat label={t('kpi.average')} loading={loadingKpi} testId="kpi-average" icon={Calculator} tone="primary">{kpi && kpi.receipts ? <MoneyText poisha={kpi.avgPoisha} className="text-2xl font-semibold" /> : <span className="text-2xl font-semibold text-fg-tertiary">—</span>}</Stat>
        <Stat label={t('kpi.voided')} loading={loadingKpi} testId="kpi-voided" icon={Ban} tone={kpi && kpi.voided > 0 ? 'danger' : 'neutral'} wide2>{kpi ? <span className="tabular text-2xl font-semibold">{formatNumber(kpi.voided)}</span> : <span className="text-2xl font-semibold text-fg-tertiary">—</span>}</Stat>
        <Card className="col-span-2 p-4 lg:col-span-4" data-testid="kpi-methods">
          <div className="text-sm font-medium text-fg-secondary">{t('kpi.byMethod')}</div>
          {loadingKpi ? <Skeleton className="mt-3 h-6 w-full" /> : byMethod.length === 0 ? <div className="mt-2 text-sm text-fg-tertiary">—</div> : (
            <>
              <div className="mt-3 flex h-2.5 gap-0.5 overflow-hidden rounded-xs" role="img" aria-label={byMethod.map((x) => `${tc(`method.${x.method}`, { defaultValue: x.method })} ${formatPercent(x.share)}`).join(', ')}>
                {byMethod.map((x) => <div key={x.method} className={cn('h-full', METHOD_COLOR[x.method] ?? 'bg-pay-other')} style={{ width: `${x.share * 100}%` }} />)}
              </div>
              <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1">
                {byMethod.map((x) => (
                  <li key={x.method}>
                    <button type="button" aria-pressed={method === x.method} onClick={() => set({ method: method === x.method ? null : x.method })} className={cn('flex min-h-9 items-center gap-2 rounded-sm px-1 text-sm hover:text-primary [@media(pointer:coarse)]:min-h-11', method === x.method && 'font-semibold text-primary')}>
                      <span className={cn('size-2.5 rounded-full', METHOD_COLOR[x.method] ?? 'bg-pay-other')} aria-hidden />
                      <span className="text-fg-secondary">{tc(`method.${x.method}`, { defaultValue: x.method })}</span>
                      <MoneyText poisha={x.poisha} className="font-medium text-fg" />
                      <span className="tabular text-xs text-fg-tertiary">{formatPercent(x.share)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </Card>
      </section>
      {truncated ? (
        <div role="status" className="mb-4 flex items-start gap-2 rounded-md border border-warning/30 bg-warning-bg px-4 py-3 text-sm">
          <TriangleAlert className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden />
          {t('kpi.partial', { n: formatNumber(ALL_CAP) })}
        </div>
      ) : null}

      {collectorId ? (
        <p className="mb-3 text-sm text-fg-secondary" data-testid="collector-chip">
          {t('collector')}: <span className="font-medium text-fg" lang={locale}>{collectorName || t('collectorOne')}</span>
        </p>
      ) : null}

      {view === 'staff' ? (
        <StaffView
          staff={staffRows}
          days={dayRows}
          loading={truncated ? staffReport.isLoading || dayReport.isLoading : all.isLoading}
          error={all.error ?? staffReport.error}
          onRetry={() => void all.refetch()}
          listTotal={totals?.countedPoisha}
          limited={truncated}
          multiDay={!!from && from !== to}
          currentStaffId={collectorId}
          onPickStaff={(id) => set({ collectorId: id, view: null })}
          onPickDay={(d) => { pager.reset(); url.set({ ...rangeParams('custom', { from: d, to: d }, range.fallback), view: null, cursor: null }); }}
        />
      ) : (
        <>
          <DataTable
            tableId="mf-collections"
            caption={t('title')}
            columns={columns}
            rows={shown}
            rowKey={(r) => r.id}
            loading={list.isLoading}
            error={list.error}
            onRetry={() => void list.refetch()}
            sort={sort}
            onSortChange={sortBy}
            activeRowKey={drawerId}
            onRowClick={(r) => url.set({ drawer: `collection:${r.id}` }, { push: true })}
            pager={{
              page: pager.page, hasPrev: pager.hasPrev, hasNext: !!list.data?.nextCursor, onPrev: pager.prev, onNext: () => pager.next(list.data?.nextCursor),
              pageSize: limit, onPageSize: (n) => { pager.reset(); setLimit(n); url.set({ cursor: null }); }, rowsOnPage: shown.length, busy: list.isFetching,
            }}
            empty={<EmptyState icon={Receipt} title={search ? t('noMatch') : t('empty')} />}
          />
          {search ? <p className="mt-2 text-xs text-fg-tertiary">{t('searchNote')}</p> : null}
        </>
      )}
      <CollectionDrawer id={drawerId} listRow={drawerRow} member={drawerRow ? members.get(drawerRow.customerId) : undefined} onClose={() => url.set({ drawer: null })} />
    </>
  );
}

const TONE: Record<string, string> = { success: 'bg-success-bg text-success', primary: 'bg-primary-subtle text-primary-subtle-fg', danger: 'bg-danger-bg text-danger', neutral: 'bg-surface-hover text-fg-secondary' };
function Stat({ label, sub, loading, children, testId, wide, wide2, icon: Icon, tone }: { label: string; sub?: string; loading: boolean; children: React.ReactNode; testId: string; wide?: boolean; wide2?: boolean; icon: LucideIcon; tone: string }) {
  return (
    <Card className={cn('p-4', (wide || wide2) && 'col-span-2 lg:col-span-1')} data-testid={testId}>
      <div className="flex items-center gap-2 text-sm font-medium text-fg-secondary">
        <span className={cn('grid size-7 place-items-center rounded-sm', TONE[tone])}><Icon className="size-4" aria-hidden /></span>
        {label}
      </div>
      <div className="mt-2 min-h-8">{loading ? <Skeleton className="h-7 w-28" /> : children}</div>
      {sub ? <div className="mt-1 truncate text-xs text-fg-tertiary" title={sub}>{sub}</div> : null}
    </Card>
  );
}
