'use client';
import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useTranslation } from 'react-i18next';
import { Target } from 'lucide-react';
import { cn } from '@/shared/lib/cn';
import { useGate } from '@/shared/feature/useGate';
import { formatMoney, formatNumber, formatPercent } from '@/shared/lib/format';
import { todayDhaka } from '@/shared/lib/time';
import { useUi } from '@/shared/lib/ui-store';
import { useUrlState } from '@/shared/lib/url-state';
import { DataTable, type Column } from '@/shared/ui/data-table';
import { EmptyState } from '@/shared/ui/feedback';
import { Drawer } from '@/shared/ui/overlay';
import { PageHeader } from '@/shared/ui/page';
import { Avatar } from '@/shared/ui/primitives';
import { Badge } from '@/shared/ui/badge';
import { MoneyText } from '@/shared/ui/money';
import { useHrPerformance, useHrSwitch, useHrTeamPerformance } from '../api/hr';
import { ErpSourceLine, HrOffNote, MonthStepper } from '../components/hr-common';
import { HrTargetTab, Progress, TargetDialog } from '../components/target-tab';
import { OwnerRules } from '../components/owner-rules';
import { isHrOff, monthOf, monthParam, pctRatio, sortPerf, teamRows, type PerfRow, type TeamPerfItem } from '../model/hr';

/**
 * FR-W-081 / FR-HR-012: every field staff member's and manager's ERP target and achievement for a month (sortable),
 * from ONE request (GET /hr/performance, contract 1.62.0), with the field month next to it — never added to the ERP
 * figure. Set a target from a row; a name opens the person's target with the per-branch split.
 */
export function HrTargetsPage() {
  const { t } = useTranslation('hr');
  const { t: tc } = useTranslation();
  const locale = useUi((s) => s.locale);
  useUi((s) => s.bnDigits);
  const url = useUrlState();
  const gate = useGate();
  const current = monthOf(todayDhaka());
  const month = monthParam(url.get('month'), current, true);
  const sort = url.get('sort') || '-salesPct';
  const team = useHrTeamPerformance(month);
  const off = useHrSwitch((s) => s.off) || isHrOff(team.error);
  const [editing, setEditing] = useState<PerfRow | null>(null);
  const collator = useMemo(() => new Intl.Collator(locale === 'bn' ? 'bn' : 'en'), [locale]);
  const items = team.data?.items;
  const byId = useMemo(() => new Map((items ?? []).map((i) => [i.user.id, i])), [items]);
  const rows = useMemo(() => sortPerf(teamRows(items, locale), sort, collator), [items, locale, sort, collator]);
  const canSet = gate.can('target.manage') && month >= current;
  const openStaff = gate.can('report.view') && gate.flag('module.reports');
  const viewing = url.get('drawer');
  const viewed = viewing ? byId.get(viewing) : undefined;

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
  const fieldCell = (f: TeamPerfItem['fos'] | undefined) => {
    if (!f) return <span className="text-fg-tertiary">—</span>;
    const r = f.amountAchievement;
    return (
      <span className="inline-flex w-full flex-col items-end gap-1" data-testid="hr-field-month">
        <MoneyText poisha={f.collectedPoisha ?? 0} className="font-medium" />
        {r != null && <Progress ratio={r} label={t('target.achieved', { pct: formatPercent(r) })} />}
        <span className="tabular text-xs text-fg-tertiary">{f.targetToDatePoisha ? t('targets.fieldOf', { target: formatMoney(f.targetToDatePoisha), pct: formatPercent(r ?? 0) }) : t('targets.fieldNone')}</span>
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
      cell: (r) => {
        const u = byId.get(r.userId)?.user;
        return (
          <span className="flex min-w-0 items-center gap-2.5">
            <Avatar name={r.name} />
            <span className="flex min-w-0 flex-col">
              {/* the staff page lists field staff; a manager's target opens here */}
              {openStaff && u?.role === 'field_staff' ? (
                <Link href={`/staff/?drawer=${r.userId}&stab=hr-target`} className="max-w-[200px] truncate font-medium text-fg hover:text-primary" lang={locale}>{r.name}</Link>
              ) : (
                <button type="button" onClick={() => url.set({ drawer: r.userId })} className="max-w-[200px] truncate text-start font-medium text-fg hover:text-primary" lang={locale} aria-label={t('targets.open', { name: r.name })} data-testid="hr-open-target">{r.name}</button>
              )}
              {u && (
                <span className="truncate text-xs text-fg-secondary">
                  {[u.branchCode ? t('targets.branch', { code: u.branchCode }) : null, u.role !== 'field_staff' ? tc(`role.${u.role}`, { defaultValue: u.role }) : null].filter(Boolean).join(' · ')}
                </span>
              )}
            </span>
          </span>
        );
      },
    },
    {
      id: 'sales',
      header: t('target.sales'),
      align: 'end',
      priority: 1,
      mobile: 'amount',
      width: '200px',
      sortKey: 'salesPct',
      cell: (r) => (r.state === 'not_linked' ? <Badge tone="warning" status="not_linked">{t('notLinked.short')}</Badge> : amountCell(r.perf?.salesPoisha, r.perf?.salesTargetPoisha, r.perf?.salesAchievementPct)),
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
      id: 'field',
      header: t('targets.field'),
      align: 'end',
      priority: 3,
      mobile: 'meta',
      width: '200px',
      cell: (r) => fieldCell(byId.get(r.userId)?.fos),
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
              r.state === 'ok' ? (
                <button type="button" onClick={() => setEditing(r)} className={cn('inline-flex min-h-11 items-center px-2 text-sm font-medium text-primary hover:underline sm:min-h-8')} aria-label={t('target.setFor', { name: r.name })}>
                  {t('target.set')}
                </button>
              ) : null,
          },
        ]
      : []),
  ];

  const d = team.data;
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
            {d && (
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm text-fg-secondary" data-testid="hr-team-summary">
                <span className="tabular" data-testid="hr-expected">{t('targets.expected', { pct: formatPercent(d.expectedToDatePct / 100) })}</span>
                <span className="tabular">{t('targets.linked', { n: formatNumber(d.linked), total: formatNumber(d.items.length) })}</span>
                <ErpSourceLine erpFetchedAt={d.erpFetchedAt} stale={d.stale} />
              </div>
            )}
          </div>
          <DataTable
            tableId="hr-targets"
            caption={t('targets.title')}
            columns={columns}
            rows={team.isLoading ? undefined : rows}
            rowKey={(r) => r.userId}
            loading={team.isLoading}
            error={team.error}
            onRetry={() => team.refetch()}
            sort={sort}
            onSortChange={(s) => url.set({ sort: s === '-salesPct' ? null : s })}
            empty={<EmptyState icon={Target} title={t('targets.empty')} />}
          />
          <p className="mt-2 text-xs text-fg-tertiary">{t('targets.fieldHelp')}</p>
          <div className="mt-4"><OwnerRules only={['target']} /></div>
          {editing && <EditTarget row={editing} month={month} onClose={() => setEditing(null)} />}
          <Drawer open={!!viewed} onOpenChange={(o) => !o && url.set({ drawer: null })} title={viewed ? t('targets.drawerTitle', { name: rows.find((r) => r.userId === viewing)?.name ?? '' }) : ''}>
            {viewed && <HrTargetTab userId={viewed.user.id} name={rows.find((r) => r.userId === viewing)?.name ?? ''} branchId={null} />}
          </Drawer>
        </>
      )}
    </>
  );
}

/**
 * The team answer has no note per person, so the dialog reads the person's month first (one call, the same cache as
 * the staff drawer) and opens with their current target and note; if that read fails it opens with the team figures (no note).
 */
function EditTarget({ row, month, onClose }: { row: PerfRow; month: string; onClose: () => void }) {
  const q = useHrPerformance(row.userId, month);
  if (!q.data && !q.isError) return null;
  return <TargetDialog open onOpenChange={(o) => !o && onClose()} userId={row.userId} name={row.name} month={month} current={q.data ?? row.perf ?? undefined} />;
}
