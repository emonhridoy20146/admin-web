'use client';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { MfPage } from '@/features/mf-session';
import { PageHeader } from '@/shared/ui/page';
import { Input } from '@/shared/ui/form';
import { ErrorBanner, Skeleton } from '@/shared/ui/feedback';
import { formatDateTime } from '@/shared/lib/format';
import { useAudit } from '../api/hooks';
import { Table, Td } from '../components/ui';

export function AuditPage() {
  return <MfPage permission="mf.audit.view"><Inner /></MfPage>;
}

function Inner() {
  const { t } = useTranslation('mf-admin');
  const [action, setAction] = useState('');
  const [entity, setEntity] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const q = useAudit({ action: action || undefined, entity: entity || undefined, from: from || undefined, to: to || undefined });
  return (
    <>
      <PageHeader title={t('audit.title')}><span>{t('audit.subtitle')}</span></PageHeader>
      <div className="mb-3 flex flex-wrap gap-2">
        <Input placeholder={t('audit.action')} aria-label={t('audit.action')} value={action} onChange={(e) => setAction(e.target.value)} className="w-52" />
        <Input placeholder={t('audit.entity')} aria-label={t('audit.entity')} value={entity} onChange={(e) => setEntity(e.target.value)} className="w-40" />
        <Input type="date" aria-label={t('audit.from')} value={from} onChange={(e) => setFrom(e.target.value)} className="w-40" />
        <Input type="date" aria-label={t('audit.to')} value={to} onChange={(e) => setTo(e.target.value)} className="w-40" />
      </div>
      {q.error ? <ErrorBanner error={q.error} onRetry={() => q.refetch()} /> : null}
      {q.isLoading ? <Skeleton className="h-64 w-full" /> : (
        <Table head={[t('audit.at'), t('audit.action'), t('audit.entity'), t('audit.change')]} empty={q.data?.items.length ? undefined : t('audit.empty')}>
          {(q.data?.items ?? []).map((r) => (
            <tr key={r.id}>
              <Td className="whitespace-nowrap">{formatDateTime(r.at)}</Td>
              <Td className="font-mono text-xs">{r.action}</Td>
              <Td className="font-mono text-xs">{r.entity}{r.entityId ? ` · ${r.entityId}` : ''}</Td>
              <Td>{r.before || r.after ? <details><summary className="cursor-pointer text-xs text-primary">{t('audit.diff')}</summary><pre className="mt-1 max-w-md overflow-x-auto whitespace-pre-wrap text-xs">{JSON.stringify({ before: r.before, after: r.after }, null, 2)}</pre></details> : '—'}</Td>
            </tr>
          ))}
        </Table>
      )}
    </>
  );
}
