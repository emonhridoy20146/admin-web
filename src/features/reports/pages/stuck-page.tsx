'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useTranslation } from 'react-i18next';
import { Hourglass, ArrowRight } from 'lucide-react';
import { useUi } from '@/shared/lib/ui-store';
import { formatDateTime, formatNumber, pickText } from '@/shared/lib/format';
import { oneOf, useUrlState } from '@/shared/lib/url-state';
import { PageHeader } from '@/shared/ui/page';
import { DataTable, useCursorPager, type Column } from '@/shared/ui/data-table';
import { EmptyState } from '@/shared/ui/feedback';
import { FilterChip } from '@/shared/ui/primitives';
import { MoneyText } from '@/shared/ui/money';
import { useStuckItems, type StuckItem, type StuckKind } from '../api/reports';
import { ageParts, ageTone, sortStuck, STUCK_KINDS, stuckHref } from '../model/stuck';
import { useBranches } from '@/features/shell';
import { useBranchId } from '@/shared/lib/ui-store';
import { cn } from '@/shared/lib/cn';
import { useMemo } from 'react';

/**
 * FR-REP-014 (contract 1.91.0): everything that waits for a person — money not in the ERP, cash not handed in,
 * handovers not applied, phones that stopped syncing — oldest first, with a count per kind. Each row opens the page
 * where it is fixed. Read-only; the list reloads every two minutes.
 */
export function StuckPage() {
  const { t } = useTranslation('reports');
  const locale = useUi((s) => s.locale);
  useUi((s) => s.bnDigits);
  const url = useUrlState();
  const kindRaw = oneOf(url.get('kind'), ['', ...STUCK_KINDS] as const, '');
  const kind: StuckKind | undefined = kindRaw || undefined;
  const cursor = url.get('cursor');
  const [limit, setLimit] = useState(50);
  const pager = useCursorPager(cursor, (c) => url.set({ cursor: c }));
  const q = useStuckItems(kind, cursor || undefined, limit);
  const rows = useMemo(() => (q.data ? sortStuck(q.data.items) : undefined), [q.data]);
  // all branches in view: say which branch each row is in (the server sends branchId)
  const allBranches = !useBranchId();
  const branches = useBranches();
  const branchName = (id: string | null) => (id ? pickText(branches.data?.find((b) => b.id === id)?.name, locale) || '—' : '—');
  const counts = q.data?.counts ?? {};
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  const age = (min: number) => {
    const p = ageParts(min);
    return p.d ? t('stuck.ageDays', { d: formatNumber(p.d), h: formatNumber(p.h) }) : p.h ? t('stuck.ageHours', { h: formatNumber(p.h) }) : t('stuck.ageMin', { m: formatNumber(p.m) });
  };

  const columns: Column<StuckItem>[] = [
    {
      id: 'what', header: t('stuck.col.what'), priority: 1, mobile: 'title',
      cell: (i) => {
        const href = stuckHref(i.link);
        const text = <span lang={locale}>{pickText(i.summary, locale)}</span>;
        return (
          <span className="flex min-w-0 flex-col">
            {href ? <Link href={href} className="inline-flex min-h-11 items-center gap-1 font-medium text-fg hover:text-primary sm:min-h-0">{text}<ArrowRight className="size-3.5 shrink-0 text-fg-disabled rtl:rotate-180" aria-hidden /></Link> : <span className="font-medium text-fg">{text}</span>}
            {/* the kind once: not repeated when a kind is already chosen above */}
            {!kind && <span className="text-xs text-fg-secondary">{t(`stuck.kind.${i.kind}`)}</span>}
          </span>
        );
      },
    },
    { id: 'age', header: t('stuck.col.age'), priority: 1, mobile: 'badges', cell: (i) => { const tone = ageTone(i.ageMin); return <span className={cn(tone === 'late' ? 'font-semibold text-st-overdue' : tone === 'warn' ? 'font-medium text-warning' : 'text-fg')} data-age={tone} title={formatDateTime(i.since)}>{age(i.ageMin)}</span>; } },
    ...(allBranches ? [{ id: 'branch', header: t('stuck.col.branch'), priority: 2 as const, mobile: 'meta' as const, cell: (i: StuckItem) => <span className="text-fg-secondary" data-testid="stuck-branch">{branchName(i.branchId)}</span> }] : []),
    { id: 'amount', header: t('stuck.col.amount'), align: 'end', priority: 2, mobile: 'amount', cell: (i) => (i.amountPoisha != null ? <MoneyText poisha={i.amountPoisha} className="font-medium" /> : <span className="text-fg-tertiary">—</span>) },
    { id: 'count', header: t('stuck.col.count'), align: 'end', priority: 3, cell: (i) => (i.count != null ? <span className="tabular">{formatNumber(i.count)}</span> : <span className="text-fg-tertiary">—</span>) },
    { id: 'since', header: t('stuck.col.since'), priority: 3, mobile: 'meta', cell: (i) => <span className="tabular text-fg-secondary">{formatDateTime(i.since)}</span> },
  ];

  return (
    <>
      <PageHeader title={t('stuck.title')} print>
        <span>{t('stuck.subtitle')}</span>
      </PageHeader>
      <div className="scrollbar-thin -mx-4 mb-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0" role="group" aria-label={t('stuck.filter')}>
        <FilterChip selected={!kind} count={q.data ? total : undefined} onClick={() => (pager.reset(), url.set({ kind: null, cursor: null }))}>{t('stuck.all')}</FilterChip>
        {STUCK_KINDS.filter((k) => (counts[k] ?? 0) > 0 || k === kind).map((k) => (
          <FilterChip key={k} selected={kind === k} count={counts[k] ?? 0} onClick={() => (pager.reset(), url.set({ kind: kind === k ? null : k, cursor: null }))}>{t(`stuck.kind.${k}`)}</FilterChip>
        ))}
      </div>
      <DataTable
        tableId="stuck-items"
        caption={t('stuck.title')}
        columns={columns}
        rows={rows}
        rowKey={(i) => `${i.kind}:${i.entityId}`}
        loading={q.isLoading}
        error={q.error}
        onRetry={() => q.refetch()}
        empty={<EmptyState icon={Hourglass} title={kind ? t('stuck.emptyKind') : t('stuck.empty')} body={t('stuck.emptyBody')} />}
        pager={{ page: pager.page, hasPrev: pager.hasPrev, hasNext: !!q.data?.nextCursor, onPrev: pager.prev, onNext: () => pager.next(q.data?.nextCursor), pageSize: limit, pageSizes: [50, 100, 200], onPageSize: (n) => (pager.reset(), url.set({ cursor: null }), setLimit(n)) }}
      />
      {total > 0 && <p className="mt-3 text-sm text-fg-tertiary print:hidden">{t('stuck.how')}</p>}
    </>
  );
}
