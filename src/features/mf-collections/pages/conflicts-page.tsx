'use client';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { AlertTriangle, Ban, CheckCircle2, Clock, Copy, ExternalLink, Landmark, MapPin, MapPinOff, MoreHorizontal, Replace, SearchX, Undo2, Wallet } from 'lucide-react';
import { MfPage } from '@/features/mf-session';
import { useUrlState, oneOf } from '@/shared/lib/url-state';
import { formatDate, formatDateTime, formatMoney, formatNumber, formatRelative, pickText } from '@/shared/lib/format';
import { cn } from '@/shared/lib/cn';
import { PageHeader } from '@/shared/ui/page';
import { Badge } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';
import { DataTable, type Column } from '@/shared/ui/data-table';
import { DateRangeFilter, useDateRange } from '@/shared/ui/date-range-filter';
import { Select, SearchInput } from '@/shared/ui/form';
import { Drawer } from '@/shared/ui/overlay';
import { EmptyState, ErrorBanner, Skeleton } from '@/shared/ui/feedback';
import { MoneyText } from '@/shared/ui/money';
import { ReasonDialog } from '@/shared/ui/reason-dialog';
import { StatStrip } from '@/shared/ui/stat-strip';
import { DropdownContent, DropdownItem, DropdownMenu, DropdownTrigger, FilterChip } from '@/shared/ui/primitives';
import { FEED_PRESETS } from '@/shared/lib/date-range';
import { useCollectionMutations, useConflicts, type MfCollection } from '../api/hooks';
import { uploadRefundProof, useMembersOf, useReceipt } from '../api/conflict-hooks';

const CODES = ['LOAN_CLOSED', 'LOAN_NOT_FOUND', 'CUSTOMER_CLOSED', 'NOT_IN_SCOPE_AT_RECORD_TIME'] as const;
type Action = 'apply_to_loan' | 'apply_anyway' | 'refund' | 'void';
const ACTION_ICON = { apply_to_loan: Replace, apply_anyway: CheckCircle2, refund: Undo2, void: Ban } as const;
const SORTS = ['recordedAt', '-recordedAt', 'amountPoisha', '-amountPoisha'] as const;
const DEFAULT_SORT = 'recordedAt';

export function ConflictsPage() {
  return <MfPage permission="mf.collection.resolve" flag="mf.module.collections"><Inner /></MfPage>;
}

function Inner() {
  const { t } = useTranslation('mf-collections');
  const url = useUrlState();
  const range = useDateRange({ presets: FEED_PRESETS, fallback: 'all' });
  const res = useConflicts();
  const items = res.data?.items;
  const members = useMembersOf((items ?? []).map((c) => c.customerId));
  const nameOf = (c: MfCollection) => { const m = members.byId.get(c.customerId); return m ? pickText(m.name) : null; };

  const reason = oneOf(url.get('reason'), ['all', ...CODES] as const, 'all');
  const sort = oneOf(url.get('sort'), SORTS, DEFAULT_SORT);
  const open = url.get('open');
  const qParam = url.get('q');
  const [q, setQ] = useState(qParam);
  useEffect(() => setQ(qParam), [qParam]);
  useEffect(() => {
    const id = setTimeout(() => q !== qParam && url.set({ q: q || null }), 300);
    return () => clearTimeout(id);
  }, [q, qParam, url]);

  // the chips count what the date range and the search leave, so each says how many it would show
  const inScope = useMemo(() => {
    const needle = qParam.toLowerCase();
    return (items ?? []).filter((c) => {
      const day = c.businessDate ?? c.recordedAt.slice(0, 10);
      if (range.from && day < range.from) return false;
      if (range.to && day > range.to) return false;
      if (needle) {
        const hay = `${c.receiptNo} ${pickText(c.collector.name)} ${nameOf(c) ?? ''}`.toLowerCase();
        if (!hay.includes(needle)) return false;
      }
      return true;
    });
  }, [items, range.from, range.to, qParam, members.byId]); // eslint-disable-line react-hooks/exhaustive-deps
  const perCode = useMemo(() => Object.fromEntries(CODES.map((k) => [k, inScope.filter((c) => c.conflictCode === k).length])), [inScope]);
  const rows = useMemo(() => {
    const keep = reason === 'all' ? inScope : inScope.filter((c) => c.conflictCode === reason);
    const desc = sort.startsWith('-');
    const key = sort.replace(/^-/, '') as 'recordedAt' | 'amountPoisha';
    return [...keep].sort((a, b) => { const x = a[key], y = b[key]; const d = typeof x === 'number' ? x - (y as number) : String(x).localeCompare(String(y)); return desc ? -d : d; });
  }, [inScope, reason, sort]);
  const stuck = rows.reduce((s, c) => s + c.amountPoisha, 0);
  const oldest = rows.reduce<string | null>((o, c) => (!o || c.recordedAt < o ? c.recordedAt : o), null);
  const filtered = reason !== 'all' || !!qParam || range.choice !== 'all';
  const clearAll = () => { setQ(''); url.set({ reason: null, q: null, range: null, from: null, to: null }); };
  const picked = (items ?? []).find((c) => c.id === open) ?? null;

  const columns: Column<MfCollection>[] = [
    {
      id: 'member', header: t('cq.cols.member'), priority: 1, mobile: 'title',
      cell: (c) => (
        <div className="min-w-0">
          {members.byId.get(c.customerId) ? <Link href={`/mf/customers/view/?id=${c.customerId}`} onClick={(e) => e.stopPropagation()} className="block max-w-[240px] truncate font-medium text-fg hover:text-primary">{nameOf(c)}</Link> : <Skeleton className="h-4 w-32" />}
          <span className="block font-mono text-xs text-fg-tertiary">{members.byId.get(c.customerId)?.code ?? ''}</span>
        </div>
      ),
    },
    { id: 'receipt', header: t('cq.cols.receipt'), priority: 2, mobile: 'subtitle', cell: (c) => <span className="font-mono text-xs">{c.receiptNo}</span> },
    { id: 'staff', header: t('cq.cols.staff'), priority: 2, mobile: 'meta', cell: (c) => pickText(c.collector.name) },
    { id: 'amount', header: t('cq.cols.amount'), priority: 1, align: 'end', sortKey: 'amountPoisha', mobile: 'amount', cell: (c) => <MoneyText poisha={c.amountPoisha} className="font-medium" /> },
    { id: 'reason', header: t('cq.cols.reason'), priority: 1, mobile: 'badges', cell: (c) => <ReasonBadge code={c.conflictCode} /> },
    { id: 'recorded', header: t('cq.cols.recorded'), priority: 2, sortKey: 'recordedAt', mobile: 'meta', cell: (c) => <span title={formatDateTime(c.recordedAt)}>{formatRelative(c.recordedAt)}</span> },
    {
      id: 'actions', header: '', priority: 1, hideable: false, width: '48px',
      cell: (c) => (
        <DropdownMenu>
          <DropdownTrigger asChild>
            <Button variant="ghost" size="icon-sm" aria-label={t('cq.rowMenu', { no: c.receiptNo })} onClick={(e) => e.stopPropagation()}><MoreHorizontal className="size-4" aria-hidden /></Button>
          </DropdownTrigger>
          <DropdownContent>
            <DropdownItem onSelect={() => url.set({ open: c.id }, { push: true })}><ExternalLink className="size-4" aria-hidden />{t('cq.resolve')}</DropdownItem>
            <DropdownItem onSelect={() => { void navigator.clipboard?.writeText(c.receiptNo); toast.success(t('cq.copied')); }}><Copy className="size-4" aria-hidden />{t('cq.copyReceipt')}</DropdownItem>
          </DropdownContent>
        </DropdownMenu>
      ),
    },
  ];

  const stats = [
    { key: 'open', label: t('cq.kpi.open'), value: formatNumber(rows.length), tone: rows.length ? ('danger' as const) : ('default' as const), icon: <AlertTriangle className="size-3.5" aria-hidden />, hint: t('cq.kpi.openHint') },
    { key: 'stuck', label: t('cq.kpi.stuck'), value: formatMoney(stuck), icon: <Wallet className="size-3.5" aria-hidden />, hint: t('cq.kpi.stuckHint') },
    { key: 'oldest', label: t('cq.kpi.oldest'), value: oldest ? formatRelative(oldest) : '—', icon: <Clock className="size-3.5" aria-hidden />, hint: oldest ? formatDate(oldest) : undefined },
  ];

  return (
    <>
      <PageHeader title={t('conflictsTitle')} crumbs={[{ label: t('title'), href: '/mf/collections/' }, { label: t('conflictsTitle') }]}>
        {items ? <span className="tabular font-medium text-fg-secondary" data-testid="conflict-total">{t('cq.totalN', { n: formatNumber(items.length) })}</span> : null}
        <span>{t('conflictsSubtitle')}</span>
      </PageHeader>

      <StatStrip stats={stats} loading={res.isLoading} label={t('cq.summary')} />

      <div className="mb-3 rounded-lg border border-line bg-surface shadow-e1">
        <div className="flex flex-col gap-2.5 p-3 lg:flex-row lg:flex-wrap lg:items-center">
          <SearchInput value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('cq.search')} aria-label={t('cq.search')} className="lg:w-72" />
          <DateRangeFilter value={range} onChange={range.set} label={t('cq.recordedRange')} />
          <Select value={sort} onChange={(e) => url.set({ sort: e.target.value === DEFAULT_SORT ? null : e.target.value })} aria-label={t('cq.sort')}>
            {SORTS.map((s) => <option key={s} value={s}>{t(`cq.sorts.${s}`)}</option>)}
          </Select>
          {filtered ? <Button variant="ghost" size="sm" onClick={clearAll}>{t('cq.clearFilters')}</Button> : null}
        </div>
        <div role="group" aria-label={t('cq.reasonGroup')} className="scrollbar-thin flex items-center gap-2 overflow-x-auto border-t border-line bg-surface-subtle/60 px-3 py-2.5">
          <FilterChip selected={reason === 'all'} count={formatNumber(inScope.length)} onClick={() => url.set({ reason: null })}>{t('cq.allReasons')}</FilterChip>
          {CODES.map((k) => <FilterChip key={k} selected={reason === k} count={formatNumber(perCode[k] ?? 0)} onClick={() => url.set({ reason: reason === k ? null : k })}>{t(`code.${k}`)}</FilterChip>)}
        </div>
      </div>

      <DataTable
        tableId="mf-conflicts"
        caption={t('conflictsTitle')}
        columns={columns}
        rows={items ? rows : undefined}
        rowKey={(r) => r.id}
        loading={res.isLoading}
        error={res.error}
        onRetry={() => res.refetch()}
        onRowClick={(r) => url.set({ open: r.id }, { push: true })}
        activeRowKey={open || null}
        sort={sort}
        onSortChange={(s) => url.set({ sort: s === DEFAULT_SORT ? null : s })}
        empty={filtered ? <EmptyState icon={SearchX} title={t('cq.emptyFiltered')} body={t('cq.emptyFilteredBody')} action={<Button size="sm" variant="primary" onClick={clearAll}>{t('cq.clearFilters')}</Button>} /> : <EmptyState icon={CheckCircle2} title={t('noConflicts')} body={t('cq.emptyBody')} />}
      />

      <ResolveDrawer c={picked} nameOf={nameOf} members={members.byId} onClose={() => url.set({ open: null })} />
    </>
  );
}

function ReasonBadge({ code }: { code?: string }) {
  const { t } = useTranslation('mf-collections');
  return <Badge tone="danger" icon={AlertTriangle} testId={`reason-${code ?? 'none'}`}>{code ? t(`code.${code}`, { defaultValue: code }) : t('s.conflict')}</Badge>;
}

type Member = ReturnType<typeof useMembersOf>['byId'] extends Map<string, infer M> ? M : never;

function ResolveDrawer({ c, nameOf, members, onClose }: { c: MfCollection | null; nameOf: (c: MfCollection) => string | null; members: Map<string, Member>; onClose: () => void }) {
  const { t } = useTranslation('mf-collections');
  const receipt = useReceipt(c?.id ?? null);
  const m = useCollectionMutations();
  const [action, setAction] = useState<Action | null>(null);
  const [loanId, setLoanId] = useState('');
  const [proof, setProof] = useState<File | null>(null);

  const member = c ? members.get(c.customerId) : undefined;
  const otherLoans = ((member as unknown as { loans?: { id: string; loanNo: string; status: string }[] } | undefined)?.loans ?? []).filter((l) => l.status === 'active' && l.id !== c?.loanId);
  const can: Record<Action, string | null> = {
    apply_to_loan: otherLoans.length ? null : t('cq.why.noOtherLoan'),
    apply_anyway: c?.loanId && c.conflictCode !== 'LOAN_NOT_FOUND' ? null : t('cq.why.noLoan'),
    refund: null,
    void: null,
  };
  const recommended: Action | null = !c ? null : otherLoans.length && c.conflictCode === 'LOAN_CLOSED' ? 'apply_to_loan' : c.conflictCode === 'NOT_IN_SCOPE_AT_RECORD_TIME' && !can.apply_anyway ? 'apply_anyway' : null;
  const start = (a: Action) => { setLoanId(otherLoans[0]?.id ?? ''); setProof(null); setAction(a); };

  return (
    <>
      <Drawer
        open={!!c}
        onOpenChange={(o) => !o && onClose()}
        title={c ? c.receiptNo : ''}
        subtitle={c ? nameOf(c) ?? undefined : undefined}
        headerExtra={c ? <ReasonBadge code={c.conflictCode} /> : null}
      >
        {c ? (
          <div className="space-y-5">
            <section aria-label={t('cq.receipt')} className="rounded-lg border border-line bg-surface-subtle p-4">
              {receipt.error ? <ErrorBanner error={receipt.error} onRetry={() => receipt.refetch()} /> : null}
              <div className="flex items-baseline justify-between gap-3">
                <span className="text-xs font-medium text-fg-tertiary">{t('cq.cols.amount')}</span>
                <MoneyText poisha={c.amountPoisha} className="text-2xl font-semibold" />
              </div>
              <dl className="mt-3 divide-y divide-line text-sm">
                <Row label={t('cq.cols.member')}>{member ? <Link className="text-primary hover:underline" href={`/mf/customers/view/?id=${c.customerId}`}>{pickText(member.name)}</Link> : <Skeleton className="h-4 w-28" />}</Row>
                <Row label={t('cq.loan')}>{receipt.data ? (receipt.data.loan ? <Link className="font-mono text-primary hover:underline" href={`/mf/loans/view/?id=${receipt.data.loan.id}`}>{receipt.data.loan.loanNo}</Link> : <span className="text-fg-tertiary">{t('cq.noLoan')}</span>) : <Skeleton className="h-4 w-24" />}</Row>
                <Row label={t('cq.branch')}>{receipt.data ? `${receipt.data.branch.code} · ${pickText(receipt.data.branch.name)}` : <Skeleton className="h-4 w-24" />}</Row>
                <Row label={t('cq.cols.staff')}>{pickText(c.collector.name)}</Row>
                <Row label={t('cq.cols.recorded')}>{formatDateTime(c.recordedAt)}</Row>
                <Row label={t('cq.method')}>{t(`cq.methods.${c.method}`, { defaultValue: c.method })}</Row>
                <Row label={t('cq.location')}>{c.geo ? <span className="inline-flex items-center gap-1"><MapPin className="size-3.5" aria-hidden />{t('cq.hasGeo')}</span> : <span className="inline-flex items-center gap-1 text-warning"><MapPinOff className="size-3.5" aria-hidden />{t('flag.no_location')}</span>}</Row>
                {c.payerName ? <Row label={t('cq.payer')}>{c.payerName}</Row> : null}
                {c.note ? <Row label={t('cq.note')}>{c.note}</Row> : null}
              </dl>
              {c.flags.length ? <div className="mt-3 flex flex-wrap gap-1">{c.flags.map((f) => <Badge key={f} tone="warning">{t(`flag.${f}`)}</Badge>)}</div> : null}
            </section>

            <section className="rounded-lg border border-st-overdue/30 bg-st-overdue-bg p-4 text-sm text-fg">
              <h3 className="mb-1 flex items-center gap-1.5 font-semibold text-st-overdue"><AlertTriangle className="size-4" aria-hidden />{t('cq.whyTitle')}</h3>
              <p>{c.conflictCode ? t(`cq.why.${c.conflictCode}`) : t('cq.why.none')}</p>
              <p className="mt-1 text-fg-secondary">{t('cq.notCounted')}</p>
            </section>

            <section aria-label={t('cq.resolveTitle')}>
              <h3 className="mb-2 text-sm font-semibold text-fg">{t('cq.resolveTitle')}</h3>
              <ul className="space-y-2">
                {(['apply_to_loan', 'apply_anyway', 'refund', 'void'] as const).map((a) => {
                  const Icon = ACTION_ICON[a];
                  const off = can[a];
                  return (
                    <li key={a} className="flex items-start gap-3 rounded-md border border-line bg-surface p-3">
                      <span className={cn('mt-0.5 grid size-8 shrink-0 place-items-center rounded-sm', a === 'void' ? 'bg-st-overdue-bg text-st-overdue' : 'bg-primary-subtle text-primary-subtle-fg')}><Icon className="size-4" aria-hidden /></span>
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-medium text-fg">{t(`cq.action.${a}`)}{recommended === a ? <Badge tone="info" icon={false} className="ms-2">{t('cq.recommended')}</Badge> : null}</div>
                        <p className="text-xs text-fg-tertiary">{off ?? t(`cq.help.${a}`)}</p>
                      </div>
                      <Button size="sm" variant={a === 'void' ? 'destructive' : recommended === a ? 'primary' : 'secondary'} disabled={!!off} onClick={() => start(a)} data-testid={`action-${a}`}>{t(`cq.action.${a}`)}</Button>
                    </li>
                  );
                })}
              </ul>
            </section>
          </div>
        ) : null}
      </Drawer>

      {c && action ? (
        <ReasonDialog
          open
          onOpenChange={(o) => !o && setAction(null)}
          title={t(`cq.action.${action}`)}
          description={`${c.receiptNo} · ${formatMoney(c.amountPoisha)}`}
          destructive={action === 'void' || action === 'refund'}
          confirmLabel={t(`cq.action.${action}`)}
          minLength={5}
          invalid={action === 'refund' ? !proof : action === 'apply_to_loan' ? !loanId : false}
          onInvalidSubmit={() => undefined}
          errorText={(e) => (e instanceof Error && !('status' in e) ? t('cq.proofFailed') : null)}
          onSubmit={async (v) => {
            const proofMediaId = action === 'refund' && proof ? await uploadRefundProof(proof) : undefined;
            await m.resolve.mutateAsync({ id: c.id, body: { action, note: v.reason, ...(action === 'apply_to_loan' ? { loanId } : {}), ...(proofMediaId ? { proofMediaId } : {}) } });
            toast.success(t(`cq.done.${action}`));
            setAction(null);
            onClose();
          }}
        >
          {action === 'apply_to_loan' ? (
            <label className="block text-sm">
              <span className="mb-1 block font-medium text-fg">{t('cq.pickLoan')}</span>
              <Select value={loanId} onChange={(e) => setLoanId(e.target.value)} className="w-full">
                {otherLoans.map((l) => <option key={l.id} value={l.id}>{l.loanNo}</option>)}
              </Select>
            </label>
          ) : null}
          {action === 'refund' ? (
            <label className="block text-sm">
              <span className="mb-1 block font-medium text-fg">{t('cq.proof')}<span className="text-danger" aria-hidden> *</span></span>
              <input type="file" accept="image/*" onChange={(e) => setProof(e.target.files?.[0] ?? null)} className="block w-full text-sm file:me-3 file:h-9 file:rounded-sm file:border file:border-line-strong file:bg-surface file:px-3 file:text-sm" data-testid="refund-proof" />
              <span className="mt-1 block text-xs text-fg-tertiary">{proof ? proof.name : t('cq.proofHelp')}</span>
            </label>
          ) : null}
          {action === 'apply_anyway' || action === 'void' ? <p className="flex items-start gap-1.5 text-sm text-fg-secondary"><Landmark className="mt-0.5 size-4 shrink-0" aria-hidden />{t(`cq.effect.${action}`)}</p> : null}
        </ReasonDialog>
      ) : null}
    </>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-1.5">
      <dt className="shrink-0 text-fg-tertiary">{label}</dt>
      <dd className="min-w-0 text-end text-fg">{children}</dd>
    </div>
  );
}
