'use client';
import { useTranslation } from 'react-i18next';
import type { LucideIcon } from 'lucide-react';
import { cn } from '../lib/cn';
import { formatDate, formatDaySpan, formatNumber } from '../lib/format';
import { promiseMark, returnedMark, STATUS, toneClass, toneIcon, type PromiseCycleLike, type PromiseState, type ReturnedLike, type Tone } from './status';

export function Badge({ tone = 'neutral', icon, children, className, filled, testId, status, title }: { tone?: Tone; icon?: LucideIcon | false; children: React.ReactNode; className?: string; filled?: boolean; testId?: string; status?: string; title?: string }) {
  const Icon = icon === false ? null : (icon ?? toneIcon[tone]);
  return (
    <span data-testid={testId} data-status={status} title={title} className={cn('inline-flex h-[22px] items-center gap-1 rounded-xs px-1.5 text-xs font-medium whitespace-nowrap', toneClass[tone], className)}>
      {Icon && <Icon className={cn('size-3.5 shrink-0', filled && 'fill-current')} aria-hidden strokeWidth={2.25} />}
      {children}
    </span>
  );
}

/** Status = colour + icon + label (never colour alone). `values` fill the label (e.g. a count). */
export function StatusBadge({ status, className, values, testId }: { status: string; className?: string; values?: Record<string, string>; testId?: string }) {
  const { t } = useTranslation();
  const s = STATUS[status] ?? { tone: 'neutral' as Tone, label: status };
  return (
    <Badge tone={s.tone} icon={s.icon} className={className} filled={status === 'tagged_bad'} testId={testId} status={testId ? status : undefined}>
      {t(s.label, { defaultValue: status, ...values })}
    </Badge>
  );
}

/**
 * FR-W-074 (contract 1.53.0): the returned marker of a customer row, map pin or ⌘K hit: "Returned ×N", or
 * "Returned product customer" when every invoice was returned. Nothing when none were.
 */
export function ReturnedMark({ of, className }: { of: ReturnedLike | null | undefined; className?: string }) {
  const m = returnedMark(of);
  if (!m) return null;
  return <StatusBadge status={m.status} values={{ n: formatNumber(m.n) }} className={className} testId="returned-mark" />;
}

/**
 * FR-W-077 (contract 1.54.0): the promise marker of a customer row, map list item, ⌘K hit or customer page.
 * Broken = red "Promise broken · 5 days ×3"; partly kept = orange "Partly kept · 5 days"; open = "Promise open";
 * paid after the new promise = "Paid, promise open"; resolved only with `withResolved`. Colour + icon + label, and the
 * full sentence as its title. `of` is the customer's `promiseCycle` or a bare `promiseState` (pins, search hits).
 */
export function PromiseMark({ of, className, withResolved, compact }: { of: PromiseCycleLike | PromiseState | null | undefined; className?: string; withResolved?: boolean; compact?: boolean }) {
  const { t } = useTranslation();
  const m = promiseMark(of, { withResolved });
  if (!m) return null;
  const s = STATUS[m.status]!;
  const date = m.date ? formatDate(m.date, { withYear: false }) : '';
  const days = m.days != null ? formatDaySpan(m.days) : '';
  const hintKey = m.status.replace('promise_', 'status.promise_hint_');
  const hint = t(hintKey, { date, days, n: formatNumber(Math.max(1, m.breaks)) });
  const parts = [t(s.label)];
  if (!compact && days && (m.status === 'promise_broken' || m.status === 'promise_partial')) parts.push(days);
  const times = m.breaks > 1 && (m.status === 'promise_broken' || m.status === 'promise_partial') ? ` ${t('status.promise_times', { n: formatNumber(m.breaks) })}` : '';
  return (
    <Badge tone={s.tone} icon={s.icon} className={className} testId="promise-mark" status={m.status} title={hint}>
      {parts.join(' · ')}
      {times}
      <span className="sr-only">. {hint}</span>
    </Badge>
  );
}

export function StatusBadges({ statuses, max = 2 }: { statuses: string[]; max?: number }) {
  const shown = statuses.slice(0, max);
  const rest = statuses.length - shown.length;
  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      {shown.map((s) => <StatusBadge key={s} status={s} />)}
      {rest > 0 && <Badge tone="neutral" icon={false}>+{rest}</Badge>}
    </span>
  );
}

