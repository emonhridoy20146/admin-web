'use client';
import Link from 'next/link';
import { useTranslation } from 'react-i18next';
import { AlarmClock, ArrowRight, BellOff, Check, CalendarOff, GitMerge, Handshake, MapPin, MapPinOff, Smartphone, Building2, type LucideIcon } from 'lucide-react';
import { cn } from '@/shared/lib/cn';
import { formatDateTime, formatRelative } from '@/shared/lib/format';
import { Badge } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';
import { groupOf, linkOf, looksRaw, severityOf, typeKey, type Group, type Row, type Severity } from '../model/inbox';

export const GROUP_ICON: Record<Group, LucideIcon> = { collection: GitMerge, promise: Handshake, pin: MapPin, tracking: MapPinOff, leave: CalendarOff, device: Smartphone, other: AlarmClock };
const TONE = { critical: 'danger', warning: 'warning', info: 'info' } as const;
const RAIL: Record<Severity, string> = { critical: 'bg-danger', warning: 'bg-warning', info: 'bg-info' };

/** One inbox item as a card: severity (colour + icon + word), a sentence for what happened, when, where, and the buttons. */
export function InboxRow({ item, branchName, onSnooze, onResolve, busy }: { item: Row; branchName?: string; onSnooze?: () => void; onResolve?: () => void; busy?: boolean }) {
  const { t } = useTranslation('mf-reports');
  const sev = severityOf(item.severity);
  const group = groupOf(item.type);
  const Icon = GROUP_ICON[group];
  const key = typeKey(item.type);
  const detail = !looksRaw(item.title) ? item.title : undefined;
  // a known type has its own sentence; an unknown one shows the server's words if they are readable, else a polite line
  const headline = key ? t(`inbox.types.${key}`) : (detail ?? t('inbox.unknownTitle'));
  const href = linkOf(item.link);
  return (
    <li data-testid="inbox-item" data-severity={sev} data-group={group} className="relative flex flex-col gap-3 py-3 ps-5 pe-3 hover:bg-surface-hover sm:flex-row sm:items-center sm:pe-4">
      <span className={cn('absolute inset-y-2 start-1.5 w-[3px] rounded-full', RAIL[sev])} aria-hidden />
      <div className="flex min-w-0 flex-1 items-start gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-md border border-line bg-surface-subtle text-fg-secondary"><Icon className="size-4" aria-hidden /></span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <Badge tone={TONE[sev]}>{t(`inbox.sev.${sev}`)}</Badge>
            <span className="text-xs font-medium text-fg-secondary">{t(`inbox.group.${group}`)}</span>
            <time dateTime={item.createdAt} title={formatDateTime(item.createdAt)} className="text-xs text-fg-tertiary">{formatRelative(item.createdAt)}</time>
          </div>
          <p className="mt-1 text-base font-medium text-fg">{headline}</p>
          {key && detail && <p className="mt-0.5 line-clamp-2 text-sm text-fg-secondary">{detail}</p>}
          {branchName && <p className="mt-1 flex items-center gap-1 text-xs text-fg-tertiary"><Building2 className="size-3.5" aria-hidden />{branchName}</p>}
        </div>
      </div>
      <div className="grid grid-cols-2 items-center gap-2 sm:flex sm:shrink-0">
        {href && (
          <Link
            href={href}
            className={cn(
              'inline-flex h-10 items-center justify-center gap-1.5 rounded-sm px-3 text-sm font-medium whitespace-nowrap transition-colors max-sm:col-span-2 max-sm:min-h-11 [@media(pointer:coarse)]:min-h-11',
              sev === 'critical' ? 'bg-primary text-primary-fg shadow-e1 hover:bg-primary-hover' : 'border border-line-strong bg-surface text-fg shadow-e1 hover:bg-surface-hover',
            )}
          >
            {t(`inbox.act.${group}`)}
            <ArrowRight className="size-3.5" aria-hidden />
          </Link>
        )}
        {onSnooze && <Button variant="ghost" size="md" onClick={onSnooze} disabled={busy} className="max-sm:min-h-11"><BellOff className="size-4" aria-hidden />{t('inbox.snooze')}</Button>}
        {onResolve && <Button variant="ghost" size="md" onClick={onResolve} disabled={busy} className="max-sm:min-h-11"><Check className="size-4" aria-hidden />{t('inbox.resolve')}</Button>}
      </div>
    </li>
  );
}
