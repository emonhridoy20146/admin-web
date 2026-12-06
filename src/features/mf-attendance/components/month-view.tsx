'use client';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { CalendarHeart, ClockAlert, Hourglass, UserCheck, UserX, Users } from 'lucide-react';
import { cn } from '@/shared/lib/cn';
import { useUi } from '@/shared/lib/ui-store';
import { formatDate, formatDuration, formatNumber, formatWeekday } from '@/shared/lib/format';
import { Button } from '@/shared/ui/button';
import { EmptyState, ErrorBanner, Skeleton } from '@/shared/ui/feedback';
import { Tooltip } from '@/shared/ui/primitives';
import { hours, matchesQuery, monthDates, monthTotals, statusOf, sumTotals, type Person, type RawDay, type ViewStatus } from '../model/attendance';
import { KpiStrip, type Kpi } from './kpi-strip';
import { LOOK } from './status';

export const LEGEND: ViewStatus[] = ['present', 'late', 'half_day', 'absent', 'leave', 'off', 'holiday'];

/** Month heat map: one row per field staff member, one coloured cell per day, totals at the end; cards of day tiles on a phone. */
export function MonthView({ month, today, people, byUser, loading, error, onRetry, query, canOpen, onOpen, onClearFilters, filtersActive }: {
  month: string; today: string; people: Person[]; byUser: Map<string, Map<string, RawDay>>; loading: boolean; error: unknown; onRetry: () => void; query: string;
  canOpen: boolean; onOpen: (id: string, date: string) => void; onClearFilters: () => void; filtersActive: boolean;
}) {
  const { t } = useTranslation('mf-attendance');
  useUi((s) => s.locale);
  useUi((s) => s.bnDigits);
  const dates = useMemo(() => monthDates(month), [month]);
  const rows = useMemo(() => people.filter((p) => matchesQuery(p, query)).map((p) => ({ p, days: byUser.get(p.id), tot: monthTotals(dates.map((d) => byUser.get(p.id)?.get(d))) })), [people, query, byUser, dates]);
  const sum = useMemo(() => sumTotals(rows.map((r) => r.tot)), [rows]);

  const kpis: Kpi[] = [
    { id: 'staff', icon: Users, label: t('month.kpi.staff'), value: formatNumber(rows.length), tone: 'brand' },
    { id: 'present', icon: UserCheck, label: t('month.kpi.present'), value: formatNumber(sum.present), tone: 'success', hot: sum.present > 0 },
    { id: 'late', icon: ClockAlert, label: t('month.kpi.late'), value: formatNumber(sum.late), sub: sum.lateMin ? formatDuration(sum.lateMin) : undefined, tone: 'warning', hot: sum.late > 0 },
    { id: 'absent', icon: UserX, label: t('month.kpi.absent'), value: formatNumber(sum.absent), tone: 'danger', hot: sum.absent > 0 },
    { id: 'leave', icon: CalendarHeart, label: t('month.kpi.leave'), value: formatNumber(sum.leave), tone: 'info', hot: sum.leave > 0 },
    { id: 'hours', icon: Hourglass, label: t('month.kpi.hours'), value: formatNumber(Number(hours(sum.workedMin)), { decimals: 1 }), tone: 'neutral' },
  ];

  if (error) return <ErrorBanner error={error} onRetry={onRetry} />;
  if (loading) return <Skeleton className="h-96 w-full rounded-md" />;
  const empty = rows.length === 0;

  const label = (name: string, d: string, st: ViewStatus | null) => (st ? t('month.cell', { name, date: formatDate(d), status: t(`s.${st}`) }) : t('month.cellNone', { name, date: formatDate(d) }));

  return (
    <>
      <KpiStrip items={kpis} label={t('month.summary')} />
      {empty ? (
        <div className="rounded-md border border-line bg-surface shadow-e1">
          <EmptyState icon={Users} title={filtersActive ? t('emptyFilter') : t('emptyStaff')} action={filtersActive ? <Button size="sm" onClick={onClearFilters}>{t('clearFilters')}</Button> : undefined} />
        </div>
      ) : (
        <>
          {/* phone: one card per person with day tiles */}
          <ul className="space-y-3 md:hidden" aria-label={t('month.label')}>
            {rows.map(({ p, days, tot }) => (
              <li key={p.id} className="rounded-md border border-line bg-surface p-3 shadow-e1" data-testid="att-month-card">
                <div className="flex items-baseline justify-between gap-2">
                  <p className="min-w-0 truncate text-base font-medium text-fg">{p.name} <span className="font-mono text-xs text-fg-tertiary">{p.code}</span></p>
                </div>
                <p className="tabular mt-1 flex flex-wrap gap-x-3 text-xs text-fg-secondary">
                  <span>{t('month.present')}: <b className="text-fg">{formatNumber(tot.present)}</b></span>
                  <span>{t('month.late')}: <b className={tot.late ? 'text-warning' : 'text-fg'}>{formatNumber(tot.late)}</b></span>
                  <span>{t('month.absent')}: <b className={tot.absent ? 'text-danger' : 'text-fg'}>{formatNumber(tot.absent)}</b></span>
                  <span>{t('month.leave')}: <b className="text-fg">{formatNumber(tot.leave)}</b></span>
                  <span>{t('month.worked')}: <b className="text-fg">{formatNumber(Number(hours(tot.workedMin)), { decimals: 1 })}</b></span>
                </p>
                <div className="mt-2.5 grid grid-cols-7 gap-1">
                  {dates.map((d) => {
                    const day = days?.get(d);
                    const st = d > today ? null : day ? statusOf(day) : null;
                    return (
                      <button key={d} type="button" disabled={!canOpen || d > today} onClick={() => onOpen(p.id, d)} aria-label={label(p.name, d, st)}
                        className={cn('flex h-11 flex-col items-center justify-center rounded-xs text-[11px] leading-tight font-semibold', st ? LOOK[st].cell : 'text-fg-disabled', d === today && 'ring-2 ring-primary')}>
                        <span className="tabular text-[10px] font-normal opacity-80" aria-hidden>{formatNumber(Number(d.slice(8)))}</span>
                        <span aria-hidden>{st ? t(`short.${st}`) : '·'}</span>
                      </button>
                    );
                  })}
                </div>
              </li>
            ))}
          </ul>

          {/* desktop: the heat map */}
          <div className="hidden overflow-hidden rounded-md border border-line bg-surface shadow-e1 md:block print:block">
            <div role="region" aria-label={t('month.label')} tabIndex={0} className="scrollbar-thin overflow-x-auto focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--focus-ring)] focus-visible:outline-solid print:overflow-visible">
              <table className="w-full border-separate border-spacing-0 text-sm" data-testid="att-month-table">
                <caption className="sr-only">{t('month.caption', { month })}</caption>
                <thead>
                  <tr className="bg-surface-subtle text-xs text-fg-secondary">
                    <th scope="col" className="sticky start-0 z-10 min-w-44 border-b border-line bg-surface-subtle px-4 py-2 text-start font-medium">{t('cols.user')}</th>
                    {(['present', 'late', 'absent', 'leave'] as const).map((k) => <th key={k} scope="col" className="border-b border-line px-2 py-2 text-end font-medium whitespace-nowrap">{t(`month.${k}`)}</th>)}
                    <th scope="col" className="border-b border-line px-2 py-2 text-end font-medium whitespace-nowrap">{t('month.lateMin')}</th>
                    <th scope="col" className="border-b border-e border-line px-2 py-2 text-end font-medium whitespace-nowrap">{t('month.worked')}</th>
                    {dates.map((d) => (
                      <th key={d} scope="col" className={cn('border-b border-line px-0.5 py-1.5 text-center font-medium', d === today && 'text-primary')}>
                        <span className="mx-auto grid w-8">
                          <span className="sr-only">{formatDate(d)}</span>
                          <span className="text-[10px] leading-3 text-fg-tertiary" aria-hidden>{formatWeekday(d)}</span>
                          <span className="tabular" aria-hidden>{formatNumber(Number(d.slice(8)))}</span>
                        </span>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map(({ p, days, tot }) => (
                    <tr key={p.id} className="group" data-testid="att-month-row">
                      <th scope="row" className="sticky start-0 z-10 max-w-52 truncate border-b border-line bg-surface px-4 py-1.5 text-start font-medium text-fg group-last:border-0">
                        {p.name}<span className="ms-1.5 font-mono text-xs font-normal text-fg-tertiary">{p.code}</span>
                      </th>
                      <td className="tabular border-b border-line px-2 py-1.5 text-end group-last:border-b-0">{formatNumber(tot.present)}</td>
                      <td className={cn('tabular border-b border-line px-2 py-1.5 text-end group-last:border-0', tot.late > 0 && 'font-medium text-warning')}>{formatNumber(tot.late)}</td>
                      <td className={cn('tabular border-b border-line px-2 py-1.5 text-end group-last:border-0', tot.absent > 0 && 'font-medium text-danger')}>{formatNumber(tot.absent)}</td>
                      <td className="tabular border-b border-line px-2 py-1.5 text-end group-last:border-0">{formatNumber(tot.leave)}</td>
                      <td className="tabular border-b border-line px-2 py-1.5 text-end whitespace-nowrap group-last:border-0">{tot.lateMin > 0 ? formatDuration(tot.lateMin) : '—'}</td>
                      <td className="tabular border-b border-e border-line px-2 py-1.5 text-end whitespace-nowrap group-last:border-b-0">{tot.workedMin > 0 ? formatNumber(Number(hours(tot.workedMin)), { decimals: 1 }) : '—'}</td>
                      {dates.map((d) => {
                        const day = days?.get(d);
                        const future = d > today;
                        const st = !future && day ? statusOf(day) : null;
                        const tip = st ? `${formatDate(d, { withYear: false })} · ${t(`s.${st}`)}${(day?.lateMin ?? 0) > 0 ? ` · ${t('lateBy', { d: formatDuration(day!.lateMin!) })}` : ''}` : formatDate(d, { withYear: false });
                        return (
                          <td key={d} className="border-b border-line px-0.5 py-1 text-center group-last:border-0">
                            <Tooltip content={tip}>
                              <button type="button" disabled={!canOpen || future} onClick={() => onOpen(p.id, d)} aria-label={label(p.name, d, st)} data-testid="att-cell" data-date={d} data-status={st ?? 'none'}
                                className={cn('relative mx-auto grid size-8 place-items-center rounded-xs text-[11px] font-semibold focus-visible:outline-2 focus-visible:outline-primary', st ? LOOK[st].cell : 'text-fg-disabled', canOpen && !future && 'hover:brightness-95', d === today && 'ring-2 ring-primary')}>
                                <span aria-hidden>{st ? t(`short.${st}`) : '·'}</span>
                              </button>
                            </Tooltip>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          <ul aria-label={t('month.legend')} className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-fg-secondary" data-testid="att-legend">
            {LEGEND.map((s) => (
              <li key={s} className="inline-flex items-center gap-1.5">
                <span className={cn('grid size-6 place-items-center rounded-xs text-[10px] font-semibold', LOOK[s].cell)} aria-hidden>{t(`short.${s}`)}</span>
                {t(`s.${s}`)}
              </li>
            ))}
            <li className="inline-flex items-center gap-1.5"><span className="grid size-6 place-items-center rounded-xs text-[10px] font-semibold text-fg-disabled" aria-hidden>·</span>{t('s.not_started')}</li>
          </ul>
        </>
      )}
    </>
  );
}
