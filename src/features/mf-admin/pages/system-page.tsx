'use client';
import { useTranslation } from 'react-i18next';
import { MfPage } from '@/features/mf-session';
import { PageHeader, DescList } from '@/shared/ui/page';
import { Badge } from '@/shared/ui/badge';
import { ErrorBanner, Skeleton } from '@/shared/ui/feedback';
import { formatDateTime } from '@/shared/lib/format';
import { useSystemHealth } from '../api/hooks';
import { Table, Td } from '../components/ui';

export function SystemPage() {
  return <MfPage permission="mf.settings.manage"><Inner /></MfPage>;
}

function Inner() {
  const { t } = useTranslation('mf-admin');
  const q = useSystemHealth();
  const h = q.data;
  return (
    <>
      <PageHeader title={t('system.title')}><span>{t('system.subtitle')}</span></PageHeader>
      {q.error ? <ErrorBanner error={q.error} onRetry={() => q.refetch()} /> : null}
      {q.isLoading || !h ? <Skeleton className="h-40 w-full" /> : (
        <>
          <DescList items={[{ label: t('system.db'), value: <Badge tone={h.db === 'ok' ? 'success' : 'danger'}>{h.db}</Badge> }, { label: t('system.seq'), value: h.changefeedSeq }, ...Object.entries((h.counts ?? {}) as Record<string, number>).map(([k, v]) => ({ label: t(`system.counts.${k}`, { defaultValue: k }), value: v }))]} />
          <h2 className="mb-2 mt-6 text-sm font-semibold">{t('system.jobs')}</h2>
          <Table head={[t('system.job'), t('system.lastRun'), t('system.status')]} empty={h.jobs?.length ? undefined : t('system.noJobs')}>
            {(h.jobs ?? []).map((j) => <tr key={j.name}><Td className="font-mono text-xs">{j.name}</Td><Td>{j.lastRunAt ? formatDateTime(j.lastRunAt) : '—'}</Td><Td><Badge tone={j.ok ? 'success' : 'danger'}>{j.ok ? 'OK' : t('system.failed')}</Badge></Td></tr>)}
          </Table>
        </>
      )}
    </>
  );
}
