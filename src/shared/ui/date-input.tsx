'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { cn } from '../lib/cn';
import { formatDate, formatNumber, getFormatPrefs, toBnDigits } from '../lib/format';
import { todayDhaka } from '../lib/time';
import { Input } from './form';
import { Popover, PopoverContent, PopoverTrigger } from './primitives';

const pad = (n: number) => String(n).padStart(2, '0');
const iso = (y: number, m: number, d: number) => `${y}-${pad(m + 1)}-${pad(d)}`;
const parts = (s: string): [number, number, number] => [Number(s.slice(0, 4)), Number(s.slice(5, 7)) - 1, Number(s.slice(8, 10))];
const shift = (s: string, days: number) => { const [y, m, d] = parts(s); return new Date(Date.UTC(y, m, d + days)).toISOString().slice(0, 10); };
const BN = '০১২৩৪৫৬৭৮৯';

/** ISO `YYYY-MM-DD` → `DD/MM/YYYY` (Bangla digits when the user prefers them). */
export function toDmy(value: string, bnDigits = getFormatPrefs().bnDigits): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return '';
  const s = `${value.slice(8, 10)}/${value.slice(5, 7)}/${value.slice(0, 4)}`;
  return bnDigits ? toBnDigits(s) : s;
}

/**
 * Parses what a person types into a date box: day first (`15/11/2026`, `5-1-2026`, `15.11.2026`, Bangla digits too) or ISO
 * `2026-11-15`. Returns ISO `YYYY-MM-DD`, or null when it is not a real calendar date.
 */
export function parseDmy(text: string): string | null {
  const s = text.trim().replace(/[০-৯]/g, (c) => String(BN.indexOf(c)));
  let y: number, m: number, d: number;
  let r = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s);
  if (r) [y, m, d] = [Number(r[1]), Number(r[2]), Number(r[3])];
  else if ((r = /^(\d{1,2})[/.\- ](\d{1,2})[/.\- ](\d{4})$/.exec(s))) [d, m, y] = [Number(r[1]), Number(r[2]), Number(r[3])];
  else return null;
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return null;
  return iso(y, m - 1, d);
}

type Props = {
  id?: string;
  value: string;
  /** Same shape as a native input's change event, so it drops in where `<Input type="date">` was. Empty string = cleared. */
  onChange: (e: { target: { value: string } }) => void;
  min?: string;
  max?: string;
  required?: boolean;
  autoFocus?: boolean;
  className?: string;
  'aria-label'?: string;
  'aria-describedby'?: string;
  'aria-invalid'?: boolean;
  'data-testid'?: string;
};

/**
 * Day-first date box used everywhere instead of the browser's date input (which shows mm/dd/yyyy on English browsers).
 * Type `DD/MM/YYYY` (a typed day outside min/max is passed on but marked wrong, so the form's own check can explain) or open the calendar (week starts Saturday; arrows, PageUp/PageDown, Enter, Esc). Value is ISO `YYYY-MM-DD`.
 */
export function DateInput({ id, value, onChange, min, max, required, autoFocus, className, 'aria-label': ariaLabel, 'aria-describedby': describedBy, 'aria-invalid': invalid, 'data-testid': testId }: Props) {
  const { t } = useTranslation('common');
  const today = todayDhaka();
  const [text, setText] = useState(() => toDmy(value));
  const [editing, setEditing] = useState(false);
  const [bad, setBad] = useState(false);
  useEffect(() => { if (!editing) { setText(toDmy(value)); setBad(false); } }, [value, editing]);

  const out = (d: string) => (!!min && d < min) || (!!max && d > max);
  const emit = (v: string) => onChange({ target: { value: v } });
  const type = (s: string) => {
    setText(s);
    if (!s.trim()) { setBad(false); emit(''); return; }
    const p = parseDmy(s);
    setBad(!p || out(p));
    if (p) emit(p); // out of range is still passed on (marked wrong here) so the form can say why
  };

  const [open, setOpen] = useState(false);
  const [focus, setFocus] = useState(value || today);
  const grid = useRef<HTMLDivElement>(null);
  useEffect(() => { if (open) setFocus(value || (max && today > max ? max : min && today < min ? min : today)); }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (open) requestAnimationFrame(() => grid.current?.querySelector<HTMLButtonElement>('button[data-focus="true"]')?.focus()); }, [open, focus]);
  const [fy, fm] = parts(focus);
  const locale = getFormatPrefs().locale === 'bn' ? 'bn-BD' : 'en-GB';
  const num = (n: number) => (getFormatPrefs().bnDigits ? toBnDigits(String(n)) : String(n));
  const months = useMemo(() => Array.from({ length: 12 }, (_, i) => new Intl.DateTimeFormat(locale, { month: 'long', timeZone: 'UTC' }).format(new Date(Date.UTC(2026, i, 1)))), [locale]);
  const week = useMemo(() => [6, 0, 1, 2, 3, 4, 5].map((d) => new Intl.DateTimeFormat(locale, { weekday: 'short', timeZone: 'UTC' }).format(new Date(Date.UTC(2026, 0, 4 + d)))), [locale]); // 4 Jan 2026 is a Sunday
  const lead = (new Date(Date.UTC(fy, fm, 1)).getUTCDay() + 1) % 7; // Saturday-first
  const dim = new Date(Date.UTC(fy, fm + 1, 0)).getUTCDate();
  const cells = Array.from({ length: Math.ceil((lead + dim) / 7) * 7 }, (_, i) => (i < lead || i >= lead + dim ? null : iso(fy, fm, i - lead + 1)));
  const move = (to: string) => { if (!out(to)) setFocus(to); };
  const onKey = (e: React.KeyboardEvent) => {
    const k = e.key;
    const m: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
    if (k in m) { e.preventDefault(); move(shift(focus, m[k]!)); }
    else if (k === 'PageUp' || k === 'PageDown') { e.preventDefault(); move(new Date(Date.UTC(fy, fm + (k === 'PageUp' ? -1 : 1), Math.min(parts(focus)[2], 28))).toISOString().slice(0, 10)); }
  };
  const thisYear = Number(today.slice(0, 4));
  const years = Array.from({ length: 13 }, (_, i) => thisYear - 8 + i).filter((y) => (!min || y >= Number(min.slice(0, 4))) && (!max || y <= Number(max.slice(0, 4))));
  if (!years.includes(fy)) years.push(fy);
  years.sort((a, b) => a - b);
  const pick = (d: string) => { setEditing(false); emit(d); setOpen(false); };
  const nav = 'grid size-9 place-items-center rounded-sm text-fg-secondary hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 [@media(pointer:coarse)]:size-11';
  const sel = 'h-9 rounded-sm border border-line-strong bg-surface px-2 text-sm text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40';

  return (
    <div className={cn('relative inline-flex w-full items-center', className)}>
      <Input
        id={id}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        placeholder={t('dateInput.placeholder')}
        aria-label={ariaLabel}
        aria-describedby={describedBy}
        aria-invalid={invalid || bad || undefined}
        title={value ? formatDate(value) : undefined}
        required={required}
        autoFocus={autoFocus}
        data-testid={testId}
        value={text}
        onFocus={() => setEditing(true)}
        onBlur={() => setEditing(false)}
        onChange={(e) => type(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Enter') setEditing(false); }}
        className="tabular h-full min-h-0 pe-10 [@media(pointer:coarse)]:h-full"
      />
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <button type="button" aria-label={t('dateInput.open')} aria-haspopup="dialog" aria-expanded={open} className="absolute inset-y-0 end-0 grid w-10 place-items-center rounded-e-sm text-fg-tertiary hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 [@media(pointer:coarse)]:w-11">
            <CalendarDays className="size-4" aria-hidden />
          </button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-[min(20rem,calc(100vw-2rem))] p-3" aria-label={t('dateInput.pick')}>
          <div className="mb-2 flex items-center gap-1">
            <button type="button" className={nav} aria-label={t('dateInput.prev')} onClick={() => setFocus(new Date(Date.UTC(fy, fm - 1, 1)).toISOString().slice(0, 10))}><ChevronLeft className="size-4 rtl:rotate-180" aria-hidden /></button>
            <select aria-label={t('dateInput.month')} className={cn(sel, 'min-w-0 flex-1')} value={fm} onChange={(e) => setFocus(iso(fy, Number(e.target.value), 1))}>{months.map((n, i) => <option key={n} value={i}>{n}</option>)}</select>
            <select aria-label={t('dateInput.year')} className={sel} value={fy} onChange={(e) => setFocus(iso(Number(e.target.value), fm, 1))}>{years.map((y) => <option key={y} value={y}>{num(y)}</option>)}</select>
            <button type="button" className={nav} aria-label={t('dateInput.next')} onClick={() => setFocus(new Date(Date.UTC(fy, fm + 1, 1)).toISOString().slice(0, 10))}><ChevronRight className="size-4 rtl:rotate-180" aria-hidden /></button>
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
            <button type="button" disabled={out(today)} onClick={() => pick(today)} className="min-h-9 rounded-sm px-2 text-sm font-medium text-primary hover:bg-primary-subtle disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40">{t('dateInput.today')}</button>
            {value && !required ? <button type="button" onClick={() => pick('')} className="min-h-9 rounded-sm px-2 text-sm text-fg-secondary hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40">{t('dateInput.clear')}</button> : null}
          </div>
        </PopoverContent>
      </Popover>
    </div>
  );
}
