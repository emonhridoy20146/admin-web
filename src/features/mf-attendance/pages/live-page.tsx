'use client';
import { useTranslation } from 'react-i18next';
import { MfPage } from '@/features/mf-session';
import { PageHeader } from '@/shared/ui/page';
import { ErrorBanner, Skeleton } from '@/shared/ui/feedback';
import { pickText } from '@/shared/lib/format';
import { useLatest } from '../api/hooks';

type Row = { userId: string; name?: { bn?: string; en?: string }; employeeCode?: string; lat?: number; lng?: number; at?: string | null; ageSec?: number; battery?: number | null };

export function LivePage() {
  return <MfPage permission="mf.location.view" flag="mf.module.location"><Inner /></MfPage>;
}

function Inner() {
  const { t } = useTranslation('mf-attendance');
  const res = useLatest();
  const rows = (res.data?.items ?? []) as unknown as Row[];
  return (
    <>
      <PageHeader title={t('live.title')}><span>{t('live.subtitle')}</span></PageHeader>
      {res.error ? <ErrorBanner error={res.error} onRetry={() => res.refetch()} /> : null}
      {res.isLoading ? <Skeleton className="h-48 w-full" /> : (
        <div className="overflow-x-auto rounded-md border border-line bg-surface shadow-e1">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-line bg-surface-sunken text-xs uppercase tracking-wide text-fg-tertiary"><tr>{['user', 'seen', 'battery', 'map'].map((h) => <th key={h} className="px-3 py-2 font-medium">{t(`live.cols.${h}`)}</th>)}</tr></thead>
            <tbody className="divide-y divide-line">
              {rows.map((r) => (
                <tr key={r.userId}>
                  <td className="px-3 py-2">{pickText(r.name)} <span className="text-xs text-fg-tertiary">{r.employeeCode}</span></td>
                  <td className="px-3 py-2">{r.ageSec == null ? t('live.noFix') : `${Math.round(r.ageSec / 60)} ${t('min')}`}</td>
                  <td className="px-3 py-2">{r.battery == null ? '—' : `${r.battery}%`}</td>
                  <td className="px-3 py-2">{r.lat != null ? <a className="text-brand underline" href={`https://www.openstreetmap.org/?mlat=${r.lat}&mlon=${r.lng}#map=17/${r.lat}/${r.lng}`} target="_blank" rel="noreferrer">{t('live.open')}</a> : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {rows.length ? null : <p className="p-4 text-sm text-fg-tertiary">{t('live.empty')}</p>}
        </div>
      )}
    </>
  );
}
