'use client';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowRight, Clock, Handshake, HandCoins, MapPin, MapPinCheck, MessageSquareText, Pencil, Receipt, SlidersHorizontal, type LucideIcon } from 'lucide-react';
import { useMfCan } from '@/shared/auth/mf-session';
import { formatDateTime, formatMoney } from '@/shared/lib/format';
import { useUi } from '@/shared/lib/ui-store';
import { Card } from '@/shared/ui/card';
import { EmptyState } from '@/shared/ui/feedback';
import { Skeleton } from '@/shared/ui/feedback';
import { useMemberCollections, useMemberNotes, useMemberPinProposals, useMemberPromises, useMemberVisits, type MfHistoryRow, type MfTimelineRow } from '../api/detail-hooks';
import { parseSummary, pickName, readableValue, type Lookups } from '../model/detail';

const ICON: Record<string, LucideIcon> = { collection: Receipt, visit: MapPinCheck, note: MessageSquareText, promise: Handshake, pin: MapPin, loan_event: HandCoins, adjustment: SlidersHorizontal, edit: Pencil };
const TONE: Record<string, string> = { collection: 'text-success bg-success-bg', visit: 'text-info bg-info-bg', note: 'text-fg-secondary bg-surface-subtle', promise: 'text-warning bg-warning-bg', pin: 'text-primary bg-primary-subtle', loan_event: 'text-primary bg-primary-subtle', adjustment: 'text-warning bg-warning-bg', edit: 'text-fg-secondary bg-surface-subtle' };

interface Ev { key: string; kind: string; at: string; text: string; who?: string; amount?: number }

/** Everything that happened to this member, newest first, in sentences: money, visits, promises, notes, pins, edits. */
export function TimelineTab({ customerId, timeline, loading }: { customerId: string; timeline: MfTimelineRow[]; loading: boolean }) {
  const { t } = useTranslation('mf-customers');
  const { t: tc } = useTranslation();
  const locale = useUi((s) => s.locale);
  useUi((s) => s.bnDigits);
  const canCol = useMfCan('mf.collection.view'), canVis = useMfCan('mf.visit.view'), canPro = useMfCan('mf.promise.view'), canNote = useMfCan('mf.note.view'), canPin = useMfCan('mf.pin.approve');
  const col = useMemberCollections(customerId, canCol), vis = useMemberVisits(customerId, canVis), pro = useMemberPromises(customerId, canPro), notes = useMemberNotes(customerId, canNote), pins = useMemberPinProposals(customerId, canPin);
  const events = useMemo(() => {
    const out: Ev[] = [];
    for (const r of col.data?.pages.flatMap((p) => p.items) ?? []) out.push({ key: `c${r.id}`, kind: 'collection', at: r.recordedAt, who: pickName(r.collector.name, locale), amount: r.amountPoisha, text: t('d.ev.collection', { method: tc(`method.${r.method}`, { defaultValue: r.method }), receipt: r.receiptNo }) });
    for (const r of vis.data?.pages.flatMap((p) => p.items) ?? []) out.push({ key: `v${r.id}`, kind: 'visit', at: r.checkInAt, who: pickName(r.user.name, locale), text: t('d.ev.visit', { outcome: t(`d.outcome.${r.outcome}`, { defaultValue: t('d.outcome.other') }) }) });
    for (const r of pro.data?.pages.flatMap((p) => p.items) ?? []) out.push({ key: `p${r.id}`, kind: 'promise', at: r.promisedDate ?? r.createdAt ?? '', who: pickName(r.createdBy?.name, locale), amount: r.promisedAmountPoisha, text: t('d.ev.promise', { status: t(`d.promise.${r.status}`, { defaultValue: r.status }) }) });
    for (const r of notes.data?.pages.flatMap((p) => p.items) ?? []) out.push({ key: `n${r.id}`, kind: 'note', at: r.createdAt, who: pickName(r.createdBy?.name, locale), text: t('d.ev.note', { text: r.text.length > 90 ? `${r.text.slice(0, 90)}…` : r.text }) });
    for (const r of pins.data ?? []) if (r.createdAt) out.push({ key: `x${r.id}`, kind: 'pin', at: r.createdAt, who: pickName(r.proposedBy?.name, locale), text: t('d.ev.pin', { status: t(`d.proposal.${r.status}`) }) });
    for (const r of timeline) {
      const p = parseSummary(r.kind, r.summary);
      const text = r.kind === 'edit' ? t('d.ev.edit', { field: t(`d.field.${p.field}`, { defaultValue: t('d.field.other') }) })
        : r.kind === 'loan_event' ? t('d.ev.loan', { loanNo: p.loanNo ?? '' })
        : r.kind === 'adjustment' ? t('d.ev.adjustment', { amount: formatMoney(p.amount ?? 0, { sign: true }) })
        : null;
      if (text && r.kind !== 'collection') out.push({ key: `t${r.kind}${r.ref ?? r.at}`, kind: r.kind, at: r.at, who: pickName(r.by?.name, locale), text });
    }
    return out.sort((a, b) => (a.at < b.at ? 1 : -1));
  }, [col.data, vis.data, pro.data, notes.data, pins.data, timeline, locale, t, tc]);
  if (loading || col.isLoading) return <Skeleton className="h-48" />;
  if (!events.length) return <Card><EmptyState icon={Clock} title={t('d.noEvents')} /></Card>;
  return (
    <Card className="p-4 sm:p-5">
      <ol className="relative ms-4 border-s border-line" data-testid="mf-timeline">
        {events.map((e) => {
          const Icon = ICON[e.kind] ?? Clock;
          return (
            <li key={e.key} className="ms-6 pb-5 last:pb-0">
              <span className={`absolute -start-[15px] grid size-[30px] place-items-center rounded-full border border-line ${TONE[e.kind] ?? ''}`}><Icon className="size-3.5" aria-hidden /></span>
              <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                <p className="text-base text-fg">{e.text}</p>
                {e.amount != null ? <span className="tabular text-base font-medium">{formatMoney(e.amount)}</span> : null}
              </div>
              <p className="text-xs text-fg-tertiary">{formatDateTime(e.at)}{e.who ? ` · ${e.who}` : ''}</p>
            </li>
          );
        })}
      </ol>
    </Card>
  );
}

/** Audit of changes to the member's file: field, before → after, who and when, as readable rows. */
export function HistoryTab({ rows, lookups, loading }: { rows: MfHistoryRow[]; lookups: Lookups; loading: boolean }) {
  const { t } = useTranslation('mf-customers');
  useUi((s) => s.bnDigits);
  if (loading) return <Skeleton className="h-32" />;
  if (!rows.length) return <Card><EmptyState icon={Pencil} title={t('d.noHistory')} /></Card>;
  return (
    <Card className="overflow-hidden">
      <ul className="divide-y divide-line" data-testid="mf-history">
        {rows.map((h) => {
          const f = h.action.replace(/^field\./, '');
          const empty = t('d.empty');
          return (
            <li key={h.id} className="px-4 py-3">
              <p className="text-sm font-semibold text-fg">{t(`d.field.${f}`, { defaultValue: t('d.field.other') })}</p>
              <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-base">
                <span className="rounded-xs bg-danger-bg px-1.5 text-danger line-through decoration-1">{readableValue(f, h.before, lookups, empty)}</span>
                <ArrowRight className="size-4 text-fg-tertiary rtl:rotate-180" aria-label={t('d.changedTo')} />
                <span className="rounded-xs bg-success-bg px-1.5 text-success">{readableValue(f, h.after, lookups, empty)}</span>
              </p>
              <p className="mt-1 text-xs text-fg-tertiary">{(h.actor?.id && lookups.user(h.actor.id)) || t('d.someone')} · {formatDateTime(h.at)}</p>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
