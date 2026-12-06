'use client';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Ban, Check, CheckCircle2, Clock3, RotateCcw, Smartphone, Trash2, X } from 'lucide-react';
import { MfPage } from '@/features/mf-session';
import { PageHeader } from '@/shared/ui/page';
import { Badge } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';
import { FilterChip } from '@/shared/ui/primitives';
import { EmptyState, ErrorBanner, Skeleton } from '@/shared/ui/feedback';
import { StatStrip } from '@/shared/ui/stat-strip';
import { formatDateTime, formatNumber, formatRelative, pickText } from '@/shared/lib/format';
import { useDeviceDecision, useDevices, useUsers, type MfDevice } from '../api/hooks';
import { FormDialog, Table, Td } from '../components/ui';

type Filter = 'all' | MfDevice['status'];
type Confirm = { device: MfDevice; action: 'reject' | 'remove' };

export function DevicesPage() {
  return <MfPage permission="mf.device.manage"><Inner /></MfPage>;
}

function Inner() {
  const { t } = useTranslation('mf-admin');
  const q = useDevices();
  const users = useUsers({});
  const d = useDeviceDecision();
  const [filter, setFilter] = useState<Filter>('all');
  const [confirm, setConfirm] = useState<Confirm | null>(null);
  const all = q.data?.items ?? [];
  const n = { all: all.length, pending: all.filter((x) => x.status === 'pending').length, approved: all.filter((x) => x.status === 'approved').length, unbound: all.filter((x) => x.status === 'unbound').length };
  // pending first, then the most recently seen
  const rows = all.filter((x) => filter === 'all' || x.status === filter).sort((a, b) => Number(b.status === 'pending') - Number(a.status === 'pending') || (b.lastSeenAt ?? '').localeCompare(a.lastSeenAt ?? ''));
  const person = (x: MfDevice) => users.data?.items.find((u) => u.id === x.userId);
  const nameOf = (x: MfDevice) => { const u = person(x); return u ? pickText(u.name) : t('devices.unknownUser'); };
  const badge = (x: MfDevice) => x.status === 'approved'
    ? <Badge tone="success" icon={CheckCircle2}>{t('devices.s.approved')}</Badge>
    : x.status === 'pending' ? <Badge tone="warning" icon={Clock3}>{t('devices.s.pending')}</Badge> : <Badge tone="neutral" icon={Ban}>{t('devices.s.unbound')}</Badge>;
  const seen = (x: MfDevice) => (x.lastSeenAt ? <span title={formatDateTime(x.lastSeenAt)}>{formatRelative(x.lastSeenAt)}</span> : t('common.never'));
  const actions = (x: MfDevice) => (
    <div className="flex flex-wrap justify-end gap-2">
      {x.status !== 'approved' ? <Button size="sm" variant="primary" loading={d.isPending && d.variables?.id === x.id} onClick={() => d.mutate({ id: x.id, action: 'approve' })}>{x.status === 'unbound' ? <RotateCcw className="size-4" /> : <Check className="size-4" />}{x.status === 'unbound' ? t('devices.reapprove') : t('devices.approve')}</Button> : null}
      {x.status === 'pending' ? <Button size="sm" variant="destructive" onClick={() => setConfirm({ device: x, action: 'reject' })}><X className="size-4" />{t('devices.reject')}</Button> : null}
      {x.status === 'approved' ? <Button size="sm" variant="secondary" className="border-danger/50 bg-danger-bg text-danger hover:opacity-90" onClick={() => setConfirm({ device: x, action: 'remove' })}><Trash2 className="size-4" />{t('devices.remove')}</Button> : null}
    </div>
  );
  return (
    <>
      <PageHeader title={t('devices.title')}><span>{t('devices.subtitle')}</span></PageHeader>
      {q.error ? <ErrorBanner error={q.error} onRetry={() => q.refetch()} /> : null}
      {d.error ? <ErrorBanner error={d.error} /> : null}
      {!q.error ? (
        <>
          {n.pending > 0 ? (
            <div role="status" className="mb-4 flex items-center gap-2 rounded-md border border-warning/40 bg-warning-bg px-4 py-3 text-sm font-medium text-warning">
              <Clock3 className="size-4 shrink-0" aria-hidden />{t('devices.pendingHint', { n: formatNumber(n.pending) })}
            </div>
          ) : null}
          <StatStrip
            label={t('devices.kpi')}
            loading={q.isLoading}
            stats={[
              { key: 'total', label: t('devices.total'), icon: <Smartphone className="size-3.5" aria-hidden />, value: formatNumber(n.all) },
              { key: 'pending', label: t('devices.pending'), icon: <Clock3 className="size-3.5 text-warning" aria-hidden />, value: formatNumber(n.pending) },
              { key: 'approved', label: t('devices.approved'), icon: <CheckCircle2 className="size-3.5 text-success" aria-hidden />, value: formatNumber(n.approved) },
              { key: 'unbound', label: t('devices.unbound'), icon: <Ban className="size-3.5 text-fg-tertiary" aria-hidden />, value: formatNumber(n.unbound) },
            ]}
          />
          <div className="mb-3 flex gap-2 overflow-x-auto pb-1" role="group" aria-label={t('devices.filter')}>
            {(['all', 'pending', 'approved', 'unbound'] as const).map((k) => (
              <FilterChip key={k} selected={filter === k} count={formatNumber(n[k])} onClick={() => setFilter(k)}>{k === 'all' ? t('devices.all') : t(`devices.s.${k}`)}</FilterChip>
            ))}
          </div>
        </>
      ) : null}
      {q.isLoading ? <Skeleton className="h-40 w-full" /> : q.error ? null : rows.length === 0 ? (
        <div className="rounded-md border border-line bg-surface shadow-e1"><EmptyState icon={Smartphone} title={all.length ? t('devices.emptyFilter') : t('devices.empty')} body={all.length ? undefined : t('devices.emptyHint')} /></div>
      ) : (
        <>
          <div className="hidden md:block">
            <Table head={[t('devices.user'), t('devices.model'), t('devices.app'), t('devices.lastSeen'), t('devices.status'), '']}>
              {rows.map((x) => (
                <tr key={x.id} className={x.status === 'pending' ? 'bg-warning-bg/30' : x.status === 'unbound' ? 'text-fg-secondary' : undefined}>
                  <Td className="font-medium">{nameOf(x)}<div className="text-xs font-normal text-fg-tertiary">{person(x)?.employeeCode ?? ''}</div></Td>
                  <Td>{x.model ?? '—'}<div className="text-xs text-fg-tertiary">{x.os ?? ''}</div></Td>
                  <Td className="tabular">{x.appVersion ?? '—'}</Td>
                  <Td>{seen(x)}</Td>
                  <Td>{badge(x)}</Td>
                  <Td className="text-right">{actions(x)}</Td>
                </tr>
              ))}
            </Table>
          </div>
          <ul className="space-y-3 md:hidden" data-testid="device-cards">
            {rows.map((x) => (
              <li key={x.id} className={`rounded-md border bg-surface p-4 shadow-e1 ${x.status === 'pending' ? 'border-warning/50' : 'border-line'}`}>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-semibold">{nameOf(x)}</div>
                    <div className="text-sm text-fg-secondary">{x.model ?? '—'}{x.os ? ` · ${x.os}` : ''}</div>
                  </div>
                  {badge(x)}
                </div>
                <div className="mt-2 text-sm text-fg-tertiary">
                  {x.appVersion ? <span>{t('devices.appVersion', { v: x.appVersion })} · </span> : null}{t('devices.seenAt', { when: x.lastSeenAt ? formatRelative(x.lastSeenAt) : t('common.never') })}
                </div>
                <div className="mt-3">{actions(x)}</div>
              </li>
            ))}
          </ul>
        </>
      )}
      {confirm ? (
        <FormDialog
          open
          onOpenChange={(o) => !o && setConfirm(null)}
          title={t(confirm.action === 'reject' ? 'devices.rejectTitle' : 'devices.removeTitle', { name: nameOf(confirm.device) })}
          description={t(confirm.action === 'reject' ? 'devices.rejectBody' : 'devices.removeBody')}
          submitLabel={t(confirm.action === 'reject' ? 'devices.reject' : 'devices.remove')}
          destructive
          onSubmit={() => d.mutateAsync({ id: confirm.device.id, action: 'unbind' })}
        />
      ) : null}
    </>
  );
}
