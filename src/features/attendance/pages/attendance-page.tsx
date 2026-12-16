'use client';
import { DateInput } from '@/shared/ui/date-input';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CalendarDays, CameraOff, ChevronLeft, ChevronRight, ClockAlert, PencilLine, UserCheck, UserCog, UserX, MoreHorizontal } from 'lucide-react';
import { cn } from '@/shared/lib/cn';
import { useUi } from '@/shared/lib/ui-store';
import { useCan, useFlag } from '@/shared/auth/session';
import { formatDate, formatDuration, formatMonth, formatNumber, formatTime, formatWeekday, pickText } from '@/shared/lib/format';
import { addDays, todayDhaka } from '@/shared/lib/time';
import { oneOf, useUrlState } from '@/shared/lib/url-state';
import { PageHeader } from '@/shared/ui/page';
import { PrintButton, PrintOnly } from '@/shared/ui/print';
import { DataTable, type Column } from '@/shared/ui/data-table';
import { EmptyState, ErrorBanner, Skeleton } from '@/shared/ui/feedback';
import { Badge, StatusBadge } from '@/shared/ui/badge';
import type { Tone } from '@/shared/ui/status';
import { DropdownContent, DropdownItem, DropdownMenu, DropdownTrigger, Segmented } from '@/shared/ui/primitives';
import { Button } from '@/shared/ui/button';
import { autoRefreshState } from '@/shared/api/auto-refresh';
import { UpdatedAt } from '@/shared/ui/updated-at';
import { useDays, useLateRules, useStaff, useSummary, type AttendanceDay } from '../api/attendance';
import { DAY_FILTERS, countDay, index, isHalfDay, lastDay, lateKind, lateRulesOf, matchesFilter, missingSelfie, monthDays, monthOf, offDayWorked, shiftMonth, sortDay, type Status } from '../model/attendance';
import { MonthMatrix } from '../components/month-matrix';
import { CorrectionDialog } from '../components/correction-dialog';
import { DayDrawer } from '../components/day-drawer';
import { OverrideDialog, type OverrideTarget } from '../components/override-dialog';
import { OverrideBadge } from '../components/override-panel';
import { isOverridden } from '../model/override';

const TONE: Record<Status, Tone> = {
  on_duty: 'success', on_break: 'info', off_duty: 'neutral', present: 'success', late: 'warning', absent: 'danger',
  leave: 'info', holiday: 'neutral', weekly_off: 'neutral', not_started: 'pending',
};
const VIEWS = ['day', 'month'] as const;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const ISO_MONTH = /^\d{4}-\d{2}$/;

interface Row { id: string; name: string; code: string; day?: AttendanceDay }

const FILTER_COUNT: Record<(typeof DAY_FILTERS)[number], (c: ReturnType<typeof countDay>) => number> = {
  not_started: (c) => c.notStarted, absent: (c) => c.absent, leave: (c) => c.leave, late: (c) => c.late, big_late: (c) => c.bigLate, half_day: (c) => c.halfDay,
};

export function AttendancePage() {
  const { t } = useTranslation('attendance');
  const locale = useUi((s) => s.locale);
  useUi((s) => s.bnDigits);
  const canManage = useCan('attendance.manage');
  // FR-W-082 (contract 1.60.0): super admin by default
  const canOverride = useCan('attendance.override');
  // FR-W-080 (contract 1.58.0): tracking gap minutes come from the location module
  const tracking = useFlag('module.location');
  const url = useUrlState();
  const today = todayDhaka();
  const view = oneOf(url.get('view'), VIEWS, 'day');
  const date = ISO_DATE.test(url.get('date')) && url.get('date') <= today ? url.get('date') : today;
  const month = ISO_MONTH.test(url.get('month')) && url.get('month') <= monthOf(today) ? url.get('month') : monthOf(today);
  const staff = useStaff();
  const [target, setTarget] = useState<{ userId: string; name: string; date: string } | null>(null);
  const [overrideTarget, setOverrideTarget] = useState<OverrideTarget | null>(null);
  // FR-W-088: today (or the current month) reloads every minute; it waits while the day drawer or a dialog is open
  const refresh = {
    live: view === 'day' ? date === today : month === monthOf(today),
    paused: !!target || !!overrideTarget || (view === 'day' && !!(url.get('drawer') || url.get('userId'))),
  };
  const dayQ = useDays(view === 'day' ? date : `${month}-01`, view === 'day' ? date : lastDay(month), refresh);
  const summaryQ = useSummary(month, view === 'month' ? refresh : { live: false });
  const rulesQ = useLateRules();
  const rules = useMemo(() => lateRulesOf(rulesQ.data), [rulesQ.data]);
  // FR-W-076: day list filter (every late day, big lates, half duty days); the dashboard's half-day count links here
  const filterRaw = oneOf(url.get('filter'), ['', ...DAY_FILTERS], '');
  const filter = view === 'day' && filterRaw ? filterRaw : null;

  const people = useMemo(() => (staff.data ?? []).map((u) => ({ id: u.id!, name: pickText(u.name, locale), code: u.employeeCode ?? '' })), [staff.data, locale]);
  const byUser = useMemo(() => index(dayQ.data), [dayQ.data]);
  const allRows: Row[] = useMemo(() => sortDay(people.map((p) => ({ ...p, day: byUser.get(p.id)?.get(date) }))), [people, byUser, date]);
  const rows = useMemo(() => allRows.filter((r) => matchesFilter(r.day, filter)), [allRows, filter]);
  const counts = countDay(allRows.map((r) => r.day).filter((d): d is AttendanceDay => !!d));
  const summary = useMemo(() => new Map((summaryQ.data ?? []).map((s) => [s.userId!, s])), [summaryQ.data]);
  // the month table's late columns and deductions come from the summary: until it is in, a "—" would read as "no
  // deduction" (seen as an intermittent e2e failure: every deduction "—" for a moment after the days arrived)
  const loading = staff.isLoading || dayQ.isLoading || (view === 'month' && summaryQ.isLoading);
  // FR-W-079: field-api inbox links (`attendance.selfie_upload_stuck`, `attendance.absent`) say `?userId=…&date=…`
  const openId = view === 'day' ? url.get('drawer') || url.get('userId') : '';
  const openRow = rows.find((r) => r.id === openId);

  const columns: Column<Row>[] = [
    {
      id: 'staff',
      header: t('col.staff'),
      priority: 1,
      mobile: 'title',
      cell: (r) => (
        <div className="min-w-0">
          <span className="block max-w-[220px] truncate font-medium text-fg" lang={locale}>{r.name}</span>
          <span className="block font-mono text-xs text-fg-tertiary">{r.code}</span>
        </div>
      ),
    },
    {
      id: 'status',
      header: t('col.status'),
      priority: 1,
      mobile: 'badges',
      cell: (r) => {
        const s = r.day?.status ?? 'not_started';
        return (
          <span className="inline-flex flex-wrap items-center gap-1.5">
            <Badge tone={TONE[s]}>{t(`status.${s}`)}</Badge>
            {isHalfDay(r.day) && <StatusBadge status="half_day" testId="half-day" />}
            {isOverridden(r.day) && <OverrideBadge reason={r.day?.override?.reason} />}
            {r.day?.corrected && <Badge tone="neutral" icon={PencilLine}>{t('corrected')}</Badge>}
            {r.day?.autoClosed && <Badge tone="warning" icon={false}>{t('autoClosed')}</Badge>}
            {offDayWorked(r.day) && <Badge tone="info" icon={false}>{t('offDayWorked')}</Badge>}
            {(r.day?.overBreakMin ?? 0) > 0 && <Badge tone="danger" icon={false}>{t('overBreak', { d: formatDuration(r.day!.overBreakMin!) })}</Badge>}
            {missingSelfie(r.day) && <Badge tone="danger" icon={CameraOff}>{t('noSelfie')}</Badge>}
          </span>
        );
      },
    },
    { id: 'in', header: t('col.in'), priority: 1, mobile: 'meta', cell: (r) => (r.day?.firstIn ? <span className="tabular">{formatTime(r.day.firstIn)}</span> : <span className="text-fg-tertiary">—</span>) },
    { id: 'out', header: t('col.out'), priority: 2, mobile: 'meta', cell: (r) => (r.day?.lastOut ? <span className="tabular">{formatTime(r.day.lastOut)}</span> : <span className="text-fg-tertiary">—</span>) },
    {
      id: 'late',
      header: t('col.late'),
      align: 'end',
      priority: 2,
      mobile: 'amount',
      // FR-W-076: late minutes from the shift start and the kind (small / big), colour + icon + label
      cell: (r) => {
        const k = lateKind(r.day);
        if (k === 'none') return <span className="text-fg-tertiary">—</span>;
        return (
          <span className="inline-flex flex-wrap items-center justify-end gap-1.5">
            {(r.day?.lateMin ?? 0) > 0 && <span className={cn('tabular font-medium', k === 'big' ? 'text-st-overdue' : 'text-warning')}>{formatDuration(r.day!.lateMin!)}</span>}
            <StatusBadge status={k === 'big' ? 'late_big' : 'late_small'} testId="late-kind" />
          </span>
        );
      },
    },
    { id: 'break', header: t('col.break'), align: 'end', priority: 3, cell: (r) => ((r.day?.breakMin ?? 0) > 0 ? <span className={cn('tabular', (r.day?.overBreakMin ?? 0) > 0 && 'font-medium text-danger')}>{formatDuration(r.day!.breakMin!)}</span> : <span className="text-fg-tertiary">—</span>) },
    { id: 'duty', header: t('col.duty'), align: 'end', priority: 3, cell: (r) => ((r.day?.dutyMin ?? 0) > 0 ? <span className="tabular">{formatDuration(r.day!.dutyMin!)}</span> : <span className="text-fg-tertiary">—</span>) },
    ...(tracking
      ? [
          { id: 'gpsOff', header: t('col.gpsOff'), align: 'end' as const, priority: 3 as const, cell: (r: Row) => <GapMin min={r.day?.gpsOffMin} tone="text-danger" testId="gps-off-min" /> },
          { id: 'silent', header: t('col.silent'), align: 'end' as const, priority: 3 as const, cell: (r: Row) => <GapMin min={r.day?.silentMin} tone="text-st-overdue" testId="silent-min" /> },
        ]
      : []),
    { id: 'overtime', header: t('col.overtime'), align: 'end', priority: 3, cell: (r) => ((r.day?.overtimeMin ?? 0) > 0 ? <span className="tabular font-medium text-info">{formatDuration(r.day!.overtimeMin!)}</span> : <span className="text-fg-tertiary">—</span>) },
    ...(canManage || canOverride
      ? [{
          id: 'act',
          header: t('col.action'),
          align: 'end' as const,
          priority: 2 as const,
          hideable: false,
          cell: (r: Row) => (
            // audit list B: one ⋯ menu per row instead of two text buttons (54 links on 27 rows made the table 2,400 px tall)
            <span className="inline-flex justify-end print:hidden" onClick={(e) => e.stopPropagation()}>
              <DropdownMenu>
                <DropdownTrigger asChild>
                  <Button size="icon-sm" variant="ghost" aria-label={t('rowActions', { name: r.name })} data-testid="row-actions">
                    <MoreHorizontal className="size-4" aria-hidden />
                  </Button>
                </DropdownTrigger>
                <DropdownContent>
                  {canManage && (
                    <DropdownItem onSelect={() => setTarget({ userId: r.id, name: r.name, date })}>
                      <PencilLine className="size-4" aria-hidden />
                      {t('correct')}
                    </DropdownItem>
                  )}
                  {canOverride && (
                    <DropdownItem onSelect={() => setOverrideTarget({ userId: r.id, name: r.name, date, current: r.day?.override?.status ?? null })} data-testid="override-row">
                      <UserCog className="size-4" aria-hidden />
                      {t('override.action')}
                    </DropdownItem>
                  )}
                </DropdownContent>
              </DropdownMenu>
            </span>
          ),
        }]
      : []),
  ];

  const stepDay = (by: number) => {
    const next = addDays(date, by);
    if (next <= today) url.set({ date: next === today ? null : next });
  };
  const stepMonth = (by: number) => {
    const next = shiftMonth(month, by);
    if (next <= monthOf(today)) url.set({ month: next === monthOf(today) ? null : next });
  };

  return (
    <>
      <PageHeader title={t('title')} actions={<PrintButton name={`${t('title')} - ${view === 'day' ? date : month}`} />}>
        <span>{t('subtitle')}</span>
        <UpdatedAt at={dayQ.dataUpdatedAt} fetching={dayQ.isFetching} state={autoRefreshState(refresh)} onRefresh={() => (void dayQ.refetch(), view === 'month' && void summaryQ.refetch())} />
      </PageHeader>

      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Segmented label={t('view.label')} value={view} onChange={(v) => url.set({ view: v === 'day' ? null : v })} options={VIEWS.map((v) => ({ value: v, label: t(`view.${v}`) }))} />
        {view === 'day' ? (
          <div className="flex items-center gap-1.5">
            <PrintOnly className="text-base font-medium text-fg">{formatWeekday(date)} · {formatDate(date)}</PrintOnly>
            <Button size="sm" className="print:hidden" onClick={() => stepDay(-1)} aria-label={t('prevDay')}><ChevronLeft className="size-4 rtl:rotate-180" aria-hidden /></Button>
            <DateInput aria-label={t('date')} value={date} max={today} onChange={(e) => ISO_DATE.test(e.target.value) && url.set({ date: e.target.value === today ? null : e.target.value })} className="h-9 w-44 print:hidden" />
            <Button size="sm" className="print:hidden" onClick={() => stepDay(1)} disabled={date >= today} aria-label={t('nextDay')}><ChevronRight className="size-4 rtl:rotate-180" aria-hidden /></Button>
            {date !== today && <Button size="sm" variant="ghost" className="print:hidden" onClick={() => url.set({ date: null })}>{t('today')}</Button>}
          </div>
        ) : (
          <div className="flex items-center gap-1.5">
            <Button size="sm" className="print:hidden" onClick={() => stepMonth(-1)} aria-label={t('prevMonth')}><ChevronLeft className="size-4 rtl:rotate-180" aria-hidden /></Button>
            <span className="min-w-36 text-center text-base font-medium text-fg" aria-live="polite">{formatMonth(month)}</span>
            <Button size="sm" className="print:hidden" onClick={() => stepMonth(1)} disabled={month >= monthOf(today)} aria-label={t('nextMonth')}><ChevronRight className="size-4 rtl:rotate-180" aria-hidden /></Button>
          </div>
        )}
      </div>

      {view === 'day' ? (
        <>
          <dl className="mb-4 grid grid-cols-2 gap-px overflow-hidden rounded-md border border-line bg-line shadow-e1 sm:grid-cols-4 [&>*]:bg-surface">
            <Kpi icon={UserCheck} label={t('kpi.worked')} value={loading ? null : `${formatNumber(counts.worked)} / ${formatNumber(allRows.length)}`} sub={`${formatWeekday(date)} · ${formatDate(date, { withYear: false })}`} />
            <Kpi icon={CalendarDays} label={t('kpi.onDuty')} value={loading ? null : formatNumber(counts.onDuty)} sub={t('kpi.onDutySub')} />
            <Kpi icon={ClockAlert} label={t('kpi.late')} value={loading ? null : formatNumber(counts.late)} warn={counts.late > 0} sub={!loading && counts.late > 0 ? t('kpi.lateSplit', { small: formatNumber(counts.smallLate), big: formatNumber(counts.bigLate), half: formatNumber(counts.halfDay) }) : undefined} />
            <Kpi icon={UserX} label={t('kpi.absent')} value={loading ? null : formatNumber(counts.absent + (date < today ? counts.notStarted : 0))} danger={counts.absent > 0} sub={date === today && counts.notStarted > 0 ? t('kpi.notStarted', { n: formatNumber(counts.notStarted) }) : undefined} />
          </dl>
          <div className="mb-3 print:hidden">
            <Segmented
              label={t('filter.label')}
              value={filter ?? 'all'}
              onChange={(v) => url.set({ filter: v === 'all' ? null : v })}
              options={(['all', ...DAY_FILTERS] as const).map((v) => ({ value: v, label: t(`filter.${v}`), count: loading || v === 'all' ? undefined : FILTER_COUNT[v](counts) }))}
            />
          </div>
          <DataTable
            tableId="attendance-day"
            caption={t('view.day')}
            columns={columns}
            rows={loading ? undefined : rows}
            rowKey={(r) => r.id}
            activeRowKey={openId || null}
            onRowClick={(r) => url.set({ drawer: r.id }, { push: true })}
            loading={loading}
            error={dayQ.error ?? staff.error}
            onRetry={() => (void dayQ.refetch(), void staff.refetch())}
            empty={filter ? <EmptyState icon={ClockAlert} title={t(`filter.empty.${filter}`)} /> : <EmptyState icon={UserCheck} title={t('empty')} />}
          />
        </>
      ) : dayQ.error || summaryQ.error ? (
        <ErrorBanner error={dayQ.error ?? summaryQ.error} onRetry={() => (void dayQ.refetch(), void summaryQ.refetch())} />
      ) : loading ? (
        <Skeleton className="h-96 w-full rounded-md" />
      ) : !people.length ? (
        <EmptyState icon={UserCheck} title={t('empty')} />
      ) : (
        <MonthMatrix
          staff={people}
          days={monthDays(month, today)}
          byUser={byUser}
          summary={summary}
          rules={rules}
          today={today}
          onPick={(d) => url.set({ view: null, date: d === today ? null : d }, { push: true })}
          onOpenDay={(userId, d) => url.set({ view: null, date: d === today ? null : d, drawer: userId }, { push: true })}
          onOverride={canOverride ? (u, d) => setOverrideTarget({ userId: u.id, name: u.name, date: d, current: byUser.get(u.id)?.get(d)?.override?.status ?? null }) : undefined}
        />
      )}

      <DayDrawer target={openRow ? { userId: openRow.id, name: openRow.name, date, day: openRow.day } : null} onClose={() => url.set({ drawer: null, userId: null })} />
      <CorrectionDialog target={target} onClose={() => setTarget(null)} />
      <OverrideDialog target={overrideTarget} onClose={() => setOverrideTarget(null)} />
    </>
  );
}

/** FR-W-080: minutes of a day lost to GPS off / silence; "—" when none or unknown (null: not worked, or no tracking data). */
function GapMin({ min, tone, testId }: { min: number | null | undefined; tone: string; testId: string }) {
  return min != null && min > 0 ? <span className={cn('tabular font-medium', tone)} data-testid={testId}>{formatDuration(min)}</span> : <span className="text-fg-tertiary">—</span>;
}

function Kpi({ icon: Icon, label, value, sub, warn, danger }: { icon: typeof UserCheck; label: string; value: string | null; sub?: string; warn?: boolean; danger?: boolean }) {
  return (
    <div className="px-4 py-3.5">
      <dt className="flex items-center gap-1.5 text-xs font-medium text-fg-tertiary">
        <Icon className="size-3.5" aria-hidden />
        {label}
      </dt>
      <dd className="mt-1">
        <span className={cn('tabular block text-xl font-semibold', danger ? 'text-danger' : warn ? 'text-warning' : 'text-fg')}>{value ?? <Skeleton className="h-7 w-16" />}</span>
        {sub && <span className="mt-0.5 block text-xs text-fg-tertiary">{sub}</span>}
      </dd>
    </div>
  );
}
