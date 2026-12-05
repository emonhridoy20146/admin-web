'use client';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { MfPage } from '@/features/mf-session';
import { PageHeader } from '@/shared/ui/page';
import { Badge } from '@/shared/ui/badge';
import { Input, Select } from '@/shared/ui/form';
import { ErrorBanner, Skeleton } from '@/shared/ui/feedback';
import { pickText } from '@/shared/lib/format';
import { useDays, useOverride, useStaffNames } from '../api/hooks';

const STATUSES = ['present', 'late', 'absent', 'half_day', 'leave', 'off', 'holiday'];
const today = () => new Date(Date.now() + 6 * 3600_000).toISOString().slice(0, 10);

export function AttendancePage() {
  return <MfPage permission="mf.attendance.view" flag="mf.module.attendance"><Inner /></MfPage>;
}

function Inner() {
  const { t } = useTranslation('mf-attendance');
  const [date, setDate] = useState(today());
  const res = useDays(date);
  const ov = useOverride();
  const staff = useStaffNames();
  const change = (userId: string, status: string) => {
    const reason = window.prompt(t('reasonPrompt')) ?? '';
    if (reason.trim().length >= 5 && status) ov.mutate({ userId, date, status, reason: reason.trim() });
  };
  return (
    <>
      <PageHeader title={t('title')}><span>{t('subtitle')}</span></PageHeader>
      <div className="mb-3"><Input type="date" value={date} onChange={(e) => setDate(e.target.value)} aria-label={t('date')} /></div>
      {res.error ? <ErrorBanner error={res.error} onRetry={() => res.refetch()} /> : null}
      {ov.error ? <ErrorBanner error={ov.error} /> : null}
      {res.isLoading ? <Skeleton className="h-64 w-full" /> : (
        <div className="overflow-x-auto rounded-md border border-line bg-surface shadow-e1">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-line bg-surface-sunken text-xs uppercase tracking-wide text-fg-tertiary"><tr>{['user', 'status', 'late', 'events', 'override'].map((h) => <th key={h} className="px-3 py-2 font-medium">{t(`cols.${h}`)}</th>)}</tr></thead>
            <tbody className="divide-y divide-line">
              {(res.data?.items ?? []).map((d) => (
                <tr key={d.userId}>
                  <td className="px-3 py-2">{pickText(staff.get(d.userId)?.name) || d.userId} <span className="text-xs text-fg-tertiary">{staff.get(d.userId)?.code}</span></td>
                  <td className="px-3 py-2"><Badge tone={d.status === 'absent' ? 'danger' : d.late ? 'warning' : 'neutral'}>{t(`s.${d.status}`, { defaultValue: d.status })}</Badge>{d.override ? <span className="ml-1 text-xs text-fg-tertiary">{t('overridden')}</span> : null}</td>
                  <td className="px-3 py-2">{d.lateMin ? `${d.lateMin} ${t('min')}` : '—'}</td>
                  <td className="px-3 py-2">{d.events?.length ?? 0}</td>
                  <td className="px-3 py-2">
                    <Select value="" onChange={(e) => change(d.userId, e.target.value)} aria-label={t('cols.override')}>
                      <option value="">{t('change')}</option>
                      {STATUSES.map((s) => <option key={s} value={s}>{t(`s.${s}`)}</option>)}
                    </Select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {res.data?.items.length ? null : <p className="p-4 text-sm text-fg-tertiary">{t('empty')}</p>}
        </div>
      )}
    </>
  );
}
