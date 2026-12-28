'use client';
import { useTranslation } from 'react-i18next';
import { cn } from '@/shared/lib/cn';
import { useUi } from '@/shared/lib/ui-store';
import { formatDate, formatDuration, formatNumber, formatWeekday, formatWeekdayNarrow } from '@/shared/lib/format';
import { UserCog } from 'lucide-react';
import { DropdownContent, DropdownItem, DropdownLabel, DropdownMenu, DropdownTrigger, Tooltip } from '@/shared/ui/primitives';
import { isOverridden } from '../model/override';
import type { AttendanceDay, SummaryRow } from '../api/attendance';
import { halfSteps, isHalfDay, lateKind, lateTiers, type LateRules, type Status } from '../model/attendance';

/** Cell colour + letter: colour is never the only signal (03 §1). */
export const CELL: Record<Status, string> = {
  present: 'bg-success-bg text-success',
  off_duty: 'bg-success-bg text-success',
  on_duty: 'bg-success-bg text-success',
  on_break: 'bg-info-bg text-info',
  late: 'bg-warning-bg text-warning',
  absent: 'bg-danger-bg text-danger',
  leave: 'bg-info-bg text-info',
  holiday: 'bg-surface-hover text-fg-secondary',
  weekly_off: 'bg-surface-hover text-fg-secondary',
  not_started: 'bg-st-pending-bg text-st-pending',
};
export const LEGEND: Status[] = ['present', 'late', 'absent', 'leave', 'weekly_off', 'holiday'];

export function MonthMatrix({ staff, days, byUser, summary, rules, today, onPick, onOpenDay, onOverride }: {
  staff: { id: string; name: string }[];
  days: string[];
  byUser: Map<string, Map<string, AttendanceDay>>;
  summary: Map<string, SummaryRow>;
  rules: LateRules;
  today: string;
  onPick: (date: string) => void;
  /** FR-W-082: with these a day cell is a menu: open the day, override it (attendance.override) */
  onOpenDay?: (userId: string, date: string) => void;
  onOverride?: (user: { id: string; name: string }, date: string) => void;
}) {
  const { t } = useTranslation('attendance');
  const locale = useUi((s) => s.locale);
  return (
    // att-month-sheet: on paper the whole month fits one landscape A4 width (globals.css)
    <div className="att-month-sheet overflow-hidden rounded-md border border-line bg-surface shadow-e1">
      <div className="overflow-x-auto">
        <table className="w-full border-separate border-spacing-0 text-sm">
          <caption className="sr-only">{t('view.month')}</caption>
          <thead>
            <tr className="bg-surface-subtle text-xs text-fg-secondary">
              <th scope="col" className="sticky start-0 z-10 min-w-44 border-b border-line bg-surface-subtle px-4 py-2 text-start font-medium">{t('col.staff')}</th>
              {days.map((d) => (
                <th key={d} scope="col" className={cn('border-b border-line px-0.5 py-1.5 text-center font-medium', d === today && 'text-primary')}>
                  <button type="button" onClick={() => onPick(d)} className="mx-auto grid w-7 rounded-xs py-0.5 hover:bg-surface-hover print:hidden" aria-label={formatDate(d)}>
                    <span className="text-[10px] leading-3 text-fg-tertiary" aria-hidden>{formatWeekday(d)}</span>
                    <span className="tabular" aria-hidden>{formatNumber(Number(d.slice(8)))}</span>
                  </button>
                  {/* paper: plain text, because browsers leave buttons out of the header they repeat on the next pages */}
                  <span className="hidden print:block" aria-hidden data-testid="print-day">
                    <span className="block font-normal text-fg-tertiary">{formatWeekdayNarrow(d)}</span>
                    <span className="tabular block">{formatNumber(Number(d.slice(8)))}</span>
                  </span>
                </th>
              ))}
              {(['present', 'late', 'absent', 'leave'] as const).map((k) => (
                <th key={k} scope="col" className="border-b border-s border-line px-2.5 py-2 text-end font-medium whitespace-nowrap">{t(`status.${k}`)}</th>
              ))}
              {/* FR-W-076 (contract 1.55.0): small lates (n of 3 toward the next absent day), big lates, half days, deduction */}
              {(['smallLates', 'bigLates', 'halfDays', 'lateDeduction'] as const).map((k) => (
                <th key={k} scope="col" className="border-b border-line px-2.5 py-2 text-end font-medium whitespace-nowrap">
                  <Tooltip content={t(`help.${k}`, { per: formatNumber(rules.smallLatesPerAbsent), min: formatDuration(rules.bigLateAfterMin) })}>
                    <span tabIndex={0} className="underline decoration-dotted underline-offset-4">{t(`col.${k}`)}</span>
                  </Tooltip>
                </th>
              ))}
              <th scope="col" className="border-b border-line px-3 py-2 text-end font-medium whitespace-nowrap">{t('col.lateMin')}</th>
              <th scope="col" className="border-b border-line px-3 py-2 text-end font-medium whitespace-nowrap">{t('col.overtime')}</th>
            </tr>
          </thead>
          <tbody>
            {staff.map((u) => {
              const row = byUser.get(u.id);
              const s = summary.get(u.id);
              const lt = lateTiers(s, rules);
              return (
                <tr key={u.id} className="group">
                  <th scope="row" className="sticky start-0 z-10 max-w-52 truncate border-b border-line bg-surface px-4 py-1.5 text-start font-medium text-fg group-last:border-0" lang={locale}>{u.name}</th>
                  {days.map((d) => {
                    const day = row?.get(d);
                    const st = day?.status;
                    return (
                      <td key={d} className="border-b border-line px-0.5 py-1 text-center group-last:border-0">
                        {st ? (
                          (() => {
                            const over = isOverridden(day);
                            const tip = `${formatDate(d, { withYear: false })} · ${t(`status.${st}`)}${(day.lateMin ?? 0) > 0 ? ` · ${t('lateBy', { d: formatDuration(day.lateMin ?? 0) })}` : ''}${lateKind(day) !== 'none' ? ` · ${t(`common:status.${lateKind(day) === 'big' ? 'late_big' : 'late_small'}`)}` : ''}${isHalfDay(day) ? ` · ${t('common:status.half_day')}` : ''}${(day.overBreakMin ?? 0) > 0 ? ` · ${t('overBreak', { d: formatDuration(day.overBreakMin ?? 0) })}` : ''}${(day.overtimeMin ?? 0) > 0 ? ` · ${t('overtimeBy', { d: formatDuration(day.overtimeMin ?? 0) })}` : ''}${day.corrected ? ` · ${t('corrected')}` : ''}${over ? ` · ${t('override.tip', { reason: day.override?.reason ?? '' })}` : ''}`;
                            const look = cn('relative mx-auto grid size-7 place-items-center rounded-xs text-[11px] font-semibold', CELL[st], day.corrected && 'ring-1 ring-line-strong', isHalfDay(day) && 'ring-1 ring-danger', over && 'ring-2 ring-primary');
                            const inner = (
                              <>
                                <span aria-hidden>{t(`short.${st}`)}</span>
                                {/* FR-W-076: a half duty day carries a ½ corner mark (and the ring), never colour alone */}
                                {isHalfDay(day) && <span aria-hidden className="absolute -end-1 -top-1 grid size-3.5 place-items-center rounded-full bg-danger-bg text-[9px] leading-none font-bold text-danger ring-1 ring-danger">½</span>}
                                {/* FR-W-082: an admin override carries the person-cog mark (and a ring) */}
                                {over && <span aria-hidden className="absolute -start-1 -bottom-1 grid size-3.5 place-items-center rounded-full bg-primary-subtle text-primary ring-1 ring-primary"><UserCog className="size-2.5" strokeWidth={2.5} /></span>}
                                <span className="sr-only">{t(`status.${st}`)}{isHalfDay(day) ? `, ${t('common:status.half_day')}` : ''}{over ? `, ${t('common:status.att_overridden')}` : ''}</span>
                              </>
                            );
                            if (!onOpenDay) {
                              return (
                                <Tooltip content={tip}>
                                  <span tabIndex={0} className={look} data-half-day={isHalfDay(day) || undefined} data-overridden={over || undefined}>{inner}</span>
                                </Tooltip>
                              );
                            }
                            return (
                              <DropdownMenu>
                                <Tooltip content={tip}>
                                  <DropdownTrigger asChild>
                                    <button type="button" className={cn(look, 'hover:brightness-95 focus-visible:outline-2 focus-visible:outline-primary')} data-half-day={isHalfDay(day) || undefined} data-overridden={over || undefined} data-testid="matrix-cell" data-date={d} aria-label={t('override.cell', { name: u.name, date: formatDate(d), status: t(`status.${st}`) }) + (over ? `, ${t('common:status.att_overridden')}` : '')}>
                                      {inner}
                                    </button>
                                  </DropdownTrigger>
                                </Tooltip>
                                <DropdownContent align="center">
                                  <DropdownLabel>{u.name} · {formatDate(d)}</DropdownLabel>
                                  <DropdownItem onSelect={() => onOpenDay(u.id, d)}>{t('override.openDay')}</DropdownItem>
                                  {onOverride && (
                                    <DropdownItem onSelect={() => onOverride(u, d)} data-testid="matrix-override">
                                      <UserCog className="size-4" aria-hidden />
                                      {t('override.action')}
                                    </DropdownItem>
                                  )}
                                </DropdownContent>
                              </DropdownMenu>
                            );
                          })()
                        ) : (
                          <span className="text-fg-tertiary" aria-hidden>·</span>
                        )}
                      </td>
                    );
                  })}
                  <td className="tabular border-b border-s border-line px-2.5 py-1.5 text-end group-last:border-b-0">{formatNumber(s?.present ?? 0)}</td>
                  <td className={cn('tabular border-b border-line px-2.5 py-1.5 text-end group-last:border-0', (s?.late ?? 0) > 0 && 'font-medium text-warning')}>{formatNumber(s?.late ?? 0)}</td>
                  <td className={cn('tabular border-b border-line px-2.5 py-1.5 text-end group-last:border-0', (s?.absent ?? 0) > 0 && 'font-medium text-danger')}>{formatNumber(s?.absent ?? 0)}</td>
                  <td className="tabular border-b border-line px-2.5 py-1.5 text-end group-last:border-0">{formatNumber(s?.leave ?? 0)}</td>
                  <td className={cn('tabular border-b border-line px-2.5 py-1.5 text-end whitespace-nowrap group-last:border-0', lt.small > 0 && 'font-medium text-warning')} data-testid="small-lates">
                    {lt.small > 0 ? formatNumber(lt.small) : '—'}
                    {lt.towardNext != null && lt.small > 0 && (
                      <>{' '}<span className="text-xs font-normal text-fg-tertiary">({t('ofPer', { n: formatNumber(lt.towardNext), per: formatNumber(rules.smallLatesPerAbsent) })})</span></>
                    )}
                  </td>
                  <td className={cn('tabular border-b border-line px-2.5 py-1.5 text-end group-last:border-0', lt.big > 0 && 'font-medium text-st-overdue')} data-testid="big-lates">{lt.big > 0 ? formatNumber(lt.big) : '—'}</td>
                  <td className={cn('tabular border-b border-line px-2.5 py-1.5 text-end whitespace-nowrap group-last:border-0', lt.halfDays > 0 && 'font-medium text-danger')} data-testid="half-days">
                    {lt.halfDays > 0 ? formatNumber(lt.halfDays) : '—'}
                    {/* FR-W-082 (1.60.0): half days an admin set are said beside the late half days (not a late, not in the late deduction) */}
                    {lt.manualHalfDays > 0 && <>{' '}<span className="text-xs font-normal text-fg-tertiary" data-testid="manual-half-days">({t('override.manualHalf', { n: formatNumber(lt.manualHalfDays) })})</span></>}
                  </td>
                  <td className={cn('tabular border-b border-line px-2.5 py-1.5 text-end whitespace-nowrap group-last:border-0', lt.deductionDays > 0 && 'font-medium text-danger')} data-testid="late-deduction">
                    {lt.deductionDays > 0 ? t('days', { n: formatNumber(halfSteps(lt.deductionDays).value, { decimals: halfSteps(lt.deductionDays).decimals }), count: halfSteps(lt.deductionDays).value }) : '—'}
                  </td>
                  <td className="tabular border-b border-line px-3 py-1.5 text-end whitespace-nowrap group-last:border-0">{(s?.lateMin ?? 0) > 0 ? formatDuration(s?.lateMin ?? 0) : '—'}</td>
                  <td className={cn('tabular border-b border-line px-3 py-1.5 text-end whitespace-nowrap group-last:border-0', (s?.overtimeMin ?? 0) > 0 && 'font-medium text-info')}>{(s?.overtimeMin ?? 0) > 0 ? formatDuration(s?.overtimeMin ?? 0) : '—'}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <ul className="flex flex-wrap gap-x-4 gap-y-1.5 border-t border-line px-4 py-2.5 text-xs text-fg-secondary">
        {LEGEND.map((s) => (
          <li key={s} className="inline-flex items-center gap-1.5">
            <span className={cn('grid size-5 place-items-center rounded-xs text-[10px] font-semibold', CELL[s])} aria-hidden>{t(`short.${s}`)}</span>
            {t(`status.${s}`)}
          </li>
        ))}
        <li className="inline-flex items-center gap-1.5">
          <span className="relative grid size-5 place-items-center rounded-xs bg-warning-bg text-[10px] font-semibold text-warning ring-1 ring-danger" aria-hidden>
            {t('short.late')}
            <span className="absolute -end-1 -top-1 grid size-3 place-items-center rounded-full bg-danger-bg text-[8px] leading-none font-bold text-danger ring-1 ring-danger">½</span>
          </span>
          {t('common:status.half_day')}
        </li>
        <li className="inline-flex items-center gap-1.5">
          <span className="relative grid size-5 place-items-center rounded-xs bg-surface-hover text-[10px] font-semibold text-fg-secondary ring-2 ring-primary" aria-hidden>
            {t('short.absent')}
            <span className="absolute -start-1 -bottom-1 grid size-3 place-items-center rounded-full bg-primary-subtle text-primary ring-1 ring-primary"><UserCog className="size-2" strokeWidth={2.5} /></span>
          </span>
          {t('common:status.att_overridden')}
        </li>
      </ul>
    </div>
  );
}
