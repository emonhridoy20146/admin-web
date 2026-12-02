'use client';
import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useTranslation } from 'react-i18next';
import { Target } from 'lucide-react';
import { cn } from '@/shared/lib/cn';
import { useGate } from '@/shared/feature/useGate';
import { formatMoney, formatPercent, pickText } from '@/shared/lib/format';
import { todayDhaka } from '@/shared/lib/time';
import { useUi } from '@/shared/lib/ui-store';
import { useUrlState } from '@/shared/lib/url-state';
import { DataTable, type Column } from '@/shared/ui/data-table';
import { EmptyState } from '@/shared/ui/feedback';
import { PageHeader } from '@/shared/ui/page';
import { Avatar } from '@/shared/ui/primitives';
import { Badge } from '@/shared/ui/badge';
import { MoneyText } from '@/shared/ui/money';
import { useHrStaff, useHrSwitch, useTeamPerformance } from '../api/hr';
import { HrOffNote, MonthStepper } from '../components/hr-common';
import { Progress, TargetDialog } from '../components/target-tab';
import { OwnerRules } from '../components/owner-rules';
import { isHrOff, isNotLinked, monthOf, monthParam, pctRatio, sortPerf, type PerfRow } from '../model/hr';

/** FR-W-081: every field staff member's ERP target and achievement for a month (sortable); set a target from a row. */
export function HrTargetsPage() {
  const { t } = useTranslation('hr');
  const locale = useUi((s) => s.locale);
  useUi((s) => s.bnDigits);
  const url = useUrlState();
  const gate = useGate();
  const current = monthOf(todayDhaka());
  const month = monthParam(url.get('month'), current, true);
  const sort = url.get('sort') || '-salesPct';
  const staff = useHrStaff();
  const ids = useMemo(() => (staff.data ?? []).map((u) => u.id!), [staff.data]);
  const perf = useTeamPerformance(ids, month);
  const off = useHrSwitch((s) => s.off) || perf.some((p) => isHrOff(p.error));
  const [editing, setEditing] = useState<PerfRow | null>(null);
  const collator = useMemo(() => new Intl.Collator(locale === 'bn' ? 'bn' : 'en'), [locale]);
  const rows: PerfRow[] = useMemo(() => {
    const list = (staff.data ?? []).map((u, i) => {
      const p = perf[i];
      const state: PerfRow['state'] = p?.data ? 'ok' : p?.isLoading ? 'loading' : isNotLinked(p?.error) ? 'not_linked' : p?.error ? 'error' : 'loading';
      return { userId: u.id!, name: pickText(u.name, locale), perf: p?.data ?? null, state };
    });
    return sortPerf(list, sort, collator);
  }, [staff.data, perf, locale, sort, collator]);
  const canSet = gate.can('target.manage') && month >= current;
  const openStaff = gate.can('report.view') && gate.flag('module.reports');

  const amountCell = (done: number | undefined, target: number | null | undefined, pct: number | null | undefined) => {
    const r = pctRatio(pct);
    if (done == null) return <span className="text-fg-tertiary">—</span>;
    return (
      <span className="inline-flex w-full flex-col items-end gap-1">
        <MoneyText poisha={done} className="font-medium" />
        {r != null && <Progress ratio={r} label={t('target.achieved', { pct: formatPercent(r) })} />}
        <span className="tabular text-xs text-fg-tertiary">{target != null ? t('target.ofPct', { target: formatMoney(target), pct: formatPercent(r ?? 0) }) : t('target.noTarget')}</span>
      </span>
    );
  };

  const columns: Column<PerfRow>[] = [
    {
      id: 'name',
      header: t('col.staff'),
      priority: 1,
      mobile: 'title',
      sortKey: 'name',
      cell: (r) => (
        <span className="flex min-w-0 items-center gap-2.5">
          <Avatar name={r.name} />
          {openStaff ? (
            <Link href={`/staff/?drawer=${r.userId}&stab=hr-target`} className="max-w-[200px] truncate font-medium text-fg hover:text-primary" lang={locale}>{r.name}</Link>
          ) : (
            <span className="max-w-[200px] truncate font-medium text-fg" lang={locale}>{r.name}</span>
          )}
        </span>
      ),
    },
    {
      id: 'sales',
      header: t('target.sales'),
      align: 'end',
      priority: 1,
      mobile: 'amount',
      width: '200px',
      sortKey: 'salesPct',
      cell: (r) => (r.state === 'not_linked' ? <Badge tone="warning" status="not_linked">{t('notLinked.short')}</Badge> : r.state === 'error' ? <span className="text-danger">{t('rowError')}</span> : amountCell(r.perf?.salesPoisha, r.perf?.salesTargetPoisha, r.perf?.salesAchievementPct)),
    },
    {
      id: 'collections',
      header: t('target.collections'),
      align: 'end',
      priority: 2,
      mobile: 'meta',
      width: '200px',
      sortKey: 'collectionPct',
      cell: (r) => (r.perf ? amountCell(r.perf.collectionsPoisha, r.perf.collectionTargetPoisha, r.perf.collectionAchievementPct) : <span className="text-fg-tertiary">—</span>),
    },
    {
      id: 'branches',
      header: t('target.byBranch'),
      priority: 4,
      cell: (r) => (r.perf?.branches.length ? <span className="text-xs text-fg-secondary">{r.perf.branches.map((b) => (b.name ? pickText(b.name, locale) : (b.erpBranchName ?? b.erpBranchId))).join(', ')}</span> : <span className="text-fg-tertiary">—</span>),
    },
    ...(canSet
      ? [
          {
            id: 'set',
            header: t('target.set'),
            align: 'end' as const,
            priority: 2 as const,
            mobile: 'meta' as const,
            cell: (r: PerfRow) =>
              r.state === 'ok' && r.perf?.linked ? (
                <button type="button" onClick={() => setEditing(r)} className={cn('inline-flex min-h-11 items-center px-2 text-sm font-medium text-primary hover:underline sm:min-h-8')} aria-label={t('target.setFor', { name: r.name })}>
                  {t('target.set')}
                </button>
              ) : null,
          },
        ]
      : []),
  ];

  return (
    <>
      <PageHeader title={t('targets.title')}>
        <span>{t('targets.subtitle')}</span>
      </PageHeader>
      {off ? (
        <HrOffNote />
      ) : (
        <>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <MonthStepper month={month} onChange={(m) => url.set({ month: m === current ? null : m })} allowNext />
          </div>
          <DataTable
            tableId="hr-targets"
            caption={t('targets.title')}
            columns={columns}
            rows={staff.isLoading ? undefined : rows}
            rowKey={(r) => r.userId}
            loading={staff.isLoading}
            error={staff.error}
            onRetry={() => staff.refetch()}
            sort={sort}
            onSortChange={(s) => url.set({ sort: s === '-salesPct' ? null : s })}
            empty={<EmptyState icon={Target} title={t('targets.empty')} />}
          />
          <div className="mt-4"><OwnerRules only={['target']} /></div>
          {editing && (
            <TargetDialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)} userId={editing.userId} name={editing.name} month={month} current={editing.perf ?? undefined} />
          )}
        </>
      )}
    </>
  );
}
