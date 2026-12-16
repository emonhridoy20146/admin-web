'use client';
import { DateInput } from '@/shared/ui/date-input';
import { useState } from 'react';
import Link from 'next/link';
import { useTranslation } from 'react-i18next';
import { ChevronLeft, ChevronRight, CircleOff, Clock, Coffee, Footprints, LogIn, LogOut, MapPinned, Route, SatelliteDish, Wallet, WifiOff, type LucideIcon } from 'lucide-react';
import { cn } from '@/shared/lib/cn';
import type { StaffTabProps } from '@/shared/feature/types';
import { formatDate, formatNumber, formatTime, pickText } from '@/shared/lib/format';
import { addDays, todayDhaka } from '@/shared/lib/time';
import { useUi } from '@/shared/lib/ui-store';
import { useGate } from '@/shared/feature/useGate';
import { Button } from '@/shared/ui/button';
import { EmptyState, ErrorBanner, Skeleton } from '@/shared/ui/feedback';
import { MoneyText } from '@/shared/ui/money';
import { useStaffDay, type StaffDayItem } from '../api/location';
import { dayCounts, isKnownKind, itemHref, type DayKind } from '../model/staff-day';

const ICON: Record<DayKind, LucideIcon> = { attendance: LogIn, visit: Footprints, collection: Wallet, stop: MapPinned, gps_off: SatelliteDish, silent: WifiOff };
const ATT_ICON: Record<string, LucideIcon> = { work_in: LogIn, work_out: LogOut, break_start: Coffee, break_end: Coffee };
const TONE: Record<DayKind, string> = {
  attendance: 'bg-primary-subtle text-primary-subtle-fg',
  visit: 'bg-success-bg text-success',
  collection: 'bg-success-bg text-success',
  stop: 'bg-surface-hover text-fg-secondary',
  gps_off: 'bg-danger-bg text-danger',
  silent: 'bg-warning-bg text-warning',
};

/**
 * FR-LOC-020 (contract 1.101.0, coordinator C4): the person's day in the staff drawer, as one ordered list — when they
 * started and stopped work, visits, collections, where they stopped, and when the phone sent no location. Only on-duty
 * data (the server keeps nothing off duty); each part only with its own view permission (the server leaves the rest out).
 */
export function StaffDayTab({ userId }: StaffTabProps) {
  const { t } = useTranslation('location');
  const locale = useUi((s) => s.locale);
  useUi((s) => s.bnDigits);
  const gate = useGate();
  const today = todayDhaka();
  const [date, setDate] = useState(today);
  const q = useStaffDay(userId, date, date === today);
  const d = q.data;
  const items = (d?.items ?? []).filter((i) => isKnownKind(i.kind));
  const counts = dayCounts(items);
  const sum = (d?.summary ?? null) as { distanceKm?: number; stopsCount?: number; customerStops?: number } | null;
  const routes = gate.can('location.history.view');

  return (
    <div className="space-y-4" data-testid="staff-day">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <Button size="icon" variant="ghost" aria-label={t('routes.prevDay')} onClick={() => setDate(addDays(date, -1))} className="max-sm:size-11">
            <ChevronLeft className="size-4 rtl:rotate-180" aria-hidden />
          </Button>
          <DateInput max={today} value={date} aria-label={t('routes.date')} onChange={(e) => e.target.value && setDate(e.target.value > today ? today : e.target.value)} className="w-40" data-testid="staff-day-date" />
          <Button size="icon" variant="ghost" aria-label={t('routes.nextDay')} disabled={date >= today} onClick={() => setDate(addDays(date, 1))} className="max-sm:size-11">
            <ChevronRight className="size-4 rtl:rotate-180" aria-hidden />
          </Button>
        </div>
        {routes && (
          <Link href={`/routes/?user=${encodeURIComponent(userId)}&date=${date}`} className="inline-flex min-h-11 items-center gap-1.5 rounded-md px-2 text-sm font-medium text-primary hover:bg-surface-hover sm:min-h-9" data-testid="staff-day-route">
            <Route className="size-4" aria-hidden />
            {t('day.openRoute')}
          </Link>
        )}
      </div>

      {q.error ? <ErrorBanner error={q.error} onRetry={() => q.refetch()} /> : null}

      {q.isLoading ? (
        <div className="space-y-2">{Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-12 w-full" />)}</div>
      ) : d ? (
        <>
          <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-md border border-line bg-line [&>*]:bg-surface" data-testid="staff-day-summary">
            <Fact label={t('day.distance')} value={sum?.distanceKm != null ? t('day.km', { n: formatNumber(sum.distanceKm, { decimals: 1 }) }) : '—'} />
            <Fact label={t('day.visits')} value={formatNumber(counts.visit)} />
            <Fact label={t('day.stops')} value={sum?.stopsCount != null ? t('day.stopsAt', { n: formatNumber(sum.stopsCount), c: formatNumber(sum.customerStops ?? 0) }) : formatNumber(counts.stop)} />
            <Fact label={t('day.noLocation')} value={t('day.minutes', { n: formatNumber(d.gpsOffMin + d.silentMin) })} warn={d.gpsOffMin + d.silentMin > 0} testId="staff-day-gaps" />
          </dl>
          {items.length ? (
            <ol className="relative space-y-0 before:absolute before:inset-y-3 before:start-[17px] before:w-px before:bg-line" data-testid="staff-day-list">
              {items.map((it, i) => <DayRow key={`${it.kind}:${it.at}:${i}`} it={it} locale={locale} />)}
            </ol>
          ) : (
            <EmptyState icon={CircleOff} title={t('day.empty')} body={t('day.emptyBody', { date: formatDate(date) })} />
          )}
          <p className="text-xs text-fg-tertiary">{t('day.onDutyOnly')}</p>
        </>
      ) : null}
    </div>
  );
}

function Fact({ label, value, warn, testId }: { label: string; value: string; warn?: boolean; testId?: string }) {
  return (
    <div className="px-3 py-2.5" data-testid={testId}>
      <dt className="text-xs text-fg-tertiary">{label}</dt>
      <dd className={cn('tabular mt-0.5 text-md font-semibold', warn ? 'text-warning' : 'text-fg')}>{value}</dd>
    </div>
  );
}

function DayRow({ it, locale }: { it: StaffDayItem; locale: 'bn' | 'en' }) {
  const { t } = useTranslation('location');
  const kind = it.kind as DayKind;
  const data = (it.data ?? {}) as { amountPoisha?: number; dwellMin?: number; minutes?: number; open?: boolean; hasLocation?: boolean; type?: string };
  // a work-out or a break reads differently from a work-in
  const Icon = kind === 'attendance' ? (ATT_ICON[data.type ?? ''] ?? LogIn) : ICON[kind];
  const href = itemHref(it);
  const body = (
    <>
      <span className={cn('relative z-[1] grid size-9 shrink-0 place-items-center rounded-full ring-4 ring-surface', TONE[kind])}>
        <Icon className="size-4" aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-medium text-fg" lang={locale}>{pickText(it.summary, locale)}</span>
        <span className="flex flex-wrap items-center gap-x-2 text-xs text-fg-tertiary">
          <span className="tabular inline-flex items-center gap-1">
            <Clock className="size-3" aria-hidden />
            {formatTime(it.at)}
            {it.end ? `–${formatTime(it.end)}` : ''}
          </span>
          {kind === 'stop' && data.dwellMin != null && <span>{t('day.minutes', { n: formatNumber(data.dwellMin) })}</span>}
          {(kind === 'gps_off' || kind === 'silent') && data.minutes != null && <span className="text-warning">{data.open ? t('day.stillOpen') : t('day.minutes', { n: formatNumber(data.minutes) })}</span>}
          {kind === 'attendance' && data.hasLocation === false && <span>{t('day.noPoint')}</span>}
        </span>
      </span>
      {kind === 'collection' && data.amountPoisha != null && (
        <span className="shrink-0 text-end">
          <MoneyText poisha={data.amountPoisha} className="font-medium" />
          <span className="block text-xs text-fg-tertiary">{t('day.fieldMoney')}</span>
        </span>
      )}
    </>
  );
  return (
    <li data-kind={kind}>
      {href ? (
        <Link href={href} className="flex min-h-12 items-center gap-3 rounded-md px-0.5 py-2 hover:bg-surface-hover">{body}</Link>
      ) : (
        <div className="flex min-h-12 items-center gap-3 px-0.5 py-2">{body}</div>
      )}
    </li>
  );
}
