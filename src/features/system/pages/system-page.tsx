'use client';
import { useMemo } from 'react';
import Link from 'next/link';
import { useTranslation } from 'react-i18next';
import { CircleAlert, CircleCheck, RefreshCw, Smartphone, TriangleAlert, type LucideIcon } from 'lucide-react';
import { cn } from '@/shared/lib/cn';
import { useUi } from '@/shared/lib/ui-store';
import { useGate } from '@/shared/feature/useGate';
import { formatDateTime, formatDuration, formatNumber, formatRelative } from '@/shared/lib/format';
import { PageHeader } from '@/shared/ui/page';
import { Card, CardHeader } from '@/shared/ui/card';
import { DataTable, type Column } from '@/shared/ui/data-table';
import { EmptyState, ErrorBanner, Skeleton } from '@/shared/ui/feedback';
import { Badge } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';
import { useErp, useHealth, useJobs, useSyncHealth, type SyncState } from '../api/system';
import { JobsCard } from '../components/jobs-card';
import { erpLevel, plainErrorKey, sortSync, syncCounts, syncLevel, type Level } from '../model/system';
import { TechDetails } from '../components/tech-details';
import { useUrlState } from '@/shared/lib/url-state';

const TONE: Record<Level, 'success' | 'warning' | 'danger'> = { ok: 'success', warn: 'warning', bad: 'danger' };
const ICON: Record<Level, LucideIcon> = { ok: CircleCheck, warn: TriangleAlert, bad: CircleAlert };

function LevelBadge({ level }: { level: Level }) {
  const { t } = useTranslation('system');
  return <Badge tone={TONE[level]} icon={ICON[level]}>{t(`level.${level}`)}</Badge>;
}

function Row({ label, children, tone }: { label: string; children: React.ReactNode; tone?: Level }) {
  return (
    <div className="flex items-baseline justify-between gap-4 px-4 py-2.5">
      <dt className="text-sm text-fg-secondary">{label}</dt>
      <dd className={cn('tabular text-end text-sm font-medium', tone === 'bad' ? 'text-danger' : tone === 'warn' ? 'text-warning' : 'text-fg')}>{children}</dd>
    </div>
  );
}

export function SystemPage() {
  const { t } = useTranslation('system');
  const { t: tc } = useTranslation();
  useUi((s) => s.locale);
  useUi((s) => s.bnDigits);
  const gate = useGate();
  const canCollections = gate.can('collection.view') && gate.flag('module.collections');
  const health = useHealth();
  const erp = useErp();
  const sync = useSyncHealth();
  const jobs = useJobs();
  const busy = health.isFetching || erp.isFetching || sync.isFetching || jobs.isFetching;

  // phones: problems only unless asked for all (most phones are fine; the list is about the ones that are not)
  const url = useUrlState();
  const showAll = url.get('phones') === 'all';
  const allRows = useMemo(() => sortSync(sync.data ?? []), [sync.data]);
  const problems = useMemo(() => allRows.filter((r) => syncLevel(r) !== 'ok'), [allRows]);
  const rows = showAll ? allRows : problems;
  const n = useMemo(() => syncCounts(sync.data), [sync.data]);
  const e = erp.data;
  const eLevel = erpLevel(e);
  const apiLevel: Level = health.error ? 'bad' : health.data?.status === 'ok' ? 'ok' : 'warn';
  const part = (v: string | undefined) => (v === 'ok' ? t('api.ok') : (v ?? '—'));

  const columns: Column<SyncState>[] = [
    { id: 'staff', header: t('sync.staff'), priority: 1, mobile: 'title', cell: (r) => <span className="font-medium text-fg">{r.userName || t('sync.unknown')}</span> },
    { id: 'state', header: t('sync.state'), priority: 1, mobile: 'badges', cell: (r) => <LevelBadge level={syncLevel(r)} /> },
    { id: 'pending', header: t('sync.pending'), priority: 1, align: 'end', mobile: 'amount', cell: (r) => <span className={cn('tabular font-medium', (r.pendingReported ?? 0) > 0 ? 'text-warning' : 'text-fg-secondary')}>{formatNumber(r.pendingReported ?? 0)}</span> },
    { id: 'push', header: t('sync.push'), priority: 2, mobile: 'meta', cell: (r) => <span className="tabular text-fg-secondary">{r.lastPushAt ? formatRelative(r.lastPushAt) : t('sync.never')}</span> },
    { id: 'pull', header: t('sync.pull'), priority: 3, cell: (r) => <span className="tabular text-fg-secondary">{r.lastPullAt ? formatRelative(r.lastPullAt) : t('sync.never')}</span> },
    { id: 'app', header: t('sync.app'), priority: 4, cell: (r) => <span className="font-mono text-sm text-fg-secondary">{r.appVersion ?? '—'}</span> },
    { id: 'error', header: t('sync.error'), priority: 3, mobile: 'subtitle', cell: (r) => (r.lastError ? <span className="block text-sm text-danger" data-testid="sync-error">{t(plainErrorKey(r.lastError, 'sync'))}<TechDetails text={r.lastError} /></span> : <span className="text-fg-tertiary">{t('sync.noError')}</span>) },
  ];

  return (
    <>
      <PageHeader
        title={t('title')}
        actions={
          <Button onClick={() => (void health.refetch(), void erp.refetch(), void sync.refetch(), void jobs.refetch())} aria-busy={busy}>
            <RefreshCw className={cn('size-4', busy && 'animate-spin')} aria-hidden />
            {tc('actions.refresh')}
          </Button>
        }
      >
        <span>{t('subtitle')}</span>
      </PageHeader>

      {(e?.outboxFailed ?? 0) > 0 ? (
        <div role="alert" data-testid="post-failed-alert" className="mb-4 flex flex-wrap items-start gap-3 rounded-md border border-danger/40 bg-danger-bg px-4 py-3 text-danger">
          <CircleAlert className="mt-0.5 size-5 shrink-0" aria-hidden />
          <span className="min-w-0 flex-1">
            <span className="block font-semibold">{t('postFailed.title', { n: formatNumber(e!.outboxFailed!) })}</span>
            <span className="block text-sm">{t('postFailed.body')}</span>
          </span>
          {canCollections ? <Link href="/collections/?status=posting_failed" className="inline-flex min-h-11 items-center rounded-sm px-3 font-medium underline sm:min-h-9">{t('postFailed.open')}</Link> : null}
        </div>
      ) : null}

      <div className="mb-6 grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title={t('api.title')} actions={health.isLoading ? undefined : <LevelBadge level={apiLevel} />} />
          {health.isLoading ? (
            <div className="space-y-2 p-4"><Skeleton className="h-5" /><Skeleton className="h-5" /><Skeleton className="h-5" /></div>
          ) : (
            <dl className="divide-y divide-line">
              <Row label={t('api.status')} tone={apiLevel === 'ok' ? undefined : apiLevel}>{health.error ? t('api.down') : health.data?.status === 'ok' ? t('api.ok') : t('api.degraded')}</Row>
              <Row label={t('api.version')}><span className="font-mono">{health.data?.version ?? '—'}</span></Row>
              <Row label={t('api.database')} tone={health.data && health.data.mongo !== 'ok' ? 'bad' : undefined}>{part(health.data?.mongo)}</Row>
              {/* one ERP status on the page: the ERP card's reading, not the server's separate "connection up" */}
              <Row label={t('api.erp')} tone={erp.data && eLevel !== 'ok' ? eLevel : undefined}><span data-testid="health-erp">{erp.data ? <>{t(`level.${eLevel}`)} · <a href="#erp-card" className="text-primary hover:underline">{t('erpOne')}</a></> : part(health.data?.erp)}</span></Row>
              {/* FR-W-077 (1.56.0): does the ERP push changes (webhook), and when did the last one arrive */}
              <Row label={t('api.webhook')} tone={health.data && !health.data.erpWebhook?.enabled ? 'warn' : undefined}>
                <span data-testid="health-webhook">
                  {!health.data?.erpWebhook
                    ? '—'
                    : health.data.erpWebhook.enabled
                      ? health.data.erpWebhook.lastReceivedAt
                        ? t('api.webhookOnLast', { time: formatRelative(health.data.erpWebhook.lastReceivedAt) })
                        : t('api.webhookOnNone')
                      : t('api.webhookOff')}
                </span>
              </Row>
              <Row label={t('api.photos')} tone={health.data && health.data.cloudStorage !== 'cloudinary' ? 'warn' : undefined}>
                {health.data?.cloudStorage === 'cloudinary' ? t('photos.store.cloudinary') : t('photos.store.fallback')}
              </Row>
            </dl>
          )}
        </Card>

        <Card id="erp-card">
          <CardHeader title={t('erp.title')} actions={erp.isLoading ? undefined : <LevelBadge level={eLevel} />} />
          {erp.error ? <div className="p-4"><ErrorBanner error={erp.error} onRetry={() => erp.refetch()} /></div> : null}
          {erp.isLoading ? (
            <div className="space-y-2 p-4"><Skeleton className="h-5" /><Skeleton className="h-5" /><Skeleton className="h-5" /></div>
          ) : e ? (
            <dl className="divide-y divide-line">
              <Row label={t('erp.mode')} tone={e.mode === 'record_only' ? 'warn' : undefined}>{t(`erp.modes.${e.mode ?? 'live'}`)}</Row>
              <Row label={t('erp.lastSuccess')}>{e.lastSuccessAt ? formatDateTime(e.lastSuccessAt) : t('erp.never')}</Row>
              <Row label={t('erp.lag')} tone={(e.lagSec ?? 0) >= 3600 ? 'bad' : (e.lagSec ?? 0) >= 900 ? 'warn' : undefined}>{formatDuration(Math.round((e.lagSec ?? 0) / 60))}</Row>
              <Row label={t('erp.circuit')} tone={e.circuit === 'open' ? 'bad' : e.circuit === 'half_open' ? 'warn' : undefined}>{t(`erp.circuits.${e.circuit ?? 'closed'}`)}</Row>
              <Row label={t('erp.failures')} tone={(e.consecutiveFailures ?? 0) > 0 ? 'warn' : undefined}>{formatNumber(e.consecutiveFailures ?? 0)}</Row>
              <Row label={t('erp.pending')}>{formatNumber(e.outboxPending ?? 0)}</Row>
              <Row label={t('erp.failed')} tone={(e.outboxFailed ?? 0) > 0 ? 'bad' : undefined}>
                {formatNumber(e.outboxFailed ?? 0)}
                {(e.outboxFailed ?? 0) > 0 && canCollections ? <Link href="/collections/?status=posting_failed" className="ms-3 font-medium text-primary hover:underline">{t('erp.seeFailed')}</Link> : null}
              </Row>
            </dl>
          ) : null}
        </Card>
      </div>

      <JobsCard q={jobs} />

      <h2 className="mb-1 text-md font-semibold text-fg">{t('sync.title')}</h2>
      <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-2">
        <p className="min-w-0 flex-1 text-sm text-fg-secondary" aria-live="polite">
          {sync.data ? t('sync.summary', { bad: formatNumber(n.bad), warn: formatNumber(n.warn), ok: formatNumber(n.ok), pending: formatNumber(n.pending) }) : ''}
        </p>
        {sync.data && allRows.length > problems.length ? (
          <Button size="sm" variant="secondary" onClick={() => url.set({ phones: showAll ? null : 'all' })} aria-pressed={showAll} data-testid="sync-toggle">
            {showAll ? t('sync.showProblems') : t('sync.showAll', { n: formatNumber(allRows.length) })}
          </Button>
        ) : null}
      </div>
      <DataTable
        tableId="sync-health"
        caption={t('sync.title')}
        columns={columns}
        rows={sync.isLoading ? undefined : rows}
        rowKey={(r) => `${r.userId}:${r.deviceId}`}
        loading={sync.isLoading}
        error={sync.error}
        onRetry={() => sync.refetch()}
        empty={<EmptyState icon={Smartphone} title={allRows.length ? t('sync.allFine') : t('sync.empty')} />}
      />
    </>
  );
}
