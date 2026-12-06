'use client';
import { useTranslation } from 'react-i18next';
import { CalendarClock, MapPinCheck, MessageSquareText, Handshake, ArrowRight, Receipt } from 'lucide-react';
import { formatDate, formatDateTime, formatNumber } from '@/shared/lib/format';
import { useMfCan } from '@/shared/auth/mf-session';
import { useUi } from '@/shared/lib/ui-store';
import { Badge } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';
import { Card, CardHeader } from '@/shared/ui/card';
import { EmptyState, ErrorBanner, Skeleton } from '@/shared/ui/feedback';
import { MoneyText } from '@/shared/ui/money';
import { useMemberNotes, useMemberPromises, useMemberVisits } from '../api/detail-hooks';
import { PROMISE_TONE, pickName, promiseChains } from '../model/detail';

const OUTCOME_TONE: Record<string, 'success' | 'info' | 'warning' | 'danger' | 'neutral'> = { paid: 'success', promised: 'info', not_home: 'warning', refused: 'danger', other: 'neutral' };

/** Visits and notes side by side on a wide screen, stacked on a phone. */
export function VisitsNotesTab({ customerId }: { customerId: string }) {
  const { t } = useTranslation('mf-customers');
  const locale = useUi((s) => s.locale);
  const canVisits = useMfCan('mf.visit.view');
  const canNotes = useMfCan('mf.note.view');
  const visits = useMemberVisits(customerId, canVisits);
  const notes = useMemberNotes(customerId, canNotes);
  const vRows = visits.data?.pages.flatMap((p) => p.items) ?? [];
  const nRows = notes.data?.pages.flatMap((p) => p.items) ?? [];
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <Card className="overflow-hidden">
        <CardHeader title={t('d.visits')} subtitle={vRows.length ? t('d.count', { n: formatNumber(vRows.length) }) : undefined} />
        {!canVisits ? <p className="p-4 text-sm text-fg-tertiary">{t('d.noAccess')}</p> : visits.isLoading ? <div className="p-4"><Skeleton className="h-20" /></div> : visits.error ? <div className="p-4"><ErrorBanner error={visits.error} onRetry={() => visits.refetch()} /></div> : vRows.length === 0 ? <EmptyState icon={MapPinCheck} title={t('d.noVisits')} className="py-10" /> : (
          <ul className="divide-y divide-line" data-testid="mf-visits">
            {vRows.map((v) => (
              <li key={v.id} className="px-4 py-3">
                <div className="flex flex-wrap items-center gap-2">
                  <MapPinCheck className="size-4 text-fg-tertiary" aria-hidden />
                  <span className="text-base font-medium">{formatDateTime(v.checkInAt)}</span>
                  <Badge tone={OUTCOME_TONE[v.outcome] ?? 'neutral'}>{t(`d.outcome.${v.outcome}`, { defaultValue: t('d.outcome.other') })}</Badge>
                  {(v.flags ?? []).includes('far_from_pin') ? <Badge tone="warning">{t('d.farFromPin')}</Badge> : null}
                </div>
                <p className="mt-0.5 text-sm text-fg-secondary">{pickName(v.user.name, locale) || '—'}{v.distanceToPinM != null ? ` · ${t('d.fromPin', { n: formatNumber(Math.round(v.distanceToPinM)) })}` : ''}</p>
                {v.note ? <p className="mt-1 text-sm text-fg">{v.note}</p> : null}
              </li>
            ))}
          </ul>
        )}
        {visits.hasNextPage ? <div className="border-t border-line p-3"><Button size="sm" className="[@media(pointer:coarse)]:h-11" onClick={() => visits.fetchNextPage()} loading={visits.isFetchingNextPage}>{t('d.more')}</Button></div> : null}
      </Card>
      <Card className="overflow-hidden">
        <CardHeader title={t('d.notes')} subtitle={nRows.length ? t('d.count', { n: formatNumber(nRows.length) }) : undefined} />
        {!canNotes ? <p className="p-4 text-sm text-fg-tertiary">{t('d.noAccess')}</p> : notes.isLoading ? <div className="p-4"><Skeleton className="h-20" /></div> : notes.error ? <div className="p-4"><ErrorBanner error={notes.error} onRetry={() => notes.refetch()} /></div> : nRows.length === 0 ? <EmptyState icon={MessageSquareText} title={t('d.noNotes')} className="py-10" /> : (
          <ul className="divide-y divide-line" data-testid="mf-notes">
            {nRows.map((n) => (
              <li key={n.id} className="px-4 py-3">
                <div className="flex flex-wrap items-center gap-2"><Badge tone="brand" icon={MessageSquareText}>{t(`d.noteCat.${n.category}`, { defaultValue: t('d.noteCat.general') })}</Badge><span className="text-sm text-fg-tertiary">{formatDateTime(n.createdAt)} · {pickName(n.createdBy?.name, locale) || '—'}</span></div>
                <p className="mt-1 whitespace-pre-line break-words text-base">{n.text}</p>
              </li>
            ))}
          </ul>
        )}
        {notes.hasNextPage ? <div className="border-t border-line p-3"><Button size="sm" className="[@media(pointer:coarse)]:h-11" onClick={() => notes.fetchNextPage()} loading={notes.isFetchingNextPage}>{t('d.more')}</Button></div> : null}
      </Card>
    </div>
  );
}

/** Promises grouped into follow-up chains: the first promise, then each one made after it broke. */
export function PromisesTab({ customerId }: { customerId: string }) {
  const { t } = useTranslation('mf-customers');
  const locale = useUi((s) => s.locale);
  const can = useMfCan('mf.promise.view');
  const q = useMemberPromises(customerId, can);
  const rows = q.data?.pages.flatMap((p) => p.items) ?? [];
  const chains = promiseChains(rows);
  const count = (s: string) => rows.filter((r) => r.status === s).length;
  if (!can) return <Card><p className="p-4 text-sm text-fg-tertiary">{t('d.noAccess')}</p></Card>;
  if (q.isLoading) return <Skeleton className="h-32" />;
  if (q.error) return <ErrorBanner error={q.error} onRetry={() => q.refetch()} />;
  if (!rows.length) return <Card><EmptyState icon={Handshake} title={t('d.noPromises')} /></Card>;
  return (
    <div className="space-y-4">
      <ul className="flex flex-wrap gap-2" aria-label={t('d.promiseSummary')} data-testid="mf-promise-summary">
        {(['open', 'kept', 'partially_kept', 'broken', 'cancelled'] as const).map((s) => <li key={s}><Badge tone={PROMISE_TONE[s]}>{t(`d.promise.${s}`)} · {formatNumber(count(s))}</Badge></li>)}
      </ul>
      {chains.map((chain, ci) => (
        <Card key={chain[0]!.id} className="overflow-hidden" data-testid="mf-promise-chain">
          <CardHeader title={t('d.chain', { n: formatNumber(chains.length - ci) })} subtitle={chain.length > 1 ? t('d.chainLen', { n: formatNumber(chain.length) }) : undefined} />
          <ol className="divide-y divide-line">
            {chain.map((p) => (
              <li key={p.id} className="px-4 py-3">
                <div className="flex flex-wrap items-center gap-2">
                  <CalendarClock className="size-4 text-fg-tertiary" aria-hidden />
                  <span className="text-base font-medium">{p.promisedDate ? formatDate(p.promisedDate) : '—'}</span>
                  <MoneyText poisha={p.promisedAmountPoisha} className="font-semibold" />
                  <Badge tone={PROMISE_TONE[p.status as keyof typeof PROMISE_TONE] ?? 'neutral'}>{t(`d.promise.${p.status}`, { defaultValue: p.status })}</Badge>
                  <span className="text-sm text-fg-tertiary">{t('d.attempt', { n: formatNumber(p.attempt ?? 1) })}</span>
                </div>
                <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-sm text-fg-secondary">
                  {(p.paidTowardPoisha ?? 0) > 0 ? <span className="inline-flex items-center gap-1"><Receipt className="size-3.5" aria-hidden />{t('d.paidToward')} <MoneyText poisha={p.paidTowardPoisha ?? 0} /></span> : null}
                  <span>{pickName(p.createdBy?.name, locale) || '—'}</span>
                  {p.followUpOf ? <span className="inline-flex items-center gap-1 text-fg-tertiary"><ArrowRight className="size-3.5 rtl:rotate-180" aria-hidden />{t('d.followUp')}</span> : null}
                </p>
                {p.note ? <p className="mt-1 text-sm">{p.note}</p> : null}
              </li>
            ))}
          </ol>
        </Card>
      ))}
      {q.hasNextPage ? <Button size="sm" className="[@media(pointer:coarse)]:h-11" onClick={() => q.fetchNextPage()} loading={q.isFetchingNextPage}>{t('d.more')}</Button> : null}
    </div>
  );
}
