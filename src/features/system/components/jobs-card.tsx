'use client';
import { useTranslation } from 'react-i18next';
import type { UseQueryResult } from '@tanstack/react-query';
import { CircleAlert, CircleCheck, Clock, TriangleAlert, type LucideIcon } from 'lucide-react';
import { cn } from '@/shared/lib/cn';
import { formatDateTime, formatNumber, formatRelative } from '@/shared/lib/format';
import { Card, CardHeader } from '@/shared/ui/card';
import { ErrorBanner, Skeleton } from '@/shared/ui/feedback';
import { Badge } from '@/shared/ui/badge';
import type { SystemJobs } from '../api/system';
import { jobLabel, jobLevel, jobsLevel, plainErrorKey, sortJobs, type Level } from '../model/system';
import { TechDetails } from './tech-details';

const TONE: Record<Level, 'success' | 'warning' | 'danger'> = { ok: 'success', warn: 'warning', bad: 'danger' };
const ICON: Record<Level, LucideIcon> = { ok: CircleCheck, warn: TriangleAlert, bad: CircleAlert };

/**
 * FR-SYS-001 (contracts 1.88.0 / 1.89.0): for the owner, in plain words — is the scheduler running, which jobs ran
 * last and when, what failed and why, and what waits to be sent to the ERP. Read-only. The inbox alert
 * `system.scheduler_stale` opens this card (`#jobs`).
 */
export function JobsCard({ q }: { q: UseQueryResult<SystemJobs> }) {
  const { t } = useTranslation('system');
  // a job the panel knows has a name in words; any other is made readable from its code
  const name = (code: string) => t(`jobs.names.${code}`, { defaultValue: jobLabel(code) });
  const j = q.data;
  const level = jobsLevel(j);
  const Icon = ICON[level];
  const headline = !j ? '' : j.scheduler.stale ? t('jobs.stale', { min: formatNumber(j.scheduler.staleAfterMin), at: j.scheduler.lastTickAt ? formatRelative(j.scheduler.lastTickAt) : t('jobs.never') }) : level === 'ok' ? t('jobs.allOk') : t('jobs.someProblem');
  return (
    <section id="jobs" aria-labelledby="jobs-title" className="mb-6 scroll-mt-20" data-testid="jobs-card">
      <Card>
        <CardHeader title={<span id="jobs-title">{t('jobs.title')}</span>} actions={j ? <Badge tone={TONE[level]} icon={Icon}>{t(`level.${level}`)}</Badge> : undefined} />
        <div className="px-4 pb-4">
          {q.error ? (
            <ErrorBanner error={q.error} onRetry={() => q.refetch()} />
          ) : !j ? (
            <Skeleton className="h-32 w-full" />
          ) : (
            <>
              <p className={cn('mb-3 text-base', level === 'bad' ? 'font-medium text-danger' : level === 'warn' ? 'text-warning' : 'text-fg')} data-testid="jobs-headline">{headline}</p>
              {j.scheduler.lastTickAt && <p className="mb-3 text-sm text-fg-tertiary">{t('jobs.lastTick', { at: formatDateTime(j.scheduler.lastTickAt) })}</p>}
              <ul className="divide-y divide-line rounded-md border border-line" aria-label={t('jobs.list')}>
                {sortJobs(j.jobs).map((x) => {
                  const l = jobLevel(x.state);
                  return (
                    <li key={x.name} className="flex flex-wrap items-start gap-x-3 gap-y-1 px-3 py-2.5" data-testid="job-row" data-state={x.state}>
                      <span className="min-w-0 flex-1">
                        <span className="block font-medium text-fg">{name(x.name)}</span>
                        <span className="block text-xs text-fg-tertiary">
                          {x.lastFinishedAt ? t('jobs.lastRun', { at: formatRelative(x.lastFinishedAt) }) : x.lastStartedAt ? t('jobs.startedAt', { at: formatRelative(x.lastStartedAt) }) : t('jobs.neverRan')}
                          {' · '}{t('jobs.runs', { n: formatNumber(x.runs) })}
                        </span>
                        {x.state === 'failed' && x.lastError && (
                          <span className="mt-1 block text-sm text-danger" data-testid="job-error">
                            {t(plainErrorKey(x.lastError, 'job'))}
                            <TechDetails text={x.lastError} />
                          </span>
                        )}
                      </span>
                      <Badge tone={x.state === 'running' ? 'info' : TONE[l]} icon={x.state === 'running' ? Clock : ICON[l]}>{t(`jobs.state.${x.state}`)}</Badge>
                    </li>
                  );
                })}
              </ul>
              {j.outbox.length > 0 && (
                <>
                  <h3 className="mb-2 mt-4 text-sm font-semibold text-fg-secondary">{t('jobs.outboxTitle')}</h3>
                  <ul className="divide-y divide-line rounded-md border border-line" aria-label={t('jobs.outboxTitle')}>
                    {j.outbox.map((o) => (
                      <li key={o.type} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2.5 text-sm" data-testid="outbox-row">
                        <span className="min-w-0 flex-1 font-medium text-fg">{name(o.type)}</span>
                        <span className="tabular text-fg-secondary">{t('jobs.waiting', { n: formatNumber(o.pending) })}</span>
                        {o.failed > 0 && <span className="tabular font-medium text-danger">{t('jobs.failed', { n: formatNumber(o.failed) })}</span>}
                        {o.paused && <Badge tone="warning">{t('jobs.paused')}</Badge>}
                        {o.oldestDueAt && <span className="w-full text-xs text-fg-tertiary">{t('jobs.nextTry', { at: formatDateTime(o.oldestDueAt) })}</span>}
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </>
          )}
        </div>
      </Card>
    </section>
  );
}
