'use client';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { CalendarCheck, CalendarOff, Check, Clock3, Hourglass, X } from 'lucide-react';
import { cn } from '@/shared/lib/cn';
import { useUi } from '@/shared/lib/ui-store';
import { useMfCan } from '@/shared/auth/mf-session';
import { formatDate, formatNumber, formatRelative, pickText } from '@/shared/lib/format';
import { useUrlState } from '@/shared/lib/url-state';
import { FEED_PRESETS } from '@/shared/lib/date-range';
import { MfPage } from '@/features/mf-session';
import { BranchFilter, StaffFilter, StatStrip, StatTile } from '@/features/mf-field';
import { PageHeader } from '@/shared/ui/page';
import { DataTable, type Column } from '@/shared/ui/data-table';
import { EmptyState } from '@/shared/ui/feedback';
import { Badge } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';
import { DateRangeFilter, useDateRange } from '@/shared/ui/date-range-filter';
import { FilterChip } from '@/shared/ui/primitives';
import { ReasonDialog } from '@/shared/ui/reason-dialog';
import { useLeaveDecide, useLeaveQueue, type LeaveRow } from '../api/leave';

export function LeavePage() {
  return <MfPage permission="mf.attendance.manage" flag="mf.module.attendance"><Inner /></MfPage>;
}

const STATUSES = ['pending', 'approved', 'rejected', 'cancelled'] as const;
// pending is a wait (pending tone), approved is good (green), rejected is a no (red), cancelled is nothing (grey); icon + word say it too
const LOOK = { pending: { tone: 'pending', icon: Hourglass }, approved: { tone: 'paid', icon: Check }, rejected: { tone: 'danger', icon: X }, cancelled: { tone: 'neutral', icon: CalendarOff } } as const;

export function LeaveBadge({ status }: { status: LeaveRow['status'] }) {
  const { t } = useTranslation('mf-attendance');
  const l = LOOK[status];
  return <Badge tone={l.tone} icon={l.icon} testId={`leave-status-${status}`}>{t(`leave.s.${status}`)}</Badge>;
}

function Inner() {
  const { t } = useTranslation('mf-attendance');
  const locale = useUi((s) => s.locale);
  useUi((s) => s.bnDigits);
  const url = useUrlState();
  const canDecide = useMfCan('mf.attendance.manage');
  const range = useDateRange({ presets: FEED_PRESETS, fallback: 'all' });
  const branch = url.get('branch');
  const staff = url.get('staff');
  const status = url.get('status');
  const base = useMemo(() => ({ from: range.from || undefined, to: range.to || undefined, branchId: branch || undefined, userId: staff || undefined }), [range.from, range.to, branch, staff]);
  const q = useLeaveQueue({ ...base, status: status || undefined });
  const counts = q.data?.counts;
  const total = counts ? Object.values(counts).reduce((a, b) => a + b, 0) : undefined;
  const dec = useLeaveDecide();
  const [rejecting, setRejecting] = useState<LeaveRow | null>(null);
  const nameOf = (l: LeaveRow) => pickText(l.user?.name, locale) || t('leave.staffFilter');

  const columns: Column<LeaveRow>[] = [
    {
      id: 'staff', header: t('leave.cols.staff'), priority: 1, mobile: 'title',
      cell: (l) => <span className="block min-w-0 text-start"><span className="block max-w-[220px] truncate font-medium text-fg" lang={locale}>{nameOf(l)}</span><span className="block font-mono text-xs text-fg-tertiary">{l.user?.employeeCode}</span></span>,
    },
    { id: 'branch', header: t('leave.cols.branch'), priority: 3, cell: (l) => (l.branch?.code ? <span className="font-mono text-sm">{l.branch.code}</span> : <span className="text-fg-tertiary">—</span>) },
    { id: 'dates', header: t('leave.cols.dates'), priority: 1, mobile: 'meta', cell: (l) => <span className="tabular whitespace-nowrap">{l.from === l.to ? formatDate(l.from) : `${formatDate(l.from, { withYear: false })} – ${formatDate(l.to)}`}</span> },
    { id: 'days', header: t('leave.cols.days'), priority: 1, align: 'end', mobile: 'amount', cell: (l) => <span className="tabular font-medium">{t('leave.daysN', { n: formatNumber(l.days ?? 0) })}</span> },
    {
      id: 'balance', header: t('leave.cols.balance'), priority: 2, mobile: 'meta',
      cell: (l) => {
        const used = l.approvedDaysThisYear ?? 0;
        if (l.annualDays) {
          const over = l.status === 'pending' && used + (l.days ?? 0) > l.annualDays;
          return <span className={cn('inline-flex flex-col', over && 'text-danger')}><span className="tabular">{t('leave.balanceOf', { used: formatNumber(used), total: formatNumber(l.annualDays) })}</span>{over && <span className="text-xs font-medium">{t('leave.over')}</span>}</span>;
        }
        return <span className="tabular text-fg-secondary">{t('leave.taken', { n: formatNumber(used) })}</span>;
      },
    },
    { id: 'reason', header: t('leave.cols.reason'), priority: 3, mobile: 'subtitle', cell: (l) => (l.reason ? <span className="block max-w-[260px] truncate text-fg-secondary" title={l.reason} lang={/[ঀ-৿]/.test(l.reason) ? 'bn' : 'en'}>{l.reason}</span> : <span className="text-fg-tertiary">{t('leave.noReason')}</span>) },
    {
      id: 'status', header: t('leave.cols.status'), priority: 1, mobile: 'badges',
      cell: (l) => (
        <span className="inline-flex flex-col items-start gap-0.5">
          <LeaveBadge status={l.status} />
          {l.decidedAt && l.status !== 'pending' && <span className="text-xs text-fg-tertiary">{formatRelative(l.decidedAt)}</span>}
        </span>
      ),
    },
    {
      id: 'actions', header: t('leave.cols.actions'), priority: 1, mobile: 'badges',
      cell: (l) => (l.status === 'pending' && canDecide ? (
        <span className="mt-2 inline-flex gap-2 sm:mt-0">
          <Button size="sm" variant="primary" loading={dec.isPending && dec.variables?.id === l.id} aria-label={t('leave.approveFor', { name: nameOf(l) })} data-testid="leave-approve"
            onClick={() => dec.mutate({ id: l.id, decision: 'approve' }, { onSuccess: () => toast.success(t('leave.approved')) })}><Check className="size-4" aria-hidden />{t('leave.approve')}</Button>
          <Button size="sm" variant="destructive" aria-label={t('leave.rejectFor', { name: nameOf(l) })} data-testid="leave-reject" onClick={() => setRejecting(l)}><X className="size-4" aria-hidden />{t('leave.reject')}</Button>
        </span>
      ) : l.decisionReason ? <span className="block max-w-[200px] truncate text-xs text-fg-secondary" title={l.decisionReason}>{t('leave.decisionReason', { reason: l.decisionReason })}</span> : null),
    },
  ];

  const go = (patch: Record<string, string | null>) => url.set(patch);
  return (
    <>
      <PageHeader title={t('leave.title')}><span>{t('leave.subtitle')}</span></PageHeader>
      <StatStrip label={t('leave.title')}>
        <StatTile testId="kpi-leave-pending" label={t('leave.kpi.pending')} icon={Clock3} tone={(counts?.pending ?? 0) > 0 ? 'info' : 'default'} loading={!counts} value={counts ? formatNumber(counts.pending ?? 0) : ''} onClick={() => go({ status: 'pending' })} active={status === 'pending'} />
        <StatTile testId="kpi-leave-approved" label={t('leave.kpi.approved')} icon={CalendarCheck} tone="success" loading={!counts} value={counts ? formatNumber(counts.approved ?? 0) : ''} onClick={() => go({ status: 'approved' })} active={status === 'approved'} />
        <StatTile testId="kpi-leave-rejected" label={t('leave.kpi.rejected')} icon={X} tone={(counts?.rejected ?? 0) > 0 ? 'danger' : 'default'} loading={!counts} value={counts ? formatNumber(counts.rejected ?? 0) : ''} onClick={() => go({ status: 'rejected' })} active={status === 'rejected'} />
        <StatTile testId="kpi-leave-total" label={t('leave.kpi.total')} icon={CalendarOff} loading={!counts} value={total != null ? formatNumber(total) : ''} onClick={() => go({ status: null })} active={!status} />
      </StatStrip>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <DateRangeFilter value={range} onChange={(c, r) => range.set(c, r)} label={t('leave.range')} />
        <BranchFilter value={branch} onChange={(id) => go({ branch: id, staff: null })} />
        <StaffFilter value={staff} branchId={branch} onChange={(id) => go({ staff: id })} label={t('leave.staffFilter')} />
      </div>
      <div className="mb-4 flex gap-2 overflow-x-auto pb-1" role="group" aria-label={t('leave.chips.label')}>
        <FilterChip selected={!status} onClick={() => go({ status: null })} count={total != null ? formatNumber(total) : undefined}>{t('leave.chips.all')}</FilterChip>
        {STATUSES.map((s) => <FilterChip key={s} selected={status === s} onClick={() => go({ status: status === s ? null : s })} count={counts ? formatNumber(counts[s] ?? 0) : undefined}>{t(`leave.s.${s}`)}</FilterChip>)}
      </div>
      <DataTable
        tableId="mf-leave"
        caption={t('leave.title')}
        columns={columns}
        rows={q.data?.items}
        rowKey={(l) => l.id}
        loading={q.isLoading}
        error={q.error ?? dec.error}
        onRetry={() => q.refetch()}
        empty={<EmptyState icon={CalendarOff} title={t('leave.emptyTitle')} body={t('leave.emptyBody')} />}
      />
      <ReasonDialog
        open={!!rejecting}
        onOpenChange={(o) => !o && setRejecting(null)}
        title={t('leave.rejectTitle')}
        description={rejecting ? t('leave.rejectDesc', { name: nameOf(rejecting), from: formatDate(rejecting.from), to: formatDate(rejecting.to) }) : undefined}
        minLength={5}
        destructive
        confirmLabel={t('leave.reject')}
        onSubmit={async ({ reason }) => {
          if (!rejecting) return;
          await dec.mutateAsync({ id: rejecting.id, decision: 'reject', reason });
          toast.success(t('leave.rejected'));
        }}
      />
    </>
  );
}
