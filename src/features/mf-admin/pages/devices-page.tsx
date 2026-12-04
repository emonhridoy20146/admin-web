'use client';
import { useTranslation } from 'react-i18next';
import { MfPage } from '@/features/mf-session';
import { PageHeader } from '@/shared/ui/page';
import { Badge } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';
import { ErrorBanner, Skeleton } from '@/shared/ui/feedback';
import { formatDateTime } from '@/shared/lib/format';
import { useDeviceDecision, useDevices } from '../api/hooks';
import { Table, Td } from '../components/ui';

export function DevicesPage() {
  return <MfPage permission="mf.device.manage"><Inner /></MfPage>;
}

function Inner() {
  const { t } = useTranslation('mf-admin');
  const q = useDevices();
  const d = useDeviceDecision();
  const items = [...(q.data?.items ?? [])].sort((a, b) => Number(b.status === 'pending') - Number(a.status === 'pending'));
  return (
    <>
      <PageHeader title={t('devices.title')}><span>{t('devices.subtitle')}</span></PageHeader>
      {q.error ? <ErrorBanner error={q.error} onRetry={() => q.refetch()} /> : null}
      {d.error ? <ErrorBanner error={d.error} /> : null}
      {q.isLoading ? <Skeleton className="h-40 w-full" /> : (
        <Table head={[t('devices.model'), t('devices.app'), t('devices.lastSeen'), t('devices.status'), '']} empty={items.length ? undefined : t('devices.empty')}>
          {items.map((x) => (
            <tr key={x.id}>
              <Td>{x.model ?? '—'}<div className="text-xs text-fg-tertiary">{x.os ?? ''}</div></Td>
              <Td>{x.appVersion ?? '—'}</Td>
              <Td>{x.lastSeenAt ? formatDateTime(x.lastSeenAt) : '—'}</Td>
              <Td><Badge tone={x.status === 'approved' ? 'success' : x.status === 'pending' ? 'warning' : 'neutral'}>{t(`devices.s.${x.status}`)}</Badge></Td>
              <Td className="text-right">
                <div className="flex justify-end gap-1">
                  {x.status !== 'approved' ? <Button size="sm" loading={d.isPending} onClick={() => d.mutate({ id: x.id, action: 'approve' })}>{t('devices.approve')}</Button> : null}
                  {x.status === 'approved' ? <Button size="sm" variant="secondary" loading={d.isPending} onClick={() => d.mutate({ id: x.id, action: 'unbind' })}>{t('devices.unbind')}</Button> : null}
                </div>
              </Td>
            </tr>
          ))}
        </Table>
      )}
    </>
  );
}
