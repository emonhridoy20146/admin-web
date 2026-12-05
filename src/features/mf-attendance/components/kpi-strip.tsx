'use client';
import type { LucideIcon } from 'lucide-react';
import { cn } from '@/shared/lib/cn';
import { toneClass, toneFg, type Tone } from '@/shared/ui/status';

export interface Kpi { id: string; icon: LucideIcon; label: string; value: string; sub?: string; tone?: Tone; /** colour the number (only when there is something to look at) */ hot?: boolean }

/** The summary strip above a list: a tinted icon (colour + symbol + label together), the big number, one line of context. A <dl>, so a screen reader gets label + value pairs. */
export function KpiStrip({ items, label, loading }: { items: Kpi[]; label: string; loading?: boolean }) {
  return (
    <dl aria-label={label} data-testid="att-kpis" className={cn('mb-4 grid grid-cols-2 gap-px overflow-hidden rounded-md border border-line bg-line shadow-e1 sm:grid-cols-3 lg:grid-cols-6 [&>*]:bg-surface', loading && 'opacity-60')}>
      {items.map((k) => (
        <div key={k.id} className="px-4 py-3.5" data-testid={`kpi-${k.id}`}>
          <dt className="flex items-center gap-2 text-xs font-medium text-fg-secondary">
            <span className={cn('grid size-7 shrink-0 place-items-center rounded-full', toneClass[k.tone ?? 'neutral'])}><k.icon className="size-4" aria-hidden /></span>
            {k.label}
          </dt>
          <dd className="mt-1.5">
            <span className={cn('tabular block text-2xl leading-8 font-semibold', k.hot ? toneFg[k.tone ?? 'neutral'] : 'text-fg')}>{k.value}</span>
            {k.sub ? <span className="block text-xs text-fg-tertiary">{k.sub}</span> : null}
          </dd>
        </div>
      ))}
    </dl>
  );
}
