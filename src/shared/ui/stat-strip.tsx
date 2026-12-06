import { cn } from '../lib/cn';
import { Skeleton } from './feedback';

export interface Stat {
  key: string;
  label: string;
  value: React.ReactNode;
  /** semantic colour of the value; always paired with `icon` or words, never colour alone */
  tone?: 'default' | 'danger' | 'warning' | 'info' | 'notice';
  icon?: React.ReactNode;
  hint?: React.ReactNode;
  onClick?: () => void;
  active?: boolean;
}

const TONE = { default: 'text-fg', danger: 'text-st-overdue', warning: 'text-warning', notice: 'text-info', info: 'text-st-promised' } as const;

/** One card with a few totals side by side (Howlader collections summary look). A stat with `onClick` filters the list. */
export function StatStrip({ stats, loading, label }: { stats: Stat[]; loading?: boolean; label: string }) {
  return (
    <section aria-label={label} className="mb-4 grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-line bg-line shadow-e1 sm:grid-cols-3 lg:grid-flow-col lg:auto-cols-fr max-sm:[&>*:last-child:nth-child(odd)]:col-span-2">
      {stats.map((s) => {
        const body = (
          <>
            <span className="flex items-center gap-1.5 text-xs font-medium text-fg-tertiary">{s.icon}{s.label}</span>
            {loading ? <Skeleton className="mt-2 h-7 w-24" /> : <span className={cn('tabular mt-1 block text-xl font-semibold tracking-tight sm:text-2xl', TONE[s.tone ?? 'default'])} data-testid={`stat-${s.key}`}>{s.value}</span>}
            {s.hint && !loading && <span className="mt-0.5 block text-xs text-fg-tertiary">{s.hint}</span>}
          </>
        );
        const cls = cn('block min-h-[84px] bg-surface px-4 py-3 text-start', s.active && 'bg-primary-subtle');
        return s.onClick ? (
          <button key={s.key} type="button" onClick={s.onClick} aria-pressed={s.active} className={cn(cls, 'hover:bg-surface-hover')}>{body}</button>
        ) : (
          <div key={s.key} className={cls}>{body}</div>
        );
      })}
    </section>
  );
}
