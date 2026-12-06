'use client';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { AlertTriangle, Banknote, CalendarClock, Copy, Download, ExternalLink, Landmark, MoreHorizontal, SearchX, User, Wallet } from 'lucide-react';
import { MfPage } from '@/features/mf-session';
import { useMfCan, useMfSession } from '@/shared/auth/mf-session';
import { useUrlState, oneOf } from '@/shared/lib/url-state';
import { parsePage, pageCountOf } from '@/shared/lib/pages';
import { downloadCsv, toCsv } from '@/shared/lib/csv';
import { formatDate, formatMoneyCompact, formatNumber, pickText } from '@/shared/lib/format';
import { PageHeader } from '@/shared/ui/page';
import { Badge } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';
import { DataTable, type Column } from '@/shared/ui/data-table';
import { DateRangeFilter, useDateRange } from '@/shared/ui/date-range-filter';
import { Select, SearchInput } from '@/shared/ui/form';
import { EmptyState } from '@/shared/ui/feedback';
import { MoneyText } from '@/shared/ui/money';
import { StatStrip } from '@/shared/ui/stat-strip';
import { DropdownContent, DropdownItem, DropdownMenu, DropdownTrigger, FilterChip } from '@/shared/ui/primitives';
import { useAllLoans } from '../api/list-hooks';
import { LOAN_SORTS, nextDueOf, sortLoans, totalsOf } from '../model/loan-row';

const STATUSES = ['active', 'paid_off', 'closed', 'written_off', 'cancelled', 'all'] as const;
const FLAGS = ['overdue', 'maturedUnpaid', 'dueToday'] as const;
const SIZES = [25, 50, 100] as const;
const DEFAULT_SORT = '-daysOverdue';
const PRESETS = ['all', 'today', 'next7', 'next15', 'month', 'lastMonth', '30d'] as const;

export function LoansPage() {
  return <MfPage permission="mf.loan.view" flag="mf.module.customers"><Inner /></MfPage>;
}

function Inner() {
  const { t } = useTranslation('mf-loans');
  const router = useRouter();
  const url = useUrlState();
  const me = useMfSession((s) => s.me);
  const canExport = useMfCan('mf.customer.export');
  const range = useDateRange({ presets: PRESETS, fallback: 'all' });

  const qParam = url.get('q');
  const status = oneOf(url.get('status'), STATUSES, 'active');
  const branchId = url.get('br');
  const flags = url.getList('f').filter((f): f is (typeof FLAGS)[number] => (FLAGS as readonly string[]).includes(f));
  const sort = url.get('sort') && (LOAN_SORTS as readonly string[]).includes(url.get('sort').replace(/^-/, '')) ? url.get('sort') : DEFAULT_SORT;
  const size = Number(oneOf(url.get('size') || '50', ['25', '50', '100'], '50'));
  const page = parsePage(url.get('page'));

  const [q, setQ] = useState(qParam);
  useEffect(() => setQ(qParam), [qParam]);
  useEffect(() => {
    const id = setTimeout(() => q !== qParam && url.set({ q: q || null, page: null }), 300);
    return () => clearTimeout(id);
  }, [q, qParam, url]);

  const res = useAllLoans({ q: qParam || undefined, branchId: branchId || undefined, status: status === 'all' ? undefined : status, maturityFrom: range.from || undefined, maturityTo: range.to || undefined });
  const branchCode = (id: string) => me?.branches.find((b) => b.id === id)?.code ?? '';
  const all = res.data?.items;

  const chipCounts = useMemo(() => ({ overdue: all?.filter((l) => l.daysOverdue > 0).length ?? 0, maturedUnpaid: all?.filter((l) => l.maturedUnpaid).length ?? 0, dueToday: all?.filter((l) => l.dueToday).length ?? 0 }), [all]);
  const filteredRows = useMemo(() => {
    if (!all) return undefined;
    const keep = all.filter((l) => (!flags.includes('overdue') || l.daysOverdue > 0) && (!flags.includes('maturedUnpaid') || l.maturedUnpaid) && (!flags.includes('dueToday') || l.dueToday));
    return sortLoans(keep, sort);
  }, [all, flags.join(','), sort]); // eslint-disable-line react-hooks/exhaustive-deps
  const totals = useMemo(() => totalsOf(filteredRows ?? []), [filteredRows]);
  const rows = filteredRows?.slice((page - 1) * size, page * size);
  const filtered = !!(qParam || branchId || flags.length || status !== 'active' || range.choice !== 'all');
  const set = (patch: Record<string, string | string[] | null>) => url.set({ page: null, ...patch });
  const toggle = (f: (typeof FLAGS)[number]) => set({ f: flags.includes(f) ? flags.filter((x) => x !== f) : [...flags, f] });
  const clearAll = () => { setQ(''); url.set({ q: null, br: null, status: null, f: null, range: null, from: null, to: null, page: null }); };
  const open = (id: string) => router.push(`/mf/loans/view/?id=${id}`);

  const doExport = () => {
    if (!filteredRows) return;
    const csv = toCsv(
      [t('cols.loanNo'), t('cols.customer'), t('cols.memberCode'), t('cols.branch'), t('cols.takenOn'), t('cols.maturity'), t('cols.principal'), t('cols.outstanding'), t('cols.arrears'), t('cols.daysOverdue'), t('cols.status'), t('cols.nextDue')],
      filteredRows.map((l) => [l.loanNo, pickText(l.customer.name), l.customer.code, branchCode(l.branchId), l.takenOn, l.maturityDate, l.principalPoisha / 100, l.outstandingPoisha / 100, l.arrearsPoisha / 100, l.daysOverdue, t(`s.${l.status}`), nextDueOf(l) ?? '']),
    );
    downloadCsv(`loans-${new Date().toISOString().slice(0, 10)}.csv`, csv);
    toast.success(t('list.exported', { n: formatNumber(filteredRows.length) }));
  };

  type Row = NonNullable<typeof rows>[number];
  const columns: Column<Row>[] = [
    { id: 'loanNo', header: t('cols.loanNo'), priority: 1, sortKey: 'loanNo', mobile: 'subtitle', cell: (l) => <Link href={`/mf/loans/view/?id=${l.id}`} onClick={(e) => e.stopPropagation()} className="font-mono text-xs font-medium text-primary hover:underline">{l.loanNo}</Link> },
    {
      id: 'customer', header: t('cols.customer'), priority: 1, sortKey: 'name', mobile: 'title',
      cell: (l) => (
        <div className="min-w-0">
          <Link href={`/mf/customers/view/?id=${l.customer.id}`} onClick={(e) => e.stopPropagation()} className="block max-w-[220px] truncate font-medium text-fg hover:text-primary">{pickText(l.customer.name)}</Link>
          <span className="block font-mono text-xs text-fg-tertiary">{l.customer.code}</span>
        </div>
      ),
    },
    { id: 'branch', header: t('cols.branch'), priority: 3, cell: (l) => branchCode(l.branchId) },
    { id: 'takenOn', header: t('cols.takenOn'), priority: 3, sortKey: 'takenOn', cell: (l) => formatDate(l.takenOn) },
    { id: 'maturity', header: t('cols.maturity'), priority: 2, sortKey: 'maturityDate', mobile: 'meta', cell: (l) => <span className={l.maturedUnpaid ? 'font-medium text-st-overdue' : undefined}>{formatDate(l.maturityDate)}</span> },
    { id: 'principal', header: t('cols.principal'), priority: 3, align: 'end', sortKey: 'principalPoisha', cell: (l) => <MoneyText poisha={l.principalPoisha} /> },
    { id: 'outstanding', header: t('cols.outstanding'), priority: 1, align: 'end', sortKey: 'outstandingPoisha', mobile: 'amount', cell: (l) => <MoneyText poisha={l.outstandingPoisha} className="font-medium" /> },
    { id: 'arrears', header: t('cols.arrears'), priority: 2, align: 'end', sortKey: 'arrearsPoisha', cell: (l) => (l.arrearsPoisha > 0 ? <span className="inline-flex items-center gap-1 font-medium text-st-overdue"><AlertTriangle className="size-3.5" aria-hidden /><MoneyText poisha={l.arrearsPoisha} /></span> : <span className="text-fg-tertiary">—</span>) },
    { id: 'daysOverdue', header: t('cols.daysOverdue'), priority: 2, align: 'end', sortKey: 'daysOverdue', mobile: 'meta', cell: (l) => (l.daysOverdue > 0 ? <span className="font-medium text-st-overdue">{t('list.days', { n: formatNumber(l.daysOverdue) })}</span> : <span className="text-fg-tertiary">—</span>) },
    {
      id: 'status', header: t('cols.status'), priority: 1, mobile: 'badges',
      cell: (l) => (l.maturedUnpaid ? <Badge tone="danger">{t('maturedUnpaid')}</Badge> : <Badge tone={l.status === 'active' ? 'success' : l.status === 'written_off' ? 'warning' : 'neutral'}>{t(`s.${l.status}`)}</Badge>),
    },
    { id: 'nextDue', header: t('cols.nextDue'), priority: 3, mobile: 'meta', cell: (l) => { const d = nextDueOf(l); return d ? formatDate(d, { withYear: false }) : <span className="text-fg-tertiary">—</span>; } },
    {
      id: 'actions', header: '', priority: 1, hideable: false, width: '48px',
      cell: (l) => (
        <DropdownMenu>
          <DropdownTrigger asChild>
            <Button variant="ghost" size="icon-sm" aria-label={t('list.rowMenu', { no: l.loanNo })} onClick={(e) => e.stopPropagation()}><MoreHorizontal className="size-4" aria-hidden /></Button>
          </DropdownTrigger>
          <DropdownContent>
            <DropdownItem onSelect={() => open(l.id)}><ExternalLink className="size-4" aria-hidden />{t('list.openLoan')}</DropdownItem>
            <DropdownItem onSelect={() => router.push(`/mf/customers/view/?id=${l.customer.id}`)}><User className="size-4" aria-hidden />{t('openCustomer')}</DropdownItem>
            <DropdownItem onSelect={() => { void navigator.clipboard?.writeText(l.loanNo); toast.success(t('list.copied')); }}><Copy className="size-4" aria-hidden />{t('list.copyNo')}</DropdownItem>
          </DropdownContent>
        </DropdownMenu>
      ),
    },
  ];

  const stats = [
    { key: 'loans', label: t('list.kpi.loans'), value: formatNumber(totals.count), icon: <Banknote className="size-3.5" aria-hidden />, hint: res.data?.truncated ? t('list.truncated') : undefined },
    { key: 'principal', label: t('list.kpi.principal'), value: formatMoneyCompact(totals.principalPoisha), icon: <Wallet className="size-3.5" aria-hidden /> },
    { key: 'outstanding', label: t('list.kpi.outstanding'), value: formatMoneyCompact(totals.outstandingPoisha), icon: <Landmark className="size-3.5" aria-hidden /> },
    { key: 'arrears', label: t('list.kpi.arrears'), value: formatMoneyCompact(totals.arrearsPoisha), tone: totals.arrearsPoisha ? ('danger' as const) : ('default' as const), icon: <AlertTriangle className="size-3.5" aria-hidden /> },
    { key: 'overdueLoans', label: t('list.kpi.overdue'), value: formatNumber(totals.overdue), tone: totals.overdue ? ('danger' as const) : ('default' as const), icon: <CalendarClock className="size-3.5" aria-hidden />, hint: t('list.kpi.maturedN', { n: formatNumber(totals.maturedUnpaid) }), onClick: () => toggle('overdue'), active: flags.includes('overdue') },
  ];

  return (
    <>
      <PageHeader
        title={t('title')}
        actions={canExport ? <Button variant="secondary" disabled={!filteredRows?.length} onClick={doExport}><Download className="size-4" aria-hidden />{t('list.export')}</Button> : undefined}
      >
        {filteredRows ? <span className="tabular font-medium text-fg-secondary" data-testid="loan-total">{t('list.totalN', { n: formatNumber(filteredRows.length) })}</span> : null}
        <span>{t('subtitle')}</span>
      </PageHeader>

      <StatStrip stats={stats} loading={res.isLoading} label={t('list.summary')} />

      <div className="mb-3 rounded-lg border border-line bg-surface shadow-e1">
        <div className="flex flex-col gap-2.5 p-3 lg:flex-row lg:flex-wrap lg:items-center">
          <SearchInput value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('search')} aria-label={t('search')} className="lg:w-64" />
          <Select value={status} onChange={(e) => set({ status: e.target.value === 'active' ? null : e.target.value })} aria-label={t('status')}>
            {STATUSES.map((s) => <option key={s} value={s}>{s === 'all' ? t('allStatuses') : t(`s.${s}`)}</option>)}
          </Select>
          <Select value={branchId} onChange={(e) => set({ br: e.target.value || null })} aria-label={t('list.branch')}>
            <option value="">{t('list.allBranches')}</option>
            {(me?.branches ?? []).map((b) => <option key={b.id} value={b.id}>{b.code} · {pickText(b.name)}</option>)}
          </Select>
          <DateRangeFilter value={range} onChange={range.set} label={t('list.maturityRange')} />
          {filtered ? <Button variant="ghost" size="sm" onClick={clearAll}>{t('list.clearFilters')}</Button> : null}
        </div>
        <div role="group" aria-label={t('list.moreFilters')} className="flex flex-wrap items-center gap-2 border-t border-line bg-surface-subtle/60 px-3 py-2.5">
          {FLAGS.map((f) => <FilterChip key={f} selected={flags.includes(f)} count={formatNumber(chipCounts[f])} onClick={() => toggle(f)}>{t(`filters.${f}`)}</FilterChip>)}
        </div>
      </div>

      <DataTable
        tableId="mf-loans"
        caption={t('title')}
        columns={columns}
        rows={rows}
        rowKey={(r) => r.id}
        loading={res.isLoading}
        error={res.error}
        onRetry={() => res.refetch()}
        onRowClick={(r) => open(r.id)}
        sort={sort}
        onSortChange={(s) => set({ sort: s === DEFAULT_SORT ? null : s })}
        empty={<EmptyState icon={filtered ? SearchX : Banknote} title={filtered ? t('list.emptyFiltered') : t('empty')} body={filtered ? t('list.emptyFilteredBody') : undefined} action={filtered ? <Button size="sm" variant="primary" onClick={clearAll}>{t('list.clearFilters')}</Button> : undefined} />}
        pager={{
          page,
          hasPrev: page > 1,
          hasNext: page * size < (filteredRows?.length ?? 0),
          onPrev: () => url.set({ page: page > 2 ? String(page - 1) : null }, { push: true }),
          onNext: () => url.set({ page: String(page + 1) }, { push: true }),
          onPage: (n) => url.set({ page: n > 1 ? String(n) : null }, { push: true }),
          pageCount: pageCountOf(filteredRows?.length ?? 0, size),
          pageSize: size,
          pageSizes: [...SIZES],
          onPageSize: (n) => url.set({ size: n === 50 ? null : String(n), page: null }),
          total: filteredRows?.length,
          rowsOnPage: rows?.length,
        }}
      />
    </>
  );
}
