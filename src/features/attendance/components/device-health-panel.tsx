'use client';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { Smartphone } from 'lucide-react';
import { cn } from '@/shared/lib/cn';
import { useUi } from '@/shared/lib/ui-store';
import { useCan } from '@/shared/auth/session';
import { useGate } from '@/shared/feature/useGate';
import { isApiError } from '@/shared/api/problem';
import { formatDateTime, formatNumber, formatRelative } from '@/shared/lib/format';
import { ErrorBanner, Skeleton } from '@/shared/ui/feedback';
import { Badge } from '@/shared/ui/badge';
import { toneFg, toneIcon, type Tone } from '@/shared/ui/status';
import { useDeviceHealth, useMinAppVersion } from '../api/attendance';
import { healthChecks, worstTone, type HealthCheck, type HealthTone } from '../model/diagnostics';

export const HEALTH_TONE: Record<HealthTone, Tone> = { ok: 'success', warn: 'warning', danger: 'danger', unknown: 'neutral' };

/**
 * FR-W-079 (master FR-ATT-016): the staff member's phone as it last reported — app version, last sync / seen, what is
 * still queued, location permission, GPS and battery optimisation, each with an ok / warn / danger tone and a one-line
 * hint. Shown on the attendance day drawer, the staff drawer and the user drawer. Needs attendance.view or user.manage;
 * a 403 (module.sync off, no permission) or 404 (out of scope, no phone) is a quiet note, not an error.
 */
export function DeviceHealthPanel({ userId, className }: { userId: string | null; className?: string }) {
  const { t } = useTranslation('attendance');
  useUi((s) => s.locale);
  useUi((s) => s.bnDigits);
  const canAttendance = useCan('attendance.view');
  const canUsers = useCan('user.manage');
  const gate = useGate();
  // the endpoint lives in field-api's sync module: hidden when phone sync or attendance is off
  const allowed = (canAttendance || canUsers) && gate.flag('module.sync') && gate.flag('module.attendance');
  const q = useDeviceHealth(userId, allowed);
  const min = useMinAppVersion();
  const headingId = useId();
  if (!allowed || !userId) return null;

  const quiet = q.error && isApiError(q.error) && (q.error.status === 403 || q.error.status === 404) ? (q.error.status === 404 ? 'notFound' : 'unavailable') : null;
  const checks = q.data ? healthChecks(q.data, min) : [];
  const overall = worstTone(checks);

  return (
    <section aria-labelledby={headingId} className={cn('rounded-md border border-line bg-surface', className)} data-testid="device-health">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-3 py-2.5">
        <h3 id={headingId} className="flex items-center gap-1.5 text-sm font-semibold text-fg">
          <Smartphone className="size-4 text-fg-tertiary" aria-hidden />
          {t('health.title')}
        </h3>
        {q.data ? <Badge tone={HEALTH_TONE[overall]} testId="device-health-overall">{t(`health.overall.${overall}`)}</Badge> : null}
      </div>
      <div className="px-3 py-2.5">
        {q.isLoading ? (
          <div className="space-y-2">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-9 w-full" />)}</div>
        ) : quiet ? (
          <p className="py-2 text-sm text-fg-tertiary" data-testid="device-health-none">{t(`health.${quiet}`)}</p>
        ) : q.error ? (
          <ErrorBanner error={q.error} onRetry={() => q.refetch()} />
        ) : q.data ? (
          <>
            <ul className="divide-y divide-line">
              {checks.map((c) => <HealthRow key={c.key} c={c} min={min} />)}
            </ul>
            {q.data.lastError ? (
              <p className="mt-2 rounded-sm bg-danger-bg px-2.5 py-1.5 text-xs text-danger">
                {t('health.lastError')}: <span className="font-mono break-all">{q.data.lastError}</span>
              </p>
            ) : null}
            <p className="mt-2 text-xs text-fg-tertiary">
              {q.data.reportedAt ? t('health.reportedAt', { time: formatDateTime(q.data.reportedAt) }) : t('health.neverReported')}
              {q.data.source === 'heartbeat' ? ` · ${t('health.fromHeartbeat')}` : ''}
              {(q.data.devices?.length ?? 0) > 1 ? ` · ${t('health.devices', { n: formatNumber(q.data.devices.length) })}` : ''}
            </p>
          </>
        ) : null}
      </div>
    </section>
  );
}

function HealthRow({ c, min }: { c: HealthCheck; min: string | null }) {
  const { t } = useTranslation('attendance');
  const tone = HEALTH_TONE[c.tone];
  const Icon = toneIcon[tone];
  const value =
    c.state === 'unknown'
      ? t('health.value.unknown')
      : c.key === 'appVersion'
        ? c.version!
        : c.key === 'lastSync' || c.key === 'lastSeen'
          ? c.at
            ? formatRelative(c.at)
            : t('health.value.never')
          : c.key === 'outbox' || c.key === 'mediaPending' || c.key === 'mediaFailed'
            ? c.state === 'none'
              ? t('health.value.none')
              : t(`health.value.${c.key}`, { n: formatNumber(c.n ?? 0) })
            : t(`health.value.${c.key}.${c.state}`);
  const hintKey = c.state === 'unknown' ? (c.key === 'appVersion' ? 'health.hint.appVersion.unknown' : 'health.hint.unknown') : `health.hint.${c.key}.${c.state}`;
  return (
    <li className="flex items-start gap-2.5 py-2" data-testid={`health-${c.key}`} data-tone={c.tone}>
      <Icon className={cn('mt-0.5 size-4 shrink-0', toneFg[tone])} aria-hidden />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3">
          <span className="text-sm text-fg-secondary">{t(`health.label.${c.key}`)}</span>
          <span className={cn('tabular text-sm font-medium', c.tone === 'unknown' ? 'text-fg-tertiary' : c.tone === 'ok' ? 'text-fg' : toneFg[tone])} title={c.at ? formatDateTime(c.at) : undefined}>
            {value}
            {c.state === 'old' ? ` · ${t('health.value.appVersion.old')}` : ''}
          </span>
        </div>
        <p className="text-xs text-fg-tertiary">{t(hintKey, { min: min ?? '—' })}</p>
      </div>
    </li>
  );
}
