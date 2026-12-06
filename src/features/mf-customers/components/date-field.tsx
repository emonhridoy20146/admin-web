'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { cn } from '@/shared/lib/cn';
import { formatDate, formatNumber, toBnDigits, getFormatPrefs } from '@/shared/lib/format';
import { todayDhaka } from '@/shared/lib/time';
import { Popover, PopoverContent, PopoverTrigger } from '@/shared/ui/primitives';

const pad = (n: number) => String(n).padStart(2, '0');
const iso = (y: number, m: number, d: number) => `${y}-${pad(m + 1)}-${pad(d)}`;
const parts = (s: string): [number, number, number] => [Number(s.slice(0, 4)), Number(s.slice(5, 7)) - 1, Number(s.slice(8, 10))];
const shift = (s: string, days: number) => { const [y, m, d] = parts(s); return new Date(Date.UTC(y, m, d + days)).toISOString().slice(0, 10); };

/**
 * A date field for the Bangla UI instead of the browser's mm/dd/yyyy box: a button that shows the date as "৫ ডিসে ২০২৬" and opens a
 * month calendar (week starts Saturday, month and year selects, Today / Clear). Keyboard: arrows move by day/week, PageUp/PageDown by month,
 * Enter picks, Esc closes. Values are ISO `YYYY-MM-DD`; `min`/`max` grey out the days outside.
 */
export function DateField({ id, name, label, value, onChange, onBlur, min, max, placeholder, invalid, describedBy, required }: { id: string; label: string; name?: string; value: string; onChange: (v: string) => void; onBlur?: () => void; min?: string; max?: string; placeholder: string; invalid?: boolean; describedBy?: string; required?: boolean }) {
  const { t } = useTranslation('mf-customers');
  const today = todayDhaka();
  const [open, setOpen] = useState(false);
  const [focus, setFocus] = useState(value || today);
  const grid = useRef<HTMLDivElement>(null);
  useEffect(() => { if (open) setFocus(value || (max && today > max ? max : min && today < min ? min : today)); }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (open) requestAnimationFrame(() => grid.current?.querySelector<HTMLButtonElement>('button[data-focus="true"]')?.focus()); }, [open, focus]);
  const [fy, fm] = parts(focus);
  const locale = getFormatPrefs().locale === 'bn' ? 'bn-BD' : 'en-US';
  const num = (n: number) => (getFormatPrefs().bnDigits ? toBnDigits(String(n)) : String(n));
  const months = useMemo(() => Array.from({ length: 12 }, (_, i) => new Intl.DateTimeFormat(locale, { month: 'long', timeZone: 'UTC' }).format(new Date(Date.UTC(2026, i, 1)))), [locale]);
  const week = useMemo(() => [6, 0, 1, 2, 3, 4, 5].map((d) => new Intl.DateTimeFormat(locale, { weekday: 'short', timeZone: 'UTC' }).format(new Date(Date.UTC(2026, 0, 4 + d)))), [locale]); // 4 Jan 2026 is a Sunday
  const first = new Date(Date.UTC(fy, fm, 1)).getUTCDay();
  const lead = (first + 1) % 7; // Saturday-first
  const dim = new Date(Date.UTC(fy, fm + 1, 0)).getUTCDate();
  const cells = Array.from({ length: Math.ceil((lead + dim) / 7) * 7 }, (_, i) => (i < lead || i >= lead + dim ? null : iso(fy, fm, i - lead + 1)));
  const out = (d: string) => (!!min && d < min) || (!!max && d > max);
  const move = (to: string) => { if (!out(to)) setFocus(to); };
  const onKey = (e: React.KeyboardEvent) => {
    const k = e.key;
    const m: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
    if (k in m) { e.preventDefault(); move(shift(focus, m[k]!)); }
    else if (k === 'PageUp' || k === 'PageDown') { e.preventDefault(); const d = new Date(Date.UTC(fy, fm + (k === 'PageUp' ? -1 : 1), Math.min(parts(focus)[2], 28))); move(d.toISOString().slice(0, 10)); }
    else if (k === 'Home') { e.preventDefault(); move(shift(focus, -((lead + parts(focus)[2] - 1) % 7))); }
    else if (k === 'End') { e.preventDefault(); move(shift(focus, 6 - ((lead + parts(focus)[2] - 1) % 7))); }
  };
  const years = Array.from({ length: 12 }, (_, i) => new Date().getUTCFullYear() - 8 + i + (max ? 0 : 3));
  if (!years.includes(fy)) years.push(fy);
  years.sort((a, b) => a - b);
  const pick = (d: string) => { onChange(d); setOpen(false); };
  const nav = 'grid size-9 place-items-center rounded-sm text-fg-secondary hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 [@media(pointer:coarse)]:size-11';
  const sel = 'h-9 rounded-sm border border-line-strong bg-surface px-2 text-sm text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40';
  return (
    <Popover open={open} onOpenChange={(o) => { setOpen(o); if (!o) onBlur?.(); }}>
      <PopoverTrigger asChild>
        <button id={id} name={name} aria-label={`${label}: ${value ? formatDate(value) : placeholder}`} type="button" aria-haspopup="dialog" aria-expanded={open} data-invalid={invalid || undefined} aria-describedby={describedBy}
          className="flex h-10 w-full items-center justify-between gap-2 rounded-sm border border-line-strong bg-surface px-3 text-start text-base text-fg shadow-e1 transition-[border-color,box-shadow] duration-[var(--dur-fast)] hover:border-fg-disabled focus-visible:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/25 data-[invalid=true]:border-danger [@media(pointer:coarse)]:h-11">
          <span className={cn('truncate', !value && 'text-fg-tertiary')}>{value ? formatDate(value) : placeholder}</span>
          <CalendarDays className="size-4 shrink-0 text-fg-tertiary" aria-hidden />
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-[min(20rem,calc(100vw-2rem))] p-3" aria-label={t('wiz.date.pick')}>
        <div className="mb-2 flex items-center gap-1">
          <button type="button" className={nav} aria-label={t('wiz.date.prev')} onClick={() => setFocus(shift(iso(fy, fm, 1), -1).slice(0, 8) + '01')}><ChevronLeft className="size-4 rtl:rotate-180" aria-hidden /></button>
          <select aria-label={t('wiz.date.month')} className={cn(sel, 'min-w-0 flex-1')} value={fm} onChange={(e) => setFocus(iso(fy, Number(e.target.value), 1))}>{months.map((n, i) => <option key={n} value={i}>{n}</option>)}</select>
          <select aria-label={t('wiz.date.year')} className={sel} value={fy} onChange={(e) => setFocus(iso(Number(e.target.value), fm, 1))}>{years.map((y) => <option key={y} value={y}>{num(y)}</option>)}</select>
          <button type="button" className={nav} aria-label={t('wiz.date.next')} onClick={() => setFocus(iso(fy, fm + 1, 1).length === 10 ? new Date(Date.UTC(fy, fm + 1, 1)).toISOString().slice(0, 10) : focus)}><ChevronRight className="size-4 rtl:rotate-180" aria-hidden /></button>
        </div>
        <div ref={grid} role="grid" aria-label={`${months[fm]} ${num(fy)}`} onKeyDown={onKey}>
          <div role="row" className="grid grid-cols-7 text-center text-xs text-fg-tertiary">{week.map((w) => <span key={w} role="columnheader" className="py-1">{w}</span>)}</div>
          {Array.from({ length: cells.length / 7 }, (_, r) => (
            <div key={r} role="row" className="grid grid-cols-7">
              {cells.slice(r * 7, r * 7 + 7).map((d, c) => d ? (
                <button key={d} type="button" role="gridcell" data-focus={d === focus} tabIndex={d === focus ? 0 : -1} disabled={out(d)} aria-selected={d === value} aria-current={d === today ? 'date' : undefined} aria-label={formatDate(d)} onClick={() => pick(d)}
                  className={cn('mx-auto grid size-9 place-items-center rounded-full text-sm tabular focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 [@media(pointer:coarse)]:size-11', d === value ? 'bg-primary font-semibold text-primary-fg' : d === today ? 'border border-primary font-semibold text-primary' : 'text-fg hover:bg-surface-hover', out(d) && 'text-fg-disabled opacity-50 hover:bg-transparent')}>
                  {formatNumber(Number(d.slice(8)), { decimals: 0 }).replace(/,/g, '')}
                </button>
              ) : <span key={`${r}-${c}`} role="gridcell" aria-hidden />)}
            </div>
          ))}
        </div>
        <div className="mt-2 flex items-center justify-between border-t border-line pt-2">
          <button type="button" disabled={out(today)} onClick={() => pick(today)} className="min-h-9 rounded-sm px-2 text-sm font-medium text-primary hover:bg-primary-subtle disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40">{t('wiz.date.today')}</button>
          {value && !required ? <button type="button" onClick={() => pick('')} className="min-h-9 rounded-sm px-2 text-sm text-fg-secondary hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40">{t('wiz.date.clear')}</button> : null}
        </div>
      </PopoverContent>
    </Popover>
  );
}
