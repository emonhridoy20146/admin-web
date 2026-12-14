'use client';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { BellRing, CircleCheck, MapPinOff, SignalZero, Timer } from 'lucide-react';
import { cn } from '@/shared/lib/cn';
import { useUi } from '@/shared/lib/ui-store';
import { useGate } from '@/shared/feature/useGate';
import { isApiError } from '@/shared/api/problem';
import { formatDateTime, formatDuration, formatNumber, formatTime } from '@/shared/lib/format';
import { ErrorBanner, Skeleton } from '@/shared/ui/feedback';
import { Badge } from '@/shared/ui/badge';
import { useTrackingGaps, type TrackingIncident, type TrackingInterval } from '../api/location';
import { gapTotals, intervalReason, sortIntervals, stateEventKey, stateEventTone } from '../model/tracking';

/** Who may read GET /tracking/gaps (contract 1.58.0): location.view or attendance.view, with the location module on. */
export function useCanSeeTracking(): boolean {
  const gate = useGate();
  return gate.flag('module.location') && (gate.can('location.view') || gate.can('attendance.view'));
}

/**
 * FR-W-080 (field-api FR-LOC-016): one staff member's day of tracking gaps — when GPS was off (or permission denied)
 * and when nothing at all arrived from the phone, each with its minutes and reason, the alerts raised and the phone's
 * own reports. Used on the tracking board, the live map and the attendance day drawer. Hidden without permission or
 * with the location module off; a 403 / 404 (out of scope) is a quiet note.
 */
export function TrackingGapsPanel({ userId, date, className, compact }: { userId: string | null; date: string; className?: string; compact?: boolean }) {
  const { t } = useTranslation('location');
  useUi((s) => s.locale);
  useUi((s) => s.bnDigits);
  const allowed = useCanSeeTracking();
  const q = useTrackingGaps(userId, date, allowed);
  const headingId = useId();
  if (!allowed || !userId) return null;

  const quiet = q.error && isApiError(q.error) && (q.error.status === 403 || q.error.status === 404);
  const intervals = sortIntervals(q.data?.intervals);
  const totals = gapTotals(q.data);
  const states = (q.data?.states ?? []).filter((e) => stateEventKey(e));

  return (
    <section aria-labelledby={headingId} className={cn('rounded-md border border-line bg-surface', className)} data-testid="tracking-gaps">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-3 py-2.5">
        <h3 id={headingId} className="flex items-center gap-1.5 text-sm font-semibold text-fg">
          <Timer className="size-4 text-fg-tertiary" aria-hidden />
          {t('tracking.gaps.title')}
        </h3>
        {q.data ? (
          totals.any ? (
            <span className="flex flex-wrap gap-1.5">
              {totals.gpsOffMin > 0 && <Badge tone="danger" icon={MapPinOff} testId="gaps-gps-off">{t('tracking.gaps.gpsOffTotal', { d: formatDuration(totals.gpsOffMin) })}</Badge>}
              {totals.silentMin > 0 && <Badge tone="overdue" icon={SignalZero} testId="gaps-silent">{t('tracking.gaps.silentTotal', { d: formatDuration(totals.silentMin) })}</Badge>}
            </span>
          ) : (
            <Badge tone="success" icon={CircleCheck} testId="gaps-none">{t('tracking.gaps.noneShort')}</Badge>
          )
        ) : null}
      </div>
      <div className="px-3 py-2.5">
        {q.isLoading ? (
          <div className="space-y-2">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-10 w-full" />)}</div>
        ) : quiet ? (
          <p className="py-2 text-sm text-fg-tertiary" data-testid="tracking-gaps-none">{t('tracking.gaps.unavailable')}</p>
        ) : q.error ? (
          <ErrorBanner error={q.error} onRetry={() => q.refetch()} />
        ) : q.data ? (
          <>
            {intervals.length ? (
              <ol className="divide-y divide-line" aria-label={t('tracking.gaps.list')}>
                {intervals.map((i) => <IntervalRow key={`${i.kind}-${i.from}`} i={i} />)}
              </ol>
            ) : (
              <p className="py-2 text-sm text-fg-secondary">{t('tracking.gaps.none')}</p>
            )}
            {q.data.incidents.length > 0 && !compact ? (
              <div className="mt-3">
                <h4 className="mb-1 text-xs font-semibold text-fg-tertiary">{t('tracking.gaps.alerts')}</h4>
                <ul className="space-y-1">{q.data.incidents.map((x) => <IncidentLine key={x.id} x={x} />)}</ul>
              </div>
            ) : null}
            {states.length > 0 && !compact ? (
              <details className="mt-3 text-sm">
                <summary className="flex min-h-11 cursor-pointer items-center text-fg-secondary">{t('tracking.gaps.phoneReports', { n: formatNumber(states.length) })}</summary>
                <ul className="space-y-1 pb-1" data-testid="tracking-states">
                  {states.map((e, k) => (
                    <li key={`${e.at}-${k}`} className="flex flex-wrap items-center gap-2">
                      <span className="tabular w-20 shrink-0 text-xs text-fg-tertiary">{formatTime(e.at)}</span>
                      <Badge tone={stateEventTone(e)} icon={false}>{t(`tracking.event.${stateEventKey(e)}`, { p: e.permission ? t(`tracking.device.permission.${e.permission}`, { defaultValue: e.permission }) : '' })}</Badge>
                      {e.precise === false ? <Badge tone="warning" icon={false}>{t('tracking.device.precise.approximate')}</Badge> : null}
                      {e.reason ? <span className="text-xs text-fg-secondary">{e.reason}</span> : null}
                    </li>
                  ))}
                </ul>
              </details>
            ) : null}
          </>
        ) : null}
      </div>
    </section>
  );
}

function IntervalRow({ i }: { i: TrackingInterval }) {
  const { t } = useTranslation('location');
  const reason = intervalReason(i);
  const gps = i.kind === 'gps_off';
  return (
    <li className="flex items-start gap-2.5 py-2" data-testid="tracking-interval" data-kind={i.kind} data-open={i.open ? 'true' : 'false'}>
      {gps ? <MapPinOff className="mt-0.5 size-4 shrink-0 text-danger" aria-hidden /> : <SignalZero className="mt-0.5 size-4 shrink-0 text-st-overdue" aria-hidden />}
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3">
          <span className={cn('text-sm font-medium', gps ? 'text-danger' : 'text-st-overdue')}>{t(`tracking.gaps.kind.${i.kind}`)}</span>
          <span className="tabular text-sm font-medium text-fg">{formatDuration(i.minutes)}</span>
        </div>
        <p className="tabular text-xs text-fg-secondary">
          {i.open ? t('tracking.gaps.since', { from: formatTime(i.from) }) : t('tracking.gaps.range', { from: formatTime(i.from), to: formatTime(i.to) })}
          {i.open ? <> · <span className="font-medium text-danger">{t('tracking.gaps.open')}</span></> : null}
        </p>
        <p className="text-xs text-fg-tertiary">{reason ? t(`tracking.reason.${reason}`) : t('tracking.reason.silent')}</p>
      </div>
    </li>
  );
}

function IncidentLine({ x }: { x: TrackingIncident }) {
  const { t } = useTranslation('location');
  return (
    <li className="flex flex-wrap items-center gap-1.5 text-xs text-fg-secondary" data-testid="tracking-incident">
      <BellRing className="size-3.5 shrink-0 text-fg-tertiary" aria-hidden />
      <span className="font-medium text-fg">{t(`tracking.incident.${x.kind === 'gps_off' && x.reason === 'permission_denied' ? 'permission_denied' : x.kind}`)}</span>
      <span className="tabular">{t('tracking.incident.opened', { time: formatDateTime(x.openedAt) })}</span>
      <span>·</span>
      {x.resolvedAt ? (
        <span className="tabular">{t('tracking.incident.resolved', { time: formatTime(x.resolvedAt), by: t(`tracking.incident.by.${x.resolvedBy ?? 'point'}`) })}</span>
      ) : (
        <span className="font-medium text-danger">{t('tracking.incident.stillOpen')}</span>
      )}
    </li>
  );
}
