'use client';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import { useTranslation } from 'react-i18next';
import { ArrowDownRight, ArrowUpRight, CircleCheck, type LucideIcon } from 'lucide-react';
import { cn } from '@/shared/lib/cn';
import { formatNumber, formatPercent } from '@/shared/lib/format';
import { Skeleton } from '@/shared/ui/feedback';
import { KpiCard, type KpiCardProps } from '@/shared/ui/kpi-card';

export const ColumnBars = dynamic(() => import('./charts/column-bars'), { ssr: false, loading: () => <Skeleton className="h-[240px] w-full" /> });
export const Donut = dynamic(() => import('./charts/donut'), { ssr: false, loading: () => <Skeleton className="mx-auto size-[200px] rounded-full" /> });
export const HBars = dynamic(() => import('./charts/hbars'), { ssr: false, loading: () => <Skeleton className="h-[240px] w-full" /> });

export const th = 'py-2 text-start font-semibold';
export const thEnd = 'py-2 text-end font-semibold';

/** Up or down against the comparison, in success or danger colour with an arrow and a signed percent (never colour alone). `invert`: an increase is bad. */
export function DeltaChip({ value, invert, label }: { value: number | null; invert?: boolean; label?: string }) {
  if (value == null) return null;
  const up = value >= 0;
  const good = invert ? !up : up;
  const Icon = up ? ArrowUpRight : ArrowDownRight;
  return (
    <span className={cn('inline-flex items-center gap-1 rounded-xs px-1.5 py-0.5 text-xs font-semibold', good ? 'bg-success-bg text-success' : 'bg-danger-bg text-danger')}>
      <Icon className="size-3.5" aria-hidden />
      {(up ? '+' : '') + formatPercent(value)}
      {label && <span className="font-normal text-fg-secondary">{label}</span>}
    </span>
  );
}

export interface LegendRow { key: string; label: string; value: number; share?: number; token: string; href?: string; valueText?: string }

/** Legend with text: swatch, name, count and share; each row opens the list it is counted from. */
export function LegendList({ rows, className }: { rows: LegendRow[]; className?: string }) {
  return (
    <ul className={cn('space-y-0.5', className)}>
      {rows.map((r) => {
        const inner = (
          <>
            <span className="size-2.5 shrink-0 rounded-xs" style={{ background: `var(${r.token})` }} aria-hidden />
            <span className="min-w-0 flex-1 truncate text-fg">{r.label}</span>
            <span className="tabular font-medium text-fg">{r.valueText ?? formatNumber(r.value)}</span>
            {r.share != null && <span className="tabular w-11 text-end text-xs text-fg-tertiary">{formatPercent(r.share)}</span>}
          </>
        );
        return (
          <li key={r.key}>
            {r.href ? (
              <Link href={r.href} className="flex min-h-9 items-center gap-2.5 rounded-sm px-1 text-sm hover:bg-surface-hover">{inner}</Link>
            ) : (
              <div className="flex min-h-9 items-center gap-2.5 px-1 text-sm">{inner}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** One 100% bar of segments (attendance, promise outcomes). The text lives in the legend and the aria label. */
export function ShareBar({ rows, label }: { rows: LegendRow[]; label: string }) {
  const total = rows.reduce((s, r) => s + r.value, 0);
  return (
    <div className="flex h-5 gap-0.5 overflow-hidden rounded-sm bg-surface-hover" role="img" aria-label={label}>
      {rows.filter((r) => r.value > 0).map((r) => (
        <span key={r.key} title={`${r.label}: ${formatNumber(r.value)}`} className="h-full first:rounded-s-sm last:rounded-e-sm" style={{ width: `${(r.value / total) * 100}%`, background: `var(${r.token})` }} />
      ))}
    </div>
  );
}

/** A "nothing here" line with a check icon. */
export function AllClear({ text }: { text: string }) {
  return (
    <p className="flex items-center gap-2 rounded-sm bg-success-bg px-3 py-2 text-sm text-success">
      <CircleCheck className="size-4 shrink-0" aria-hidden />
      {text}
    </p>
  );
}

/** Count that needs somebody to act: warning colour and icon when above zero, quiet when zero. */
/** KPI card that degrades by itself: when its query failed it shows a dash and "could not load", not a wrong zero. */
export function Kpi({ error, ...p }: KpiCardProps & { error?: unknown }) {
  const t = useT();
  if (!error) return <KpiCard {...p} />;
  return <KpiCard {...p} loading={false} value="—" sub={t('dashboard.loadFailed')} delta={undefined} deltaLabel={undefined} trend={undefined} progress={null} footer={undefined} tone="default" />;
}

export function ActionStat({ icon: Icon, label, count, href, hint, error }: { icon: LucideIcon; label: string; count: number | undefined; href: string; hint?: string; error?: unknown }) {
  const hot = !error && (count ?? 0) > 0;
  return (
    <Link href={href} className={cn('group flex min-h-[72px] items-center gap-3 rounded-md border px-3 py-2.5 transition-colors hover:bg-surface-hover', hot ? 'border-warning/40 bg-warning-bg/50' : 'border-line bg-surface')}>
      <span className={cn('grid size-10 shrink-0 place-items-center rounded-md', hot ? 'bg-warning-bg text-warning' : 'bg-surface-hover text-fg-tertiary')}><Icon className="size-5" aria-hidden /></span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm text-fg-secondary">{label}</span>
        {hint && <span className="block truncate text-xs text-fg-tertiary">{hint}</span>}
      </span>
      {error ? <span className="tabular text-2xl font-semibold text-fg-tertiary" title="!">—</span> : count == null ? <Skeleton className="h-7 w-8" /> : <span className={cn('tabular text-2xl font-semibold', hot ? 'text-warning' : 'text-fg')}>{formatNumber(count)}</span>}
    </Link>
  );
}

export function useT() {
  return useTranslation('mf-reports').t;
}
