'use client';
import { useTranslation } from 'react-i18next';
import { Activity, CheckCircle2, Database, OctagonX, RefreshCw, TriangleAlert } from 'lucide-react';
import { MfPage } from '@/features/mf-session';
import { PageHeader, Section } from '@/shared/ui/page';
import { Badge } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';
import { EmptyState, ErrorBanner, Skeleton } from '@/shared/ui/feedback';
import { StatStrip } from '@/shared/ui/stat-strip';
import { formatDateTime, formatNumber, formatRelative } from '@/shared/lib/format';
import { useSystemHealth } from '../api/hooks';
import { Table, Td } from '../components/ui';

export function SystemPage() {
  return <MfPage permission="mf.settings.manage"><Inner /></MfPage>;
}

function Inner() {
  const { t } = useTranslation('mf-admin');
  const q = useSystemHealth();
  const h = q.data;
  const jobs = h?.jobs ?? [];
  const failed = jobs.filter((j) => !j.ok).length;
  const dbOk = h?.db === 'ok';
  const good = dbOk && failed === 0;
  const counts = Object.entries((h?.counts ?? {}) as Record<string, number>).filter(([k]) => ['users', 'branches', 'customers', 'loans', 'collections', 'devices'].includes(k));
  const countLabel = (k: string) => t(`system.counts.${k}`);
  const jobName = (n: string) => t(`system.jobNames.${n}`, { defaultValue: t('system.jobsLabel') });
  const jobBadge = (ok: boolean) => ok ? <Badge tone="success" icon={CheckCircle2}>{t('system.ok')}</Badge> : <Badge tone="danger" icon={OctagonX}>{t('system.failed')}</Badge>;
  const when = (iso?: string | null) => (iso ? <span title={formatDateTime(iso)}>{formatRelative(iso)}</span> : <span className="text-fg-tertiary">{t('system.never')}</span>);
  return (
    <>
      <PageHeader
        title={t('system.title')}
        asOf={q.dataUpdatedAt ? new Date(q.dataUpdatedAt).toISOString() : undefined}
        actions={<Button variant="secondary" loading={q.isFetching && !q.isLoading} onClick={() => q.refetch()}><RefreshCw className="size-4" />{t('system.refresh')}</Button>}
      >
        <span>{t('system.subtitle')} {t('system.autoRefresh')}</span>
      </PageHeader>
      {q.error ? <ErrorBanner error={q.error} onRetry={() => q.refetch()} /> : null}
      {q.isLoading ? <Skeleton className="h-40 w-full" /> : !h ? null : (
        <>
          <div role="status" className={`mb-4 flex items-center gap-2 rounded-md border px-4 py-3 text-sm font-medium ${good ? 'border-success/40 bg-success-bg text-success' : 'border-danger/40 bg-danger-bg text-danger'}`}>
            {good ? <CheckCircle2 className="size-4 shrink-0" aria-hidden /> : <TriangleAlert className="size-4 shrink-0" aria-hidden />}
            {good ? t('system.allGood') : t('system.needsLook')}
            <span className="font-normal">· {dbOk ? t('system.dbOk') : t('system.dbBad')}{failed ? ` · ${t('system.jobsFailed', { n: formatNumber(failed) })}` : ` · ${t('system.jobsOk', { n: formatNumber(jobs.length) })}`}</span>
          </div>
          <StatStrip
            label={t('system.kpi')}
            stats={[
              { key: 'db', label: t('system.dbLabel'), icon: <Database className={`size-3.5 ${dbOk ? 'text-success' : 'text-danger'}`} aria-hidden />, value: <span className="text-base sm:text-lg">{dbOk ? t('system.ok') : t('system.dbBad')}</span>, tone: dbOk ? 'default' : 'danger' },
              { key: 'jobs', label: t('system.jobsLabel'), icon: <Activity className="size-3.5" aria-hidden />, value: formatNumber(jobs.length), hint: failed ? t('system.jobsFailed', { n: formatNumber(failed) }) : t('system.jobsOk', { n: formatNumber(jobs.length) }) },
              ...counts.slice(0, 3).map(([k, v]) => ({ key: `c-${k}`, label: countLabel(k), value: formatNumber(Number(v)) })),
            ]}
          />
          <Section title={t('system.jobs')}>
            {jobs.length === 0 ? (
              <div className="rounded-md border border-line bg-surface shadow-e1"><EmptyState icon={Activity} title={t('system.noJobs')} /></div>
            ) : (
              <>
                <div className="hidden md:block">
                  <Table head={[t('system.job'), t('system.lastRun'), t('system.status')]}>
                    {jobs.map((j) => (
                      <tr key={j.name} className={j.ok ? undefined : 'bg-danger-bg/40'}>
                        <Td className="font-medium">{jobName(j.name)}{j.ok ? null : <div className="text-xs font-normal text-danger">{t('system.failedHint')}</div>}</Td>
                        <Td>{when(j.lastRunAt)}</Td>
                        <Td>{jobBadge(j.ok)}</Td>
                      </tr>
                    ))}
                  </Table>
                </div>
                <ul className="space-y-3 md:hidden" data-testid="job-cards">
                  {jobs.map((j) => (
                    <li key={j.name} className={`rounded-md border bg-surface p-4 shadow-e1 ${j.ok ? 'border-line' : 'border-danger/50'}`}>
                      <div className="flex items-start justify-between gap-2"><div className="font-medium">{jobName(j.name)}</div>{jobBadge(j.ok)}</div>
                      <div className="mt-1 text-sm text-fg-tertiary">{t('system.lastRun')}: {when(j.lastRunAt)}</div>
                      {j.ok ? null : <div className="mt-1 text-sm text-danger">{t('system.failedHint')}</div>}
                    </li>
                  ))}
                </ul>
              </>
            )}
          </Section>
          <details className="mt-6 rounded-md border border-line bg-surface px-4 py-3 text-sm shadow-e1">
            <summary className="cursor-pointer font-medium [@media(pointer:coarse)]:min-h-11">{t('system.technical')}</summary>
            <p className="mt-2 text-fg-secondary">{t('system.seq')}: <span className="tabular font-medium text-fg">{formatNumber(h.changefeedSeq)}</span></p>
          </details>
        </>
      )}
    </>
  );
}
