'use client';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { AlertTriangle, CalendarClock, Copy, Download, ExternalLink, Landmark, Map as MapIcon, MapPin, MapPinOff, MoreHorizontal, Plus, SearchX, UserPlus, Users } from 'lucide-react';
import { MfPage } from '@/features/mf-session';
import { useMfCan, useMfSession } from '@/shared/auth/mf-session';
import { useUrlState, listOf, oneOf } from '@/shared/lib/url-state';
import { parsePage, pageCountOf } from '@/shared/lib/pages';
import { downloadCsv, toCsv } from '@/shared/lib/csv';
import { formatDate, formatMoneyCompact, formatNumber, pickText } from '@/shared/lib/format';
import { PageHeader } from '@/shared/ui/page';
import { Button } from '@/shared/ui/button';
import { DataTable, type Column } from '@/shared/ui/data-table';
import { Select, SearchInput } from '@/shared/ui/form';
import { Dialog } from '@/shared/ui/overlay';
import { EmptyState } from '@/shared/ui/feedback';
import { MoneyText } from '@/shared/ui/money';
import { StatStrip } from '@/shared/ui/stat-strip';
import { DropdownContent, DropdownItem, DropdownMenu, DropdownTrigger, FilterChip } from '@/shared/ui/primitives';
import { useCustomerMutations, type CustomerFilters, type MfCustomerListItem } from '../api/hooks';
import { SamityFilter } from '../components/samity-filter';
import { samityLabel, samityOf, useBranchSamities } from '../api/samity';
import { fetchAllCustomers, useCustomerCounts, useCustomerPageQuery, useFieldStaff } from '../api/list-hooks';
import { PayFilter, PayStateBadge } from '../components/pay-state';
import { MF_PAY_STATES, PS_CLASS, isMfPay } from '../model/pay';
import { maskPhone } from '../model/mask';

const FLAGS = ['overdue', 'noLocation'] as const;
const STATUSES = ['active', 'inactive', 'closed', 'all'] as const;
/** The server orders by these four only, one direction each (see the gaps in the PR). */
const SORT_API: Record<string, string> = { name: 'name', daysOverdue: '-daysOverdue', outstandingPoisha: '-outstandingPoisha', maturityDate: 'maturityDate' };
const SORTS = Object.values(SORT_API);
const SIZES = [25, 50, 100] as const;

export function CustomersPage() {
  return <MfPage permission="mf.customer.view" flag="mf.module.customers"><Inner /></MfPage>;
}

const assigneeOf = (c: MfCustomerListItem) => (c as unknown as { assignee?: { id: string; name: { bn: string; en?: string } } | null }).assignee ?? null;

function Inner() {
  const { t } = useTranslation('mf-customers');
  const router = useRouter();
  const url = useUrlState();
  const me = useMfSession((s) => s.me);
  const canCreate = useMfCan('mf.customer.create');
  const canAssign = useMfCan('mf.customer.edit');
  const canExport = useMfCan('mf.customer.export');

  const qParam = url.get('q');
  const branchId = url.get('br');
  const assigneeId = url.get('assignee');
  const samityParam = url.get('samity');
  const samityIds = useMemo(() => samityParam.split(',').filter(Boolean), [samityParam]);
  const status = oneOf(url.get('status'), STATUSES, 'active');
  const pay = listOf(url.getList('pay'), MF_PAY_STATES);
  const flags = listOf(url.getList('f'), FLAGS);
  const sort = oneOf(url.get('sort'), SORTS as readonly string[] as readonly string[], '');
  const size = Number(oneOf(url.get('size') || '50', ['25', '50', '100'], '50'));
  const page = parsePage(url.get('page'));

  const [q, setQ] = useState(qParam);
  useEffect(() => setQ(qParam), [qParam]);
  useEffect(() => {
    const id = setTimeout(() => q !== qParam && url.set({ q: q || null, page: null }), 300);
    return () => clearTimeout(id);
  }, [q, qParam, url]);

  const base: CustomerFilters = useMemo(() => ({ q: qParam || undefined, branchId: branchId || undefined, assigneeId: assigneeId || undefined, samityId: samityIds.length ? samityIds.join(',') : undefined, status: status === 'all' ? undefined : status }), [qParam, branchId, assigneeId, samityIds, status]);
  const filters: CustomerFilters = { ...base, payState: pay, ...Object.fromEntries(flags.map((f) => [f, true])), sort: sort || undefined };
  const res = useCustomerPageQuery({ ...filters, offset: (page - 1) * size, limit: size });
  const counts = useCustomerCounts(base);
  const samityOptions = useBranchSamities(branchId);
  const staff = useFieldStaff(true);
  const m = useCustomerMutations();

  const rows = res.data?.items;
  const total = res.data?.total;
  const filtered = !!(qParam || branchId || assigneeId || samityIds.length || pay.length || flags.length || status !== 'active');
  const set = (patch: Record<string, string | string[] | null>) => url.set({ page: null, ...patch });
  const toggle = <T extends string>(key: string, list: T[], v: T) => set({ [key]: list.includes(v) ? list.filter((x) => x !== v) : [...list, v] });
  const clearAll = () => { setQ(''); url.set({ q: null, br: null, samity: null, assignee: null, pay: null, f: null, status: null, page: null }); };

  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [assignFor, setAssignFor] = useState<string[] | null>(null);
  const [assignee, setAssignee] = useState('');
  const [exporting, setExporting] = useState(false);

  const open = (id: string) => router.push(`/mf/customers/view/?id=${id}`);
  // the map reads the pay chips and the branch (its `branch` key); the other filters do not apply to pins
  const mapQs = new URLSearchParams();
  if (pay.length) mapQs.set('pay', pay.join(','));
  if (branchId) mapQs.set('branch', branchId);
  const mapHref = `/mf/customers/map/${mapQs.toString() ? `?${mapQs.toString()}` : ''}`;

  const doExport = async () => {
    setExporting(true);
    try {
      const all = await fetchAllCustomers(filters);
      const csv = toCsv(
        [t('cols.code'), t('cols.name'), t('cols.father'), t('cols.branch'), t('samity.col'), t('cols.assignee'), t('cols.state'), t('cols.outstanding'), t('cols.arrears'), t('cols.overdue'), t('cols.nextDue'), t('cols.pin'), t('cols.phone')],
        all.map((c) => [c.code, pickText(c.name), c.fatherName, c.branch.code, samityLabel(samityOf(c)), assigneeOf(c) ? pickText(assigneeOf(c)!.name) : '', t(`pay.${c.payState}`, { defaultValue: c.payState }), c.totals.outstandingPoisha / 100, c.totals.arrearsPoisha / 100, c.totals.daysOverdue, c.totals.nextDueDate ?? '', c.location?.status === 'ok' ? t('list.yes') : t('list.no'), maskPhone(c.phone)]),
      );
      downloadCsv(`members-${new Date().toISOString().slice(0, 10)}.csv`, csv);
      toast.success(t('list.exported', { n: formatNumber(all.length) }));
    } catch {
      toast.error(t('list.exportFailed'));
    } finally {
      setExporting(false);
    }
  };

  const columns: Column<MfCustomerListItem>[] = [
    {
      id: 'name', header: t('cols.name'), priority: 1, mobile: 'title', sortKey: 'name',
      cell: (c) => (
        <div className="flex min-w-0 items-center gap-2.5">
          <span className={`h-9 w-[3px] shrink-0 rounded-full ${isMfPay(c.payState) ? PS_CLASS[c.payState].bar : 'bg-line-strong'}`} aria-hidden />
          <div className="min-w-0">
            <Link href={`/mf/customers/view/?id=${c.id}`} className="block max-w-[260px] truncate font-medium text-fg hover:text-primary" onClick={(e) => e.stopPropagation()}>{pickText(c.name)}</Link>
            <span className="block max-w-[260px] truncate text-xs text-fg-tertiary"><span className="font-mono">{c.code}</span>{c.fatherName ? ` · ${c.fatherName}` : ''}</span>
          </div>
        </div>
      ),
    },
    { id: 'state', header: t('cols.state'), priority: 1, mobile: 'badges', cell: (c) => <span className="inline-flex flex-wrap items-center gap-1"><PayStateBadge state={c.payState} />{c.status !== 'active' ? <span className="rounded-xs bg-surface-hover px-1.5 py-0.5 text-xs text-fg-secondary">{t(`list.status.${c.status}`)}</span> : null}</span> },
    { id: 'outstanding', header: t('cols.outstanding'), priority: 1, align: 'end', mobile: 'amount', sortKey: 'outstandingPoisha', cell: (c) => <MoneyText poisha={c.totals.outstandingPoisha} className="font-medium" /> },
    {
      id: 'arrears', header: t('cols.arrears'), priority: 2, align: 'end',
      cell: (c) => (c.totals.arrearsPoisha > 0 ? <span className="inline-flex items-center gap-1 font-medium text-st-overdue"><AlertTriangle className="size-3.5" aria-hidden /><MoneyText poisha={c.totals.arrearsPoisha} /></span> : <span className="text-fg-tertiary">—</span>),
    },
    {
      id: 'overdue', header: t('cols.overdue'), priority: 2, align: 'end', sortKey: 'daysOverdue', mobile: 'meta',
      cell: (c) => (c.totals.daysOverdue ? <span className="font-medium text-st-overdue">{t('list.days', { n: formatNumber(c.totals.daysOverdue) })}</span> : <span className="text-fg-tertiary">—</span>),
    },
    { id: 'nextDue', header: t('cols.nextDue'), priority: 3, sortKey: 'maturityDate', mobile: 'meta', cell: (c) => (c.totals.nextDueDate ? formatDate(c.totals.nextDueDate, { withYear: false }) : <span className="text-fg-tertiary">—</span>) },
    { id: 'branch', header: t('cols.branch'), priority: 3, mobile: 'meta', cell: (c) => c.branch.code },
    {
      id: 'samity', header: t('samity.col'), priority: 3, mobile: 'badges',
      cell: (c) => { const sm = samityOf(c); return sm ? <span className="inline-flex max-w-[200px] items-center truncate rounded-xs max-sm:ms-1.5 bg-surface-hover px-1.5 py-0.5 text-xs text-fg-secondary" data-testid="samity-chip" title={samityLabel(sm)}><span className="truncate">{samityLabel(sm)}</span></span> : <span className="text-fg-tertiary">—</span>; },
    },
    { id: 'assignee', header: t('cols.assignee'), priority: 4, cell: (c) => (assigneeOf(c) ? pickText(assigneeOf(c)!.name) : <span className="text-fg-tertiary">{t('list.unassigned')}</span>) },
    {
      id: 'pin', header: t('cols.pin'), priority: 4,
      cell: (c) => (c.location?.status === 'ok' ? <span className="inline-flex items-center gap-1 text-fg-secondary"><MapPin className="size-3.5" aria-hidden />{t('list.hasPin')}</span> : <span className="inline-flex items-center gap-1 text-warning"><MapPinOff className="size-3.5" aria-hidden />{t('list.noPin')}</span>),
    },
    { id: 'phone', header: t('cols.phone'), priority: 5, mobile: 'subtitle', cell: (c) => <span className="tabular font-mono text-xs" data-testid="phone-masked">{maskPhone(c.phone)}</span> },
    {
      id: 'actions', header: '', priority: 1, hideable: false, width: '48px',
      cell: (c) => (
        <DropdownMenu>
          <DropdownTrigger asChild>
            <Button variant="ghost" size="icon-sm" aria-label={t('list.rowMenu', { name: pickText(c.name) })} onClick={(e) => e.stopPropagation()}><MoreHorizontal className="size-4" aria-hidden /></Button>
          </DropdownTrigger>
          <DropdownContent>
            <DropdownItem onSelect={() => open(c.id)}><ExternalLink className="size-4" aria-hidden />{t('list.open')}</DropdownItem>
            {canAssign ? <DropdownItem onSelect={() => { setAssignee(assigneeOf(c)?.id ?? ''); setAssignFor([c.id]); }}><UserPlus className="size-4" aria-hidden />{t('assign')}</DropdownItem> : null}
            <DropdownItem onSelect={() => { void navigator.clipboard?.writeText(c.code); toast.success(t('list.copied')); }}><Copy className="size-4" aria-hidden />{t('list.copyCode')}</DropdownItem>
          </DropdownContent>
        </DropdownMenu>
      ),
    },
  ];

  const stats = [
    { key: 'members', label: t('kpi.customers'), value: formatNumber(counts.total), icon: <Users className="size-3.5" aria-hidden />, hint: t('list.kpiScope') },
    { key: 'withPin', label: t('kpi.withPin'), value: formatNumber(Math.max(0, counts.total - counts.noLocation)), icon: <MapPin className="size-3.5" aria-hidden />, hint: counts.noLocation ? t('kpi.noPinN', { n: formatNumber(counts.noLocation) }) : undefined },
    { key: 'arrearsCount', label: t('kpi.inArrears'), value: formatNumber(counts.overdue), tone: counts.overdue ? ('danger' as const) : ('default' as const), icon: <AlertTriangle className="size-3.5" aria-hidden />, hint: t('kpi.arrearsSum', { amount: formatMoneyCompact(counts.arrearsPoisha) }), onClick: () => toggle('f', flags, 'overdue'), active: flags.includes('overdue') },
    { key: 'outstanding', label: t('kpi.outstanding'), value: formatMoneyCompact(counts.outstandingPoisha), icon: <Landmark className="size-3.5" aria-hidden /> },
    { key: 'dueToday', label: t('kpi.dueToday'), value: formatNumber(counts.pay.dueToday ?? 0), tone: 'info' as const, icon: <CalendarClock className="size-3.5" aria-hidden />, onClick: () => toggle('pay', pay, 'dueToday'), active: pay.includes('dueToday') },
  ];

  return (
    <>
      <PageHeader
        title={t('title')}
        actions={
          <>
            <Link href={mapHref}><Button variant="secondary"><MapIcon className="size-4" aria-hidden />{t('list.map')}</Button></Link>
            {canExport ? <Button variant="secondary" loading={exporting} onClick={() => void doExport()}><Download className="size-4" aria-hidden />{t('list.export')}</Button> : null}
            {canCreate ? <Link href="/mf/customers/new/"><Button variant="primary"><Plus className="size-4" aria-hidden />{t('new')}</Button></Link> : null}
          </>
        }
      >
        {total != null ? <span className="tabular font-medium text-fg-secondary" data-testid="member-total">{t('list.totalN', { n: formatNumber(total) })}</span> : null}
        <span>{t('subtitle')}</span>
      </PageHeader>

      <StatStrip stats={stats} loading={counts.loading} label={t('list.summary')} />

      <div className="mb-3 rounded-lg border border-line bg-surface shadow-e1">
        <div className="flex flex-col gap-2.5 p-3 lg:flex-row lg:flex-wrap lg:items-center">
          <SearchInput value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('search')} aria-label={t('search')} className="lg:w-80" />
          <Select value={branchId} onChange={(e) => set({ br: e.target.value || null, samity: null })} aria-label={t('branch')}>
            <option value="">{t('allBranches')}</option>
            {(me?.branches ?? []).map((b) => <option key={b.id} value={b.id}>{b.code} · {pickText(b.name)}</option>)}
          </Select>
          {samityOptions.isSuccess || samityIds.length ? <SamityFilter options={samityOptions.data ?? []} selected={samityIds} onChange={(next) => set({ samity: next.length ? next : null })} /> : null}
          <Select value={assigneeId} onChange={(e) => set({ assignee: e.target.value || null })} aria-label={t('assignee')}>
            <option value="">{t('list.allStaff')}</option>
            {(staff.data?.items ?? []).map((u) => <option key={u.id} value={u.id}>{pickText(u.name)}</option>)}
          </Select>
          <Select value={status} onChange={(e) => set({ status: e.target.value === 'active' ? null : e.target.value })} aria-label={t('list.statusLabel')}>
            {STATUSES.map((s) => <option key={s} value={s}>{t(`list.statusOpt.${s}`)}</option>)}
          </Select>
          {filtered ? <Button variant="ghost" size="sm" onClick={clearAll}>{t('list.clearFilters')}</Button> : null}
        </div>
        <div className="space-y-2 border-t border-line bg-surface-subtle/60 px-3 py-2.5">
          <PayFilter selected={pay} counts={counts.pay} onToggle={(s) => toggle('pay', pay, s)} onClear={() => set({ pay: null })} />
          <div role="group" aria-label={t('list.moreFilters')} className="flex flex-wrap items-center gap-2">
            <FilterChip selected={flags.includes('overdue')} count={formatNumber(counts.overdue)} onClick={() => toggle('f', flags, 'overdue')}>{t('list.f.overdue')}</FilterChip>
            <FilterChip selected={flags.includes('noLocation')} count={formatNumber(counts.noLocation)} onClick={() => toggle('f', flags, 'noLocation')}>{t('list.f.noLocation')}</FilterChip>
          </div>
        </div>
      </div>

      <DataTable
        tableId="mf-customers"
        caption={t('title')}
        columns={columns}
        rows={rows}
        rowKey={(r) => r.id}
        loading={res.isLoading}
        error={res.error}
        onRetry={() => res.refetch()}
        onRowClick={(r) => open(r.id)}
        selectable={canAssign}
        selection={picked}
        onSelectionChange={setPicked}
        bulkBar={<Button size="sm" variant="primary" onClick={() => { setAssignee(''); setAssignFor([...picked]); }}><UserPlus className="size-3.5" aria-hidden />{t('assign')}</Button>}
        sort={sort || undefined}
        onSortChange={(s) => {
          const key = s.replace(/^-/, '');
          set({ sort: SORT_API[key] ?? null });
        }}
        empty={<EmptyState icon={filtered ? SearchX : Users} title={filtered ? t('list.emptyFiltered') : t('empty')} body={filtered ? t('list.emptyFilteredBody') : t('list.emptyBody')} action={filtered ? <Button size="sm" variant="primary" onClick={clearAll}>{t('list.clearFilters')}</Button> : undefined} />}
        pager={{
          page,
          hasPrev: page > 1,
          hasNext: !!res.data?.nextCursor,
          onPrev: () => url.set({ page: page > 2 ? String(page - 1) : null }, { push: true }),
          onNext: () => url.set({ page: String(page + 1) }, { push: true }),
          onPage: (n) => url.set({ page: n > 1 ? String(n) : null }, { push: true }),
          pageCount: total != null ? pageCountOf(total, size) : undefined,
          pageSize: size,
          pageSizes: [...SIZES],
          onPageSize: (n) => url.set({ size: n === 50 ? null : String(n), page: null }),
          total,
          rowsOnPage: res.isPlaceholderData ? undefined : rows?.length,
          busy: res.isFetching && res.isPlaceholderData,
        }}
      />

      <Dialog
        open={!!assignFor}
        onOpenChange={(o) => !o && setAssignFor(null)}
        title={t('assign')}
        description={t('list.assignHelp', { n: formatNumber(assignFor?.length ?? 0) })}
        footer={
          <>
            <Button variant="ghost" onClick={() => setAssignFor(null)}>{t('cancel')}</Button>
            <Button
              variant="primary"
              loading={m.assignBulk.isPending}
              onClick={() => {
                if (!assignFor) return;
                m.assignBulk.mutate({ customerIds: assignFor, assigneeId: assignee || null }, {
                  onSuccess: () => { toast.success(t('list.assigned', { n: formatNumber(assignFor.length) })); setPicked(new Set()); setAssignFor(null); },
                  onError: () => toast.error(t('list.assignFailed')),
                });
              }}
            >
              {t('assign')}
            </Button>
          </>
        }
      >
        <Select value={assignee} onChange={(e) => setAssignee(e.target.value)} aria-label={t('assignee')} className="w-full">
          <option value="">{t('unassign')}</option>
          {(staff.data?.items ?? []).map((u) => <option key={u.id} value={u.id}>{pickText(u.name)}</option>)}
        </Select>
      </Dialog>
    </>
  );
}
