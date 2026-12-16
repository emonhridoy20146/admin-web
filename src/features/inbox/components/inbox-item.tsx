'use client';
import Link from 'next/link';
import { useTranslation } from 'react-i18next';
import { AlarmClock, ArrowRight, BellOff, Check, GitMerge, Banknote, Flag, ShieldAlert, Smartphone, MapPin, MapPinHouse, MapPinOff, Handshake, CloudOff, ImageUp, SignalZero, type LucideIcon, MapPinned } from 'lucide-react';
import { cn } from '@/shared/lib/cn';
import { formatDate, formatMoney, formatNumber, formatRelative, pickText } from '@/shared/lib/format';
import { useUi } from '@/shared/lib/ui-store';
import { Button } from '@/shared/ui/button';
import { Badge } from '@/shared/ui/badge';
import { STATUS } from '@/shared/ui/status';
import { Tooltip } from '@/shared/ui/primitives';
import type { InboxItem } from '../api/inbox';

const ICON: Record<string, LucideIcon> = {
  'collection.conflict': GitMerge,
  'collection.posting_failed': CloudOff,
  'cash.limit_exceeded': Banknote,
  'tag.balance_cleared': Flag,
  'fraud.mock_location': ShieldAlert,
  'device.pending_approval': Smartphone,
  'location.proposal': MapPin,
  'promise.broken': Handshake,
  // FR-W-079 (contract 1.57.0): an attendance photo the phone announced has not arrived
  'attendance.selfie_upload_stuck': ImageUp,
  // FR-W-080 (contract 1.58.0): a tracking incident; the link opens the person's tracking day (`/tracking?userId=…&date=…`)
  'tracking.lost': SignalZero,
  'tracking.gps_off': MapPinOff,
  // raised before 1.58.0; existing items stay readable
  'location.tracking_lost': SignalZero,
  // FR-W-085 (contract 1.65.0): a staff request to change or remove a customer's secondary address
  'customer.address_request': MapPinHouse,
  // 1.96.0 (FR-CUS-027): a staff map pin applied from > 300 m away or with no phone location: check it
  'customer.pin_far': MapPinned,
  // 1.89.0: scheduled jobs stopped running
  'system.scheduler_stale': AlarmClock,
};

/**
 * Where an item's link opens. field-api links `customer.address_request` to `/customers/address-requests`, but hosts
 * rewrite `/customers/<anything>/` to the customer page (ADR-W02), so the panel keeps that list at `/address-requests/`
 * (ADR-W41). Every other link is used as the server sends it.
 */
export function inboxHref(link: string): string {
  const m = /^\/customers\/address-requests\/?(\?.*)?$/.exec(link);
  if (m) return `/address-requests/${m[1] ?? ''}`;
  // 1.89.0: `system.scheduler_stale` links the API path /system/jobs; the panel shows it on the System page
  if (/^\/system\/jobs\/?$/.test(link)) return '/admin/system/#jobs';
  return link;
}
/**
 * 1.35.0 (ADR-049): deposits are final, so the server raises no "deposit to verify" reminder any more. One raised
 * before the upgrade may still be open: it is shown as retired, without a link to an action that no longer exists,
 * so the office can mark it resolved.
 */
export const RETIRED_TYPES: ReadonlySet<string> = new Set(['cash.deposit.pending', 'cash.deposit_pending']);
const RAIL: Record<string, string> = { critical: 'bg-danger', high: 'bg-st-overdue', medium: 'bg-warning', low: 'bg-fg-disabled' };

export function InboxRow({ item, compact, onSnooze, onResolve }: { item: InboxItem; compact?: boolean; onSnooze?: () => void; onResolve?: () => void }) {
  const { t } = useTranslation('inbox');
  const { t: tc } = useTranslation();
  const locale = useUi((s) => s.locale);
  const Icon = ICON[item.type ?? ''] ?? AlarmClock;
  const sev = STATUS[item.severity ?? 'low']!;
  const retired = RETIRED_TYPES.has(item.type ?? '');
  const actionLabel = t(`action.${item.type}`, { defaultValue: t('action.default') });
  const typeLabel = retired ? t('retired.deposit') : t(`types.${item.type}`, { defaultValue: item.type });
  return (
    <li className={cn('group relative flex items-start gap-3 py-3 ps-5 pe-3 sm:items-center sm:pe-4', !compact && 'hover:bg-surface-hover max-sm:flex-wrap')}>
      <span className={cn('absolute inset-y-2 start-1.5 w-[3px] rounded-full', RAIL[item.severity ?? 'low'])} aria-hidden />
      <span className="grid size-9 shrink-0 place-items-center rounded-md border border-line bg-surface-subtle text-fg-secondary">
        <Icon className="size-4" aria-hidden />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="text-sm font-medium text-fg-secondary">{typeLabel}</span>
          {!compact && <Badge tone={sev.tone}>{tc(sev.label)}</Badge>}
          <span className="text-xs text-fg-tertiary">{formatRelative(item.createdAt!)}</span>
        </div>
        {item.context?.customer || item.context?.staff ? (
          <InboxContextLine item={item} compact={compact} />
        ) : (
          <p className={cn('mt-0.5 text-base text-fg', compact ? 'truncate' : 'line-clamp-2')} lang={locale}>{pickText(item.summary, locale)}</p>
        )}
      </div>
      {/* below 640 px the actions get their own row under the text, with words and 44 px targets (study 2026-12-12: they were hidden) */}
      {/* at 390 px the labelled snooze / resolve buttons and the main action did not fit one row and the main action was
          cut off at the edge (page audit 2026-12-13): the row wraps, so every button stays whole and tappable */}
      <div className={cn('flex shrink-0 items-center gap-1', !compact && 'max-sm:basis-full max-sm:flex-wrap max-sm:justify-end max-sm:gap-y-1 max-sm:ps-12')}>
        {!compact && onSnooze && (
          <Tooltip content={t('snooze')}>
            <Button variant="ghost" size="icon-sm" onClick={onSnooze} aria-label={t('snooze')} className="max-sm:h-11 max-sm:w-auto max-sm:gap-1.5 max-sm:px-3">
              <BellOff className="size-4" aria-hidden />
              <span className="text-sm sm:hidden">{t('snooze')}</span>
            </Button>
          </Tooltip>
        )}
        {!compact && onResolve && (
          <Tooltip content={t('markResolved')}>
            <Button variant="ghost" size="icon-sm" onClick={onResolve} aria-label={t('markResolved')} className="max-sm:h-11 max-sm:w-auto max-sm:gap-1.5 max-sm:px-3">
              <Check className="size-4" aria-hidden />
              <span className="text-sm sm:hidden">{t('markResolved')}</span>
            </Button>
          </Tooltip>
        )}
        {item.link && !retired && (
          <Link
            href={inboxHref(item.link)}
            className={cn(
              'inline-flex h-8 items-center gap-1 rounded-sm px-3 text-sm font-medium whitespace-nowrap transition-colors max-sm:h-11 [@media(pointer:coarse)]:h-11',
              item.severity === 'critical' || item.severity === 'high' ? 'bg-primary text-primary-fg hover:bg-primary-hover' : 'border border-line-strong bg-surface text-fg hover:bg-surface-hover',
            )}
          >
            {actionLabel}
            <ArrowRight className="size-3.5" aria-hidden />
          </Link>
        )}
      </div>
    </li>
  );
}

/**
 * FR-W-083 (contract 1.62.0 `InboxItem.context`): who and what the item is about, readable without opening it —
 * for a broken promise "Rahim (C-1042) · promised by Karim · BRL01 · ৳2,000 due 20 Nov · 3rd break".
 * Items raised by an older server have no context and keep the plain summary.
 */
export function InboxContextLine({ item, compact }: { item: InboxItem; compact?: boolean }) {
  const { t } = useTranslation('inbox');
  const locale = useUi((s) => s.locale);
  const ctx = item.context!;
  const customerName = ctx.customer ? pickText(ctx.customer.name, locale) || ctx.customer.code || t('ctx.customer') : null;
  const isPromise = item.type === 'promise.broken';
  // 1.106.0: a promise may be recorded by someone other than the customer's assignee. `maker` is who made it, `staff`
  // who follows it up. Items raised before 1.106.0 have no maker: their `staff` is shown, as before.
  const who = isPromise && ctx.maker ? ctx.maker : ctx.staff;
  const staffName = who ? pickText(who.name, locale) || t('ctx.unknownStaff') : null;
  const followUp = isPromise && ctx.maker && ctx.staff && ctx.staff.id !== ctx.maker.id ? pickText(ctx.staff.name, locale) || t('ctx.unknownStaff') : null;
  const isAddress = item.type === 'customer.address_request';
  return (
    <div className={cn('mt-0.5 min-w-0', compact && 'truncate')} lang={locale}>
      {customerName && (
        <span className="text-base font-semibold text-fg">
          {ctx.customer?.id ? (
            <Link href={`/customers/${ctx.customer.id}`} className="hover:underline focus-visible:underline">{customerName}</Link>
          ) : (
            customerName
          )}
          {ctx.customer?.code && <span className="ms-1.5 text-sm font-normal text-fg-tertiary">{ctx.customer.code}</span>}
        </span>
      )}
      <span className={cn('flex flex-wrap items-center gap-x-3 gap-y-0.5 text-sm text-fg-secondary', compact ? 'inline' : 'mt-0.5')}>
        {staffName && (
          <span data-testid="inbox-ctx-staff">
            <span className="text-fg-tertiary">{isPromise ? t('ctx.promisedBy') : isAddress ? t('ctx.requestedBy') : t('ctx.staff')}</span>{' '}
            <span className="font-medium text-fg">{staffName}</span>
            {who?.branchCode && <span className="text-fg-tertiary"> · {who.branchCode}</span>}
          </span>
        )}
        {followUp && (
          <span data-testid="inbox-ctx-followup">
            <span className="text-fg-tertiary">{t('ctx.followUp')}</span>{' '}
            <span className="font-medium text-fg">{followUp}</span>
          </span>
        )}
        {typeof ctx.amountPoisha === 'number' && (
          <span data-testid="inbox-ctx-amount">
            <span className="text-fg-tertiary">{isPromise ? t('ctx.promisedAmount') : t('ctx.amount')}</span>{' '}
            <span className="font-semibold tabular-nums text-fg">{formatMoney(ctx.amountPoisha)}</span>
          </span>
        )}
        {ctx.date && (
          <span>
            <span className="text-fg-tertiary">{isPromise ? t('ctx.promisedDate') : t('ctx.date')}</span> {formatDate(ctx.date, { withYear: false })}
          </span>
        )}
        {/* 1.65.0: the asked-for address of a customer.address_request (absent for a removal) */}
        {ctx.text && (
          <span data-testid="inbox-ctx-text" className="min-w-0">
            <span className="text-fg-tertiary">{t('ctx.askedText')}</span>{' '}
            <span className="font-medium text-fg" lang={/[ঀ-৿]/.test(ctx.text) ? 'bn' : 'en'}>{ctx.text}</span>
          </span>
        )}
        {!compact && typeof ctx.breakCount === 'number' && ctx.breakCount > 1 && (
          <span className="font-medium text-danger">{t('ctx.breakCount', { n: formatNumber(ctx.breakCount) })}</span>
        )}
      </span>
    </div>
  );
}
