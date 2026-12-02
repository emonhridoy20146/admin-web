'use client';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Lock, PencilLine } from 'lucide-react';
import { cn } from '@/shared/lib/cn';
import { formatDate, formatDuration, formatMoney, formatNumber, formatTime, formatWeekday } from '@/shared/lib/format';
import { todayDhaka } from '@/shared/lib/time';
import { useUi } from '@/shared/lib/ui-store';
import type { StaffTabProps } from '@/shared/feature/types';
import { StatusBadge } from '@/shared/ui/badge';
import { EmptyState } from '@/shared/ui/feedback';
import { CalendarX } from 'lucide-react';
import { useHrAttendance } from '../api/hr';
import { dayMarks, dayStatus, erpText, monthOf, type HrDay, type HrMonth } from '../model/hr';
import { ErpSourceLine, HrState, MonthStepper } from './hr-common';
import { OwnerRules } from './owner-rules';

const n2 = (n: number) => formatNumber(n, { decimals: Number.isInteger(n) ? 0 : 1 });

/** FR-W-081 tab "ERP attendance": the month as the ERP counts it — each day with badges, and the month summary. */
export function HrAttendanceTab({ userId }: StaffTabProps) {
  const { t } = useTranslation('hr');
  useUi((s) => s.locale);
  const [month, setMonth] = useState(() => monthOf(todayDhaka()));
  const q = useHrAttendance(userId, month);
  return (
    <div className="space-y-4" data-testid="hr-attendance">
      <MonthStepper month={month} onChange={setMonth} />
      <HrState q={q} userId={userId}>
        {(m) => (
          <>
            <ErpSourceLine source={m.source} reason={m.reason} erpFetchedAt={m.erpFetchedAt} stale={m.stale} locked={m.summary?.locked} />
            {m.summary && <Summary m={m} />}
            {m.days.length ? (
              <ul className="divide-y divide-line overflow-hidden rounded-md border border-line" aria-label={t('attendance.days')}>
                {m.days.map((d) => <DayRow key={d.businessDate} d={d} />)}
              </ul>
            ) : (
              <EmptyState icon={CalendarX} title={t('attendance.empty')} />
            )}
            <OwnerRules />
          </>
        )}
      </HrState>
    </div>
  );
}

function Summary({ m }: { m: HrMonth }) {
  const { t } = useTranslation('hr');
  const s = m.summary!;
  const deductionDays = s.absentDays + s.halfDays / 2 + s.lateDeductionDays;
  const cells: { label: string; value: string; sub?: string; tone?: 'warn' | 'bad' | 'good'; testId?: string }[] = [
    { label: t('attendance.present'), value: n2(s.presentDays) },
    { label: t('attendance.absent'), value: n2(s.absentDays), tone: s.absentDays ? 'bad' : undefined },
    { label: t('attendance.halfDays'), value: n2(s.halfDays), sub: s.manualHalfDays ? t('attendance.manualHalf', { n: n2(s.manualHalfDays) }) : undefined, tone: s.halfDays ? 'bad' : undefined },
    { label: t('attendance.lates'), value: t('attendance.lateSplit', { small: n2(s.smallLates), big: n2(s.bigLates) }), sub: s.lateDeductionDays ? t('attendance.lateDeduction', { n: n2(s.lateDeductionDays) }) : undefined, tone: s.smallLates + s.bigLates ? 'warn' : undefined },
    { label: t('attendance.offs'), value: t('attendance.offSplit', { holidays: n2(s.holidays), weekly: n2(s.weeklyOffs) }) },
    { label: t('attendance.offDayDuties'), value: n2(s.offDayDuties), sub: s.offDayDutyPayPoisha != null && s.offDayDuties ? t('attendance.offDayPay', { amount: formatMoney(s.offDayDutyPayPoisha), rate: s.offDayDutyRate ? erpText(s.offDayDutyRate) : '—' }) : undefined, tone: s.offDayDuties ? 'good' : undefined },
    { label: t('attendance.overtime'), value: formatDuration(s.overtimeNormalMin + s.overtimeOffDayMin), sub: t('attendance.overtimeSplit', { normal: formatDuration(s.overtimeNormalMin), off: formatDuration(s.overtimeOffDayMin) }) },
    { label: t('attendance.pending'), value: n2(s.pendingDays) },
    { label: t('attendance.deductionDays'), value: n2(deductionDays), sub: t('attendance.deductionSplit', { absent: n2(s.absentDays), half: n2(s.halfDays / 2), late: n2(s.lateDeductionDays) }), tone: deductionDays ? 'bad' : undefined, testId: 'hr-deduction-days' },
    { label: t('attendance.payableDays'), value: s.payableDays != null ? n2(s.payableDays) : '—', sub: s.payableDays == null ? t('attendance.payableLocal') : undefined, testId: 'hr-payable-days' },
  ];
  return (
    <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-md border border-line bg-line [&>*]:bg-surface">
      {cells.map((c) => (
        <div key={c.label} className="px-3.5 py-2.5" data-testid={c.testId}>
          <dt className="text-xs font-medium text-fg-tertiary">{c.label}</dt>
          <dd>
            <span className={cn('tabular block text-md font-semibold', c.tone === 'bad' ? 'text-danger' : c.tone === 'warn' ? 'text-warning' : c.tone === 'good' ? 'text-success' : 'text-fg')}>{c.value}</span>
            {c.sub && <span className="block text-xs text-fg-tertiary">{c.sub}</span>}
          </dd>
        </div>
      ))}
    </dl>
  );
}

function DayRow({ d }: { d: HrDay }) {
  const { t } = useTranslation('hr');
  const times = [d.firstIn ? formatTime(d.firstIn) : null, d.lastOut ? formatTime(d.lastOut) : null];
  return (
    <li className="px-3.5 py-2.5 text-sm" data-testid="hr-day" data-date={d.businessDate} data-status={d.status}>
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <span className="w-24 shrink-0 font-medium text-fg">
          {formatDate(d.businessDate)} <span className="text-xs font-normal text-fg-tertiary">{formatWeekday(d.businessDate)}</span>
        </span>
        <StatusBadge status={dayStatus(d)} />
        {dayMarks(d).map((k) => <StatusBadge key={k} status={k} />)}
        {d.locked && <Lock className="size-3.5 text-fg-tertiary" aria-label={t('locked')} />}
      </div>
      <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-fg-secondary">
        {d.holidayName && <span>{d.holidayName}</span>}
        {(times[0] || times[1]) && <span className="tabular">{t('attendance.inOut', { in: times[0] ?? '—', out: times[1] ?? '—' })}</span>}
        {d.shiftStart && d.shiftEnd && <span className="tabular text-fg-tertiary">{t('attendance.shift', { start: erpText(d.shiftStart), end: erpText(d.shiftEnd) })}</span>}
        {d.lateMin > 0 && <span className="text-warning">{t('attendance.lateBy', { d: formatDuration(d.lateMin) })}</span>}
        {d.overtimeMin > 0 && <span className="text-info">{t('attendance.overtimeBy', { d: formatDuration(d.overtimeMin) })}</span>}
        {d.planChoice && <span>{t(`attendance.plan.${d.planChoice}`)}</span>}
      </div>
      {d.corrected && (
        <p className="mt-1 flex items-start gap-1.5 text-xs text-fg-secondary">
          <PencilLine className="mt-0.5 size-3.5 shrink-0 text-fg-tertiary" aria-hidden />
          {t('attendance.corrected', { by: d.correction?.byName ?? t('attendance.office'), reason: d.correction?.reason ?? '—' })}
        </p>
      )}
    </li>
  );
}
