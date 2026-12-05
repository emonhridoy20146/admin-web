'use client';
import type { LucideIcon } from 'lucide-react';
import { cn } from '@/shared/lib/cn';
import { Skeleton } from '@/shared/ui/feedback';

type TileTone = 'default' | 'danger' | 'success' | 'info' | 'warning';
const chip: Record<TileTone, string> = {
  default: 'bg-primary-subtle text-primary-subtle-fg',
  danger: 'bg-danger-bg text-danger',
  success: 'bg-st-paid-bg text-st-paid',
  info: 'bg-st-promised-bg text-st-promised',
  warning: 'bg-warning-bg text-warning',
};

/**
 * One number of a page's summary strip. With `onClick` it is a filter shortcut (the number and the list agree).
 * The tone is the meaning of the number (red = needs action, green = good); the label and icon say it too.
 */
export function StatTile({ label, value, hint, icon: Icon, tone = 'default', onClick, active, loading, testId }: {
  label: string; value: React.ReactNode; hint?: React.ReactNode; icon: LucideIcon; tone?: TileTone; onClick?: () => void; active?: boolean; loading?: boolean; testId?: string;
}) {
  const body = (
    <>
      <span className="flex items-center gap-2 text-sm text-fg-secondary">
        <span className={cn('grid size-7 shrink-0 place-items-center rounded-sm', chip[tone])}><Icon className="size-4" aria-hidden /></span>
        <span className="truncate font-medium">{label}</span>
      </span>
      {loading ? <Skeleton className="mt-2 h-7 w-20" /> : <span className="tabular mt-1.5 block text-2xl font-semibold text-fg">{value}</span>}
      {hint && !loading && <span className="mt-0.5 block truncate text-xs text-fg-tertiary">{hint}</span>}
    </>
  );
  const cls = cn('block min-w-0 rounded-md border bg-surface p-3.5 text-start shadow-e1', active ? 'border-primary/50 ring-2 ring-primary/15' : 'border-line');
  return onClick
    ? <button type="button" onClick={onClick} aria-pressed={active} data-testid={testId} className={cn(cls, 'transition-colors hover:border-line-strong hover:bg-surface-hover [@media(pointer:coarse)]:min-h-12')}>{body}</button>
    : <div data-testid={testId} className={cls}>{body}</div>;
}

/** The strip: 2 columns on a phone, 4 from tablet up. */
export function StatStrip({ children, label }: { children: React.ReactNode; label: string }) {
  return <section aria-label={label} className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">{children}</section>;
}
