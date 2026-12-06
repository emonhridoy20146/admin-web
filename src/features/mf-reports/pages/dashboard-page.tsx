'use client';
/**
 * Ashar Alo dashboard: one-glance overview for everyone who may open it (`mf.report.view`). Composed on the client
 * from the existing MF endpoints; the server scopes every number to the user's branches. A widget whose permission or
 * module flag the user lacks is left out. Period picker for the charts, branch picker when there is more than one branch.
 */
import { useMemo, useState } from 'react';
import { useIsFetching, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { AlarmClock, CalendarCheck, CalendarOff, CalendarRange, Handshake, Inbox, Landmark, LocateFixed, MapPinCheck, RefreshCw, Wallet, Banknote, GitMerge } from 'lucide-react';
import { MfPage } from '@/features/mf-session';
import { useMfSession } from '@/shared/auth/mf-session';
import { cn } from '@/shared/lib/cn';
import { formatDate, formatMoneyCompact, formatNumber, formatPercent, formatWeekday, pickText } from '@/shared/lib/format';
import { todayDhaka } from '@/shared/lib/time';
import { Button } from '@/shared/ui/button';
import { Select } from '@/shared/ui/form';
import { MoneyText } from '@/shared/ui/money';
import { PageHeader, AsOf } from '@/shared/ui/page';
import { PrintOnly } from '@/shared/ui/print';
import { Card, CardHeader } from '@/shared/ui/card';
import {
  useAttendanceToday, useBranchComparison, useCollectionsBy, useConflicts, useDaySeries, useDashOverview, useDashPortfolio, useFieldStaffCount, useInboxOpen, useLeavePending,
  usePayStateCounts, usePromisesDueToday, usePromisesReport, useTrackingStatus, useWorstArrears,
} from '../api/dashboard';
import {
  ageingRows, attendanceCounts, daySeriesRange, delta, fillDays, loansInArrears, monthCompare, PERIODS, periodRange, promiseCounts, sum, trendDays, trendWithPrevious, type Period,
} from '../model/dashboard';
import { useMfGate } from '../components/gate';
import { ActionStat, Kpi } from '../components/primitives';
import { AgeingCard, AttendanceCard, AttentionCard, BranchesCard, MethodCard, PayStateCard, PromisesCard, StaffCard, TrendCard } from '../components/cards';

export function MfDashboardPage() {
  return <MfPage permission="mf.report.view"><Inner /></MfPage>;
}

function Inner() {
  const { t } = useTranslation('mf-reports');
  const qc = useQueryClient();
  const g = useMfGate();
  const branches = useMfSession((s) => s.me?.branches) ?? [];
  const [branchId, setBranchId] = useState('');
  const [period, setPeriod] = useState<Period>('7d');
  const br = branchId || undefined;
  const today = todayDhaka();
  const range = periodRange(period, today);
  const n = trendDays(period, today);
  const periodLabel = t(`dashboard.period.${period}`);
  const month = today.slice(0, 7);

  const canCustomers = g.open('mf.customer.view', 'mf.module.customers');
  const canAttendance = g.open('mf.attendance.view', 'mf.module.attendance');
  const canTracking = g.open('mf.location.view', 'mf.module.location');
  const canPins = g.can('mf.pin.approve');
  const canLeave = g.open('mf.attendance.manage', 'mf.module.attendance');
  const canConflicts = g.open('mf.collection.view', 'mf.module.collections');
  const canInbox = g.open('mf.inbox.view', 'mf.module.inbox');
  const canPromises = g.open('mf.promise.view', 'mf.module.promises');
  const canStaffList = g.can('mf.user.view');
  const several = branches.length > 1 && !branchId;

  const ov = useDashOverview(br);
  const pf = useDashPortfolio(br);
  const dsr = daySeriesRange(today);
  const ds = useDaySeries(dsr, br);
  const byMethod = useCollectionsBy('method', range, br);
  const byStaff = useCollectionsBy('staff', range, br);
  const pr = usePromisesReport(month, br);
  const due = usePromisesDueToday(today, br, canPromises);
  const pay = usePayStateCounts(br, canCustomers);
  const worst = useWorstArrears(br, canCustomers);
  const att = useAttendanceToday(today, br, canAttendance);
  const staff = useFieldStaffCount(br, canAttendance && canStaffList);
  const leave = useLeavePending(canLeave);
  const track = useTrackingStatus(br, canTracking);
  const conflicts = useConflicts(br, canConflicts);
  const inbox = useInboxOpen(canInbox);
  const cmp = useBranchComparison(branches.map((b) => b.id), range, several);

  const days = useMemo(() => fillDays(ds.data?.items, dsr.from, today), [ds.data, dsr.from, today]);
  const trend = useMemo(() => trendWithPrevious(days, today, n), [days, today, n]);
  const m = useMemo(() => monthCompare(days, today), [days, today]);
  const todayTotal = ov.data?.collections.todayPoisha ?? 0;
  const yesterday = days.find((d) => d.date === trend[trend.length - 2]?.date)?.total ?? 0;
  const spark = trend.slice(-14).map((p) => p.total);
  const ageing = ageingRows(pf.data?.ageing);
  const arrearsTotal = sum(ageing.map((r) => r.arrearsPoisha));
  const outstanding = pf.data?.totals.outstandingPoisha ?? ov.data?.portfolio.outstandingPoisha ?? 0;
  const par = outstanding > 0 ? arrearsTotal / outstanding : 0;
  const pc = promiseCounts(pr.data?.rows);
  const activeStaff = (staff.data?.items ?? []).filter((u) => u.active !== false).length;
  const attCounts = att.data ? attendanceCounts(att.data.items, staff.data ? activeStaff : null) : null;
  const onDuty = track.data?.items ?? [];
  const trackIssues = onDuty.filter((u) => (u.issues ?? []).length > 0);
  const gpsOff = onDuty.filter((u) => u.issues?.includes('gps_off')).length;
  const leavePending = leave.data ? leave.data.items.filter((l) => l.status === 'pending').length : undefined;
  const at = Math.max(ov.dataUpdatedAt, ds.dataUpdatedAt, pf.dataUpdatedAt);
  const fetching = useIsFetching({ queryKey: ['mf-dash'] }) > 0;
  const refresh = () => void qc.invalidateQueries({ queryKey: ['mf-dash'] });
  const st = (q: { isLoading: boolean; error: unknown; refetch: () => unknown }) => ({ loading: q.isLoading, error: q.error, onRetry: () => void q.refetch() });
  const branchRows = branches.map((b, i) => ({ id: b.id, name: pickText(b.name), collectedPoisha: cmp.rows[i]?.collectedPoisha ?? 0, arrearsPoisha: cmp.rows[i]?.arrearsPoisha ?? 0, outstandingPoisha: cmp.rows[i]?.outstandingPoisha ?? 0 }));
  // a KPI opens the list it is counted from; a user without access to that list lands on the reports page instead
  const link = (ok: boolean, href: string) => (ok ? href : '/mf/reports/');
  const showAction = canPins || canLeave || canConflicts || canInbox;
  const branchName = branchId ? pickText(branches.find((b) => b.id === branchId)?.name) : t('dashboard.allBranches');
  const dueToday = due.data?.items.length;

  return (
    <>
      <PageHeader
        title={t('dashboard.title')}
        print={t('dashboard.title')}
        actions={
          <>
            {branches.length > 1 && (
              <Select value={branchId} onChange={(e) => setBranchId(e.target.value)} aria-label={t('dashboard.branch')} className="w-44">
                <option value="">{t('dashboard.allBranches')}</option>
                {branches.map((b) => <option key={b.id} value={b.id}>{pickText(b.name)}</option>)}
              </Select>
            )}
            <div role="group" aria-label={t('dashboard.periodLabel')} className="inline-flex rounded-sm border border-line-strong bg-surface p-0.5 shadow-e1">
              {PERIODS.map((p) => (
                <button
                  key={p}
                  type="button"
                  aria-pressed={period === p}
                  onClick={() => setPeriod(p)}
                  className={cn('h-9 rounded-xs px-3 text-sm font-medium transition-colors [@media(pointer:coarse)]:h-10', period === p ? 'bg-primary text-primary-fg shadow-e1' : 'text-fg-secondary hover:bg-surface-hover hover:text-fg')}
                >
                  {t(`dashboard.period.${p}`)}
                </button>
              ))}
            </div>
            <Button variant="secondary" size="md" onClick={refresh} aria-label={t('dashboard.refresh')} title={t('dashboard.refresh')}>
              <RefreshCw className={cn('size-4', fetching && 'animate-spin motion-reduce:animate-none')} aria-hidden />
              <span className="hidden sm:inline">{t('dashboard.refresh')}</span>
            </Button>
          </>
        }
      >
        <span>{formatWeekday(today)}, {formatDate(today)}</span>
        <span>{branchName}</span>
        {at > 0 && <AsOf at={new Date(at).toISOString()} />}
      </PageHeader>
      <PrintOnly className="mb-3">{t('dashboard.printNote', { branch: branchName, period: periodLabel })}</PrintOnly>

      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4" data-testid="kpi-strip">
        <Kpi
          loading={ov.isLoading}
          error={ov.error} label={t('dashboard.collectedToday')}
          icon={Wallet}
          href={link(canConflicts, `/mf/collections/?from=${today}&to=${today}`)}
          value={<MoneyText poisha={todayTotal} compact />}
          delta={delta(todayTotal, yesterday)}
          deltaLabel={t('dashboard.vsYesterday')}
          trend={spark}
          footer={t('dashboard.receiptsN', { n: formatNumber(ov.data?.collections.count ?? 0) })}
        />
        <Kpi
          loading={ds.isLoading}
          error={ds.error} label={t('dashboard.monthToDate')}
          icon={CalendarRange}
          href={link(canConflicts, `/mf/collections/?from=${today.slice(0, 8)}01&to=${today}`)}
          value={<MoneyText poisha={m.monthToDate} compact />}
          delta={m.delta}
          deltaLabel={t('dashboard.vsLastMonth')}
          sub={t('dashboard.lastMonthSame', { amount: formatMoneyCompact(m.lastMonthSameDays) })}
        />
        <Kpi
          loading={pf.isLoading || ov.isLoading}
          error={pf.error} label={t('dashboard.outstanding')}
          icon={Banknote}
          href={link(g.can('mf.loan.view'), '/mf/loans/')}
          value={<MoneyText poisha={outstanding} compact />}
          sub={t('dashboard.principalOf', { amount: formatMoneyCompact(pf.data?.totals.principalPoisha ?? 0) })}
          footer={t('dashboard.officialServer')}
        />
        <Kpi
          loading={pf.isLoading}
          error={pf.error} label={t('dashboard.activeLoans')}
          icon={Landmark}
          href={link(g.can('mf.loan.view'), '/mf/loans/')}
          value={formatNumber(pf.data?.totals.loans ?? ov.data?.portfolio.loans ?? 0)}
          sub={t('dashboard.loansInArrears', { n: formatNumber(loansInArrears(ageing)) })}
        />
        <Kpi
          loading={pf.isLoading || (canCustomers && pay.isLoading)}
          error={pf.error} label={t('dashboard.arrears')}
          icon={AlarmClock}
          href={link(canCustomers, '/mf/customers/?overdue=true')}
          value={<MoneyText poisha={arrearsTotal} compact />}
          sub={canCustomers && pay.arrearsMembers != null ? t('dashboard.membersInArrears', { n: formatNumber(pay.arrearsMembers) }) : t('dashboard.loansInArrears', { n: formatNumber(loansInArrears(ageing)) })}
          footer={t('dashboard.parOf', { pct: formatPercent(par, { decimals: 1 }) })}
          tone={arrearsTotal > 0 ? 'attention' : 'default'}
        />
        <Kpi
          loading={ov.isLoading || (canPromises && due.isLoading)}
          error={ov.error} label={t('dashboard.promisesToday')}
          icon={Handshake}
          href={link(canPromises, '/mf/promises/')}
          value={canPromises ? formatNumber(dueToday ?? 0) : formatNumber(ov.data?.promises.brokenCount ?? 0)}
          sub={canPromises ? t('dashboard.brokenN', { n: formatNumber(ov.data?.promises.brokenCount ?? 0) }) : t('dashboard.brokenOnly')}
          tone={(ov.data?.promises.brokenCount ?? 0) > 0 ? 'attention' : 'default'}
        />
        {canAttendance && (
          <Kpi
            loading={att.isLoading}
            error={att.error} label={t('dashboard.staffToday')}
            icon={CalendarCheck}
            href="/mf/attendance/"
            value={attCounts ? `${formatNumber(attCounts.present + attCounts.late)}${staff.data ? `/${formatNumber(activeStaff)}` : ''}` : '—'}
            sub={attCounts ? t('dashboard.lateAbsent', { late: formatNumber(attCounts.late), absent: formatNumber(attCounts.absent) }) : undefined}
            progress={attCounts && staff.data && activeStaff ? (attCounts.present + attCounts.late) / activeStaff : null}
            tone={attCounts && attCounts.absent > 0 ? 'attention' : 'default'}
          />
        )}
        {canTracking && (
          <Kpi
            loading={track.isLoading}
            error={track.error} label={t('dashboard.onDuty')}
            icon={LocateFixed}
            href="/mf/tracking/"
            value={formatNumber(onDuty.length)}
            sub={t('dashboard.gpsOffN', { n: formatNumber(gpsOff) })}
            footer={trackIssues.length ? t('dashboard.issuesN', { n: formatNumber(trackIssues.length) }) : t('dashboard.allTracked')}
            tone={trackIssues.length ? 'attention' : 'default'}
          />
        )}
      </div>

      {showAction && (
        <Card className="mt-4" data-testid="actions">
          <CardHeader title={t('dashboard.actions.title')} subtitle={t('dashboard.actions.sub')} />
          <div className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-2 xl:grid-cols-4">
            {canPins && <ActionStat icon={MapPinCheck} label={t('dashboard.actions.pins')} count={ov.data?.pinsWaiting} error={ov.error} href="/mf/pins/" />}
            {canLeave && <ActionStat icon={CalendarOff} label={t('dashboard.actions.leave')} count={leavePending} error={leave.error} href="/mf/leave/" />}
            {canConflicts && <ActionStat icon={GitMerge} label={t('dashboard.actions.conflicts')} count={ov.data?.conflicts} error={ov.error} href="/mf/collections/conflicts/" />}
            {canInbox && <ActionStat icon={Inbox} label={t('dashboard.actions.inbox')} count={inbox.data?.items.length} error={inbox.error} href="/mf/inbox/" />}
          </div>
        </Card>
      )}

      <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-12">
        <TrendCard className="xl:col-span-8" points={trend} n={n} periodLabel={periodLabel} s={st(ds)} href={link(canConflicts, '/mf/collections/')} />
        <MethodCard className="xl:col-span-4" items={byMethod.data?.items ?? []} total={byMethod.data?.totals.totalPoisha ?? 0} periodLabel={periodLabel} s={st(byMethod)} />
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-12">
        <StaffCard className="xl:col-span-6" items={byStaff.data?.items ?? []} periodLabel={periodLabel} s={st(byStaff)} />
        <AgeingCard className="xl:col-span-6" rows={pf.data?.ageing} s={st(pf)} href={link(g.can('mf.loan.view'), '/mf/loans/')} />
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {canCustomers && <PayStateCard counts={pay.counts} s={{ loading: pay.isLoading, error: pay.error, onRetry: pay.refetch }} />}
        <PromisesCard counts={pr.data ? pc : null} promisedPoisha={pr.data?.totals.promisedPoisha ?? 0} paidPoisha={pr.data?.totals.paidPoisha ?? 0} s={st(pr)} />
        {canAttendance && <AttendanceCard counts={attCounts} s={st(att)} />}
      </div>

      {several && <BranchesCard className="mt-4" rows={branchRows} periodLabel={periodLabel} s={{ loading: cmp.isLoading, error: cmp.error, onRetry: cmp.refetch }} />}

      <AttentionCard
        className="mt-4"
        worst={canCustomers ? { state: st(worst), rows: worst.data?.items ?? [] } : undefined}
        tracking={canTracking ? { state: st(track), rows: trackIssues } : undefined}
        conflicts={canConflicts ? { state: st(conflicts), rows: conflicts.data?.items ?? [] } : undefined}
        conflictCount={ov.data?.conflicts}
        inbox={canInbox ? { state: st(inbox), rows: (inbox.data?.items ?? []).filter((i) => i.severity === 'critical' || i.severity === 'warning') } : undefined}
      />
    </>
  );
}
