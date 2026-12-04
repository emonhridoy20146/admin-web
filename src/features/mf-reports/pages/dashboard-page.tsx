'use client';
import Link from 'next/link';
import { useTranslation } from 'react-i18next';
import { MfPage } from '@/features/mf-session';
import { PageHeader } from '@/shared/ui/page';
import { ErrorBanner, Skeleton } from '@/shared/ui/feedback';
import { MoneyText } from '@/shared/ui/money';
import { useOverview } from '../api/hooks';

export function MfDashboardPage() {
  return <MfPage permission="mf.report.view"><Inner /></MfPage>;
}

function Tile({ label, href, children }: { label: string; href: string; children: React.ReactNode }) {
  // Every number opens the list it is counted from (FR-MF-200).
  return (
    <Link href={href} className="block rounded-md border border-line bg-surface p-4 shadow-e1 hover:bg-surface-sunken">
      <div className="text-xs uppercase tracking-wide text-fg-tertiary">{label}</div>
      <div className="mt-1 text-2xl font-semibold">{children}</div>
    </Link>
  );
}

function Inner() {
  const { t } = useTranslation('mf-reports');
  const res = useOverview();
  const o = res.data;
  return (
    <>
      <PageHeader title={t('dashboard.title')}><span>{o ? o.date : t('dashboard.subtitle')}</span></PageHeader>
      {res.error ? <ErrorBanner error={res.error} onRetry={() => res.refetch()} /> : null}
      {res.isLoading || !o ? <Skeleton className="h-40 w-full" /> : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <Tile label={t('dashboard.outstanding')} href={o.portfolio.link}><MoneyText poisha={o.portfolio.outstandingPoisha} /></Tile>
          <Tile label={t('dashboard.collectedToday')} href={o.collections.link}><MoneyText poisha={o.collections.todayPoisha} /></Tile>
          <Tile label={t('dashboard.brokenPromises')} href={o.promises.link}>{o.promises.brokenCount}</Tile>
          <Tile label={t('dashboard.pinsWaiting')} href="/mf/pins">{o.pinsWaiting}</Tile>
          <Tile label={t('dashboard.conflicts')} href="/mf/collections/conflicts">{o.conflicts}</Tile>
          <Tile label={t('dashboard.loans')} href="/mf/loans">{o.portfolio.loans}</Tile>
        </div>
      )}
    </>
  );
}
