'use client';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { MfPage } from '@/features/mf-session';
import { PageHeader } from '@/shared/ui/page';
import { Button } from '@/shared/ui/button';
import { ErrorBanner, Skeleton } from '@/shared/ui/feedback';
import { ReasonDialog } from '@/shared/ui/reason-dialog';
import { formatDateTime, pickText } from '@/shared/lib/format';
import { usePendingPins, usePinDecision, type MfPinProposal } from '../api/hooks';

export function PinsPage() {
  return <MfPage permission="mf.pin.approve" flag="mf.module.customers"><Inner /></MfPage>;
}

function Inner() {
  const { t } = useTranslation('mf-field');
  const res = usePendingPins();
  const decide = usePinDecision();
  const [rejecting, setRejecting] = useState<MfPinProposal | null>(null);
  return (
    <>
      <PageHeader title={t('pins.title')}><span>{t('pins.subtitle')}</span></PageHeader>
      {res.error ? <ErrorBanner error={res.error} onRetry={() => res.refetch()} /> : null}
      {res.isLoading ? <Skeleton className="h-48 w-full" /> : (
        <div className="space-y-2">
          {(res.data?.items ?? []).map((p) => (
            <div key={p.id} className="flex flex-wrap items-center gap-3 rounded-md border border-line bg-surface p-3 shadow-e1">
              <div className="min-w-56 flex-1 text-sm">
                <div>{pickText(p.proposedBy?.name)} · {formatDateTime(p.createdAt ?? '')}</div>
                <div className="text-xs text-fg-tertiary">{p.method === 'gps' ? 'GPS' : t('pins.map')} · {p.point.lat.toFixed(5)}, {p.point.lng.toFixed(5)}{p.distanceM != null ? ` · ${t('pins.moves', { m: Math.round(p.distanceM) })}` : ''}</div>
                {p.currentPoint ? <a className="text-xs text-primary hover:underline" target="_blank" rel="noreferrer" href={`https://www.openstreetmap.org/?mlat=${p.point.lat}&mlon=${p.point.lng}#map=17/${p.point.lat}/${p.point.lng}`}>{t('pins.compare')}</a> : null}
              </div>
              <Button size="sm" loading={decide.isPending} onClick={() => decide.mutate({ id: p.id, decision: 'approve' })}>{t('pins.approve')}</Button>
              <Button size="sm" variant="secondary" onClick={() => setRejecting(p)}>{t('pins.reject')}</Button>
            </div>
          ))}
          {res.data?.items.length ? null : <p className="p-4 text-sm text-fg-tertiary">{t('pins.empty')}</p>}
        </div>
      )}
      {rejecting ? (
        <ReasonDialog open onOpenChange={(o) => !o && setRejecting(null)} title={t('pins.reject')} destructive confirmLabel={t('pins.reject')} minLength={5}
          onSubmit={(v) => decide.mutateAsync({ id: rejecting.id, decision: 'reject', reason: v.reason })} />
      ) : null}
    </>
  );
}
