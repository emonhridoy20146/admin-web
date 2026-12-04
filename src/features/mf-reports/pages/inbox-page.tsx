'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useTranslation } from 'react-i18next';
import { MfPage } from '@/features/mf-session';
import { PageHeader } from '@/shared/ui/page';
import { Button } from '@/shared/ui/button';
import { Badge } from '@/shared/ui/badge';
import { Select } from '@/shared/ui/form';
import { ErrorBanner, Skeleton } from '@/shared/ui/feedback';
import { formatDate } from '@/shared/lib/format';
import { useInbox, useInboxAction } from '../api/hooks';

export function MfInboxPage() {
  return <MfPage permission="mf.inbox.view" flag="mf.module.inbox"><Inner /></MfPage>;
}

const tomorrow = () => new Date(Date.now() + 24 * 3600_000).toISOString();

function Inner() {
  const { t } = useTranslation('mf-reports');
  const [status, setStatus] = useState('open');
  const res = useInbox(status);
  const act = useInboxAction();
  return (
    <>
      <PageHeader title={t('inbox.title')}><span>{t('inbox.subtitle')}</span></PageHeader>
      <div className="mb-3">
        <Select value={status} onChange={(e) => setStatus(e.target.value)} aria-label={t('inbox.status')}>
          {['open', 'snoozed', 'resolved'].map((s) => <option key={s} value={s}>{t(`inbox.s.${s}`)}</option>)}
        </Select>
      </div>
      {res.error ? <ErrorBanner error={res.error} onRetry={() => res.refetch()} /> : null}
      {act.error ? <ErrorBanner error={act.error} /> : null}
      {res.isLoading ? <Skeleton className="h-40 w-full" /> : (
        <ul className="divide-y divide-line rounded-md border border-line bg-surface shadow-e1">
          {(res.data?.items ?? []).map((i) => (
            <li key={i.id} className="flex flex-wrap items-center gap-3 px-3 py-2 text-sm">
              <Badge tone={i.severity === 'critical' ? 'danger' : i.severity === 'warning' ? 'warning' : 'neutral'}>{t(`inbox.sev.${i.severity}`, { defaultValue: i.severity })}</Badge>
              <span className="flex-1">{i.link ? <Link href={i.link} className="underline">{i.title ?? i.type}</Link> : (i.title ?? i.type)}</span>
              <span className="text-xs text-fg-tertiary">{formatDate(i.createdAt)}</span>
              {status !== 'resolved' ? (
                <>
                  <Button size="sm" variant="secondary" onClick={() => act.mutate({ id: i.id, action: 'snooze', until: tomorrow() })}>{t('inbox.snooze')}</Button>
                  <Button size="sm" onClick={() => act.mutate({ id: i.id, action: 'resolve' })}>{t('inbox.resolve')}</Button>
                </>
              ) : null}
            </li>
          ))}
          {res.data?.items.length ? null : <li className="p-4 text-sm text-fg-tertiary">{t('inbox.empty')}</li>}
        </ul>
      )}
    </>
  );
}
