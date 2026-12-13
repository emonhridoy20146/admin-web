'use client';
import { useMemo } from 'react';
import Link from 'next/link';
import { useTranslation } from 'react-i18next';
import { Wallet } from 'lucide-react';
import { useGate } from '@/shared/feature/useGate';
import { formatMoney, formatNumber } from '@/shared/lib/format';
import { todayDhaka } from '@/shared/lib/time';
import { useUi } from '@/shared/lib/ui-store';
import { useUrlState } from '@/shared/lib/url-state';
import { DataTable, type Column } from '@/shared/ui/data-table';
import { EmptyState } from '@/shared/ui/feedback';
import { Drawer } from '@/shared/ui/overlay';
import { PageHeader } from '@/shared/ui/page';
import { Avatar } from '@/shared/ui/primitives';
import { Badge, StatusBadge } from '@/shared/ui/badge';
import { MoneyText } from '@/shared/ui/money';
import { useHrSwitch, useHrTeamPayroll } from '../api/hr';
import { ErpSourceLine, HrOffNote, MonthStepper } from '../components/hr-common';
import { ErpEditNote, HrPayslipTab } from '../components/payslip-tab';
import { isHrOff, monthOf, monthParam, payrollRows, payrollTotals, payState, shiftMonth, type PayrollRow } from '../model/hr';

/**
 * FR-W-081 / FR-HR-013: the month's ERP payroll per field staff member and manager (net, paid / unpaid, draft /
 * finalized), read-only, from ONE request (GET /hr/payroll, contract 1.99.0). A person the ERP could not answer now
 * keeps their last answer, marked, and the totals say they may be incomplete.
 */
export function HrPayrollPage() {
  const { t } = useTranslation('hr');
  const { t: tc } = useTranslation();
  const locale = useUi((s) => s.locale);
  useUi((s) => s.bnDigits);
  const url = useUrlState();
  const gate = useGate();
  const current = monthOf(todayDhaka());
  const month = monthParam(url.get('month'), shiftMonth(current, -1));
  const team = useHrTeamPayroll(month);
  const off = useHrSwitch((s) => s.off) || isHrOff(team.error);
  const items = team.data?.items;
  const byId = useMemo(() => new Map((items ?? []).map((i) => [i.user.id, i.user])), [items]);
  const rows: PayrollRow[] = useMemo(() => payrollRows(items, locale), [items, locale]);
  const sum = useMemo(() => payrollTotals(rows), [rows]);
  const loading = team.isLoading;
  const openStaff = gate.can('report.view') && gate.flag('module.reports');
  const viewing = url.get('drawer');
  const viewed = viewing ? rows.find((r) => r.userId === viewing) : undefined;

  const columns: Column<PayrollRow>[] = [
    {
      id: 'name',
      header: t('col.staff'),
      priority: 1,
      mobile: 'title',
      cell: (r) => {
        const u = byId.get(r.userId);
        return (
          <span className="flex min-w-0 items-center gap-2.5">
            <Avatar name={r.name} />
            <span className="flex min-w-0 flex-col">
              {/* the staff page lists field staff; a manager's payslip opens here */}
              {openStaff && u?.role === 'field_staff' ? (
                <Link href={`/staff/?drawer=${r.userId}&stab=hr-payslip`} className="max-w-[200px] truncate font-medium text-fg hover:text-primary" lang={locale}>{r.name}</Link>
              ) : (
                <button type="button" onClick={() => url.set({ drawer: r.userId })} className="max-w-[200px] truncate text-start font-medium text-fg hover:text-primary" lang={locale} aria-label={t('payroll.open', { name: r.name })} data-testid="hr-open-payslip">{r.name}</button>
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
      id: 'status',
      header: t('col.status'),
      priority: 1,
      mobile: 'badges',
      cell: (r) =>
        r.slip ? (
          <span className="flex flex-wrap gap-1">
            <StatusBadge status={`payslip_${r.slip.status}`} />
            <StatusBadge status={payState(r.slip)} />
            {r.stale && <Badge tone="warning" testId="hr-row-stale">{t('stale')}</Badge>}
          </span>
        ) : r.state === 'not_linked' ? (
          <Badge tone="warning">{t('notLinked.short')}</Badge>
        ) : r.state === 'none' ? (
          <span className="text-sm text-fg-tertiary">{t('payslip.none')}</span>
        ) : r.state === 'error' ? (
          <span className="text-sm text-danger">{t('rowError')}</span>
        ) : (
          <span className="text-fg-tertiary">…</span>
        ),
    },
    { id: 'gross', header: t('payslip.gross'), align: 'end', priority: 3, cell: (r) => (r.slip ? <MoneyText poisha={r.slip.grossPoisha} /> : <span className="text-fg-tertiary">—</span>) },
    { id: 'deductions', header: t('payslip.deductions'), align: 'end', priority: 4, cell: (r) => (r.slip ? <span className="tabular text-danger">{r.slip.deductions.appliedPoisha ? `−${formatMoney(r.slip.deductions.appliedPoisha)}` : formatMoney(0)}</span> : <span className="text-fg-tertiary">—</span>) },
    { id: 'net', header: t('payslip.net'), align: 'end', priority: 1, mobile: 'amount', cell: (r) => (r.slip ? <MoneyText poisha={r.slip.netPoisha} className="font-semibold" /> : <span className="text-fg-tertiary">—</span>) },
    { id: 'unpaid', header: t('payslip.unpaid'), align: 'end', priority: 2, mobile: 'meta', cell: (r) => (r.slip ? <MoneyText poisha={r.slip.unpaidPoisha} className={r.slip.unpaidPoisha > 0 ? 'text-warning' : undefined} /> : <span className="text-fg-tertiary">—</span>) },
  ];

  const kpis = [
    { label: t('payroll.kpi.net'), value: formatMoney(sum.netPoisha), testId: 'hr-kpi-net' },
    { label: t('payroll.kpi.unpaid'), value: formatMoney(sum.unpaidPoisha), sub: t('payroll.kpi.unpaidPeople', { n: formatNumber(sum.unpaid) }), testId: 'hr-kpi-unpaid' },
    { label: t('payroll.kpi.finalized'), value: formatNumber(sum.finalized), sub: t('payroll.kpi.draft', { n: formatNumber(sum.draft) }), testId: 'hr-kpi-finalized' },
    { label: t('payroll.kpi.none'), value: formatNumber(sum.none), testId: 'hr-kpi-none' },
  ];

  return (
    <>
      <PageHeader title={t('payroll.title')}>
        <span>{t('payroll.subtitle')}</span>
      </PageHeader>
      {off ? (
        <HrOffNote />
      ) : (
        <>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <MonthStepper month={month} onChange={(m) => url.set({ month: m === shiftMonth(current, -1) ? null : m })} />
            <ErpEditNote />
          </div>
          {team.data && (
            <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm text-fg-secondary" data-testid="hr-payroll-summary">
              <span className="tabular">{t('targets.linked', { n: formatNumber(team.data.linked), total: formatNumber(team.data.items.length) })}</span>
              <ErpSourceLine erpFetchedAt={team.data.erpFetchedAt} stale={team.data.stale} />
            </div>
          )}
          <dl className="mb-4 grid grid-cols-2 gap-px overflow-hidden rounded-md border border-line bg-line shadow-e1 lg:grid-cols-4 [&>*]:bg-surface">
            {kpis.map((k) => (
              <div key={k.label} className="px-4 py-3.5" data-testid={k.testId}>
                <dt className="text-xs font-medium text-fg-tertiary">{k.label}</dt>
                <dd className="mt-1">
                  <span className="tabular block text-xl font-semibold text-fg">{loading ? '…' : k.value}</span>
                  {k.sub && !loading && <span className="mt-0.5 block text-xs text-fg-tertiary">{k.sub}</span>}
                </dd>
              </div>
            ))}
          </dl>
          <p className="mb-3 text-xs text-fg-tertiary">{t('payroll.allErp')}{team.data?.stale ? ` ${t('payroll.staleTotals')}` : ''}</p>
          <DataTable
            tableId="hr-payroll"
            caption={t('payroll.title')}
            columns={columns}
            rows={team.isLoading ? undefined : rows}
            rowKey={(r) => r.userId}
            loading={team.isLoading}
            error={team.error}
            onRetry={() => team.refetch()}
            empty={<EmptyState icon={Wallet} title={t('payroll.empty')} />}
          />
          <Drawer open={!!viewed} onOpenChange={(o) => !o && url.set({ drawer: null })} title={viewed ? t('payroll.drawerTitle', { name: viewed.name }) : ''}>
            {viewed && <HrPayslipTab userId={viewed.userId} name={viewed.name} branchId={null} />}
          </Drawer>
        </>
      )}
    </>
  );
}
