'use client';
import { useTranslation } from 'react-i18next';
import { MfPage } from '@/features/mf-session';
import { PageHeader } from '@/shared/ui/page';
import { Badge } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';
import { ErrorBanner, Skeleton } from '@/shared/ui/feedback';
import { formatDate, pickText } from '@/shared/lib/format';
import { useLeaveDecision, useLeaves, useStaffNames } from '../api/hooks';

export function LeavePage() {
  return <MfPage permission="mf.attendance.manage" flag="mf.module.attendance"><Inner /></MfPage>;
}

function Inner() {
  const { t } = useTranslation('mf-attendance');
  const res = useLeaves();
  const staff = useStaffNames();
  const dec = useLeaveDecision();
  return (
    <>
      <PageHeader title={t('leave.title')}><span>{t('leave.subtitle')}</span></PageHeader>
      {res.error ? <ErrorBanner error={res.error} onRetry={() => res.refetch()} /> : null}
      {dec.error ? <ErrorBanner error={dec.error} /> : null}
      {res.isLoading ? <Skeleton className="h-48 w-full" /> : (
        <ul className="divide-y divide-line rounded-md border border-line bg-surface shadow-e1">
          {(res.data?.items ?? []).map((l) => (
            <li key={l.id} className="flex flex-wrap items-center gap-3 px-3 py-2 text-sm">
              <span className="min-w-32">{pickText(staff.get(l.userId)?.name) || l.userId} <span className="text-xs text-fg-tertiary">{staff.get(l.userId)?.code}</span></span>
              <span>{formatDate(l.from)} – {formatDate(l.to)}</span>
              <span className="flex-1 text-fg-secondary">{l.reason}</span>
              <Badge tone={l.status === 'approved' ? 'success' : l.status === 'pending' ? 'warning' : 'neutral'}>{t(`leave.s.${l.status}`)}</Badge>
              {l.status === 'pending' ? (
                <>
                  <Button size="sm" onClick={() => dec.mutate({ id: l.id, decision: 'approve' })}>{t('leave.approve')}</Button>
                  <Button size="sm" variant="secondary" onClick={() => { const r = window.prompt(t('leave.rejectReason')) ?? ''; if (r.trim()) dec.mutate({ id: l.id, decision: 'reject', reason: r.trim() }); }}>{t('leave.reject')}</Button>
                </>
              ) : null}
            </li>
          ))}
          {res.data?.items.length ? null : <li className="p-4 text-sm text-fg-tertiary">{t('leave.empty')}</li>}
        </ul>
      )}
    </>
  );
}
