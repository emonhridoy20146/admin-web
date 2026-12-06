'use client';
import { forwardRef, useEffect, useId, useRef, useState } from 'react';
import { Check, ChevronDown, Pencil, type LucideIcon } from 'lucide-react';
import { cn } from '@/shared/lib/cn';
import { Input } from '@/shared/ui/form';
import { toneClass, toneIcon, type Tone } from '@/shared/ui/status';

/** The shared Input with a fixed prefix ("+88", "৳") or suffix inside the box; the affix is read to screen readers as part of the label via `affixLabel`. */
export const AffixInput = forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement> & { prefix?: string; suffix?: string }>(function AffixInput({ prefix, suffix, className, ...p }, ref) {
  return (
    <span className="relative block">
      {prefix ? <span aria-hidden className="pointer-events-none absolute inset-y-0 start-0 flex w-12 items-center justify-center border-e border-line text-sm font-medium text-fg-secondary tabular">{prefix}</span> : null}
      <Input ref={ref} className={cn(prefix && 'ps-14', suffix && 'pe-12', className)} {...p} />
      {suffix ? <span aria-hidden className="pointer-events-none absolute inset-y-0 end-0 flex w-11 items-center justify-center text-sm text-fg-tertiary">{suffix}</span> : null}
    </span>
  );
});

export interface Opt { value: string; label: string; hint?: string }
/**
 * Select-only combobox (WAI-ARIA): a button that shows the chosen option or the placeholder, a listbox that opens on click.
 * Arrow keys, Home/End, Enter/Space, Escape and type-ahead on the first letter; a native control would not let us show the
 * branch code and name in two weights, and the placeholder row is a real, non-selectable first row.
 */
export function Combobox({ id, name, value, options, placeholder, onChange, invalid, describedBy, listLabel }: { id: string; name?: string; value: string; options: Opt[]; placeholder: string; onChange: (v: string) => void; invalid?: boolean; describedBy?: string; listLabel: string }) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const list = useId();
  const cur = options.find((o) => o.value === value);
  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', away);
    return () => document.removeEventListener('mousedown', away);
  }, [open]);
  const show = () => { setActive(Math.max(0, options.findIndex((o) => o.value === value))); setOpen(true); };
  const pick = (i: number) => { const o = options[i]; if (o) onChange(o.value); setOpen(false); btn.current?.focus(); };
  const onKey = (e: React.KeyboardEvent) => {
    if (!open) {
      if (['ArrowDown', 'ArrowUp', ' '].includes(e.key)) { e.preventDefault(); show(); }
      else if (e.key === 'Enter') { e.preventDefault(); show(); } // Enter opens the list instead of submitting the step
      return;
    }
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => Math.min(options.length - 1, a + 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(0, a - 1)); }
    else if (e.key === 'Home') { e.preventDefault(); setActive(0); }
    else if (e.key === 'End') { e.preventDefault(); setActive(options.length - 1); }
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(active); }
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setOpen(false); }
    else if (e.key === 'Tab') setOpen(false);
    else if (e.key.length === 1) { const i = options.findIndex((o) => o.label.toLowerCase().startsWith(e.key.toLowerCase())); if (i >= 0) setActive(i); }
  };
  return (
    <div ref={root} className="relative">
      <button
        ref={btn}
        id={id}
        name={name}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? list : undefined}
        aria-activedescendant={open ? `${list}-${active}` : undefined}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        onClick={() => (open ? setOpen(false) : show())}
        onKeyDown={onKey}
        className="flex h-10 w-full items-center justify-between gap-2 rounded-sm border border-line-strong bg-surface px-3 text-start text-base text-fg shadow-e1 transition-[border-color,box-shadow] duration-[var(--dur-fast)] hover:border-fg-disabled focus-visible:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/25 aria-[invalid=true]:border-danger [@media(pointer:coarse)]:h-11"
      >
        {cur ? <span className="min-w-0 truncate"><span className="tabular font-mono text-sm text-fg-tertiary">{cur.hint}</span> <span className="ms-1.5 font-medium">{cur.label}</span></span> : <span className="truncate text-fg-tertiary">{placeholder}</span>}
        <ChevronDown className={cn('size-4 shrink-0 text-fg-tertiary transition-transform', open && 'rotate-180')} aria-hidden />
      </button>
      {open ? (
        <ul id={list} role="listbox" aria-label={listLabel} className="absolute inset-x-0 top-full z-30 mt-1 max-h-72 overflow-auto rounded-md border border-line bg-surface-raised py-1 shadow-e3">
          {options.map((o, i) => (
            <li
              key={o.value}
              id={`${list}-${i}`}
              role="option"
              aria-selected={o.value === value}
              onMouseEnter={() => setActive(i)}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => pick(i)}
              className={cn('flex min-h-11 cursor-pointer items-center gap-2 px-3 text-base', i === active && 'bg-surface-hover', o.value === value && 'font-medium')}
            >
              {o.hint ? <span className="tabular font-mono text-sm text-fg-tertiary">{o.hint}</span> : null}
              <span className="min-w-0 flex-1 truncate">{o.label}</span>
              {o.value === value ? <Check className="size-4 text-primary" aria-hidden /> : null}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

/** A tinted notice: icon + title + body + actions; the tone says what kind of thing it is, the icon and words say it too. */
export function Notice({ tone, title, children, actions, role, className, tabIndex, noticeRef }: { tone: Tone; title: React.ReactNode; children?: React.ReactNode; actions?: React.ReactNode; role?: 'alert' | 'status'; className?: string; tabIndex?: number; noticeRef?: React.Ref<HTMLDivElement> }) {
  const Icon = toneIcon[tone];
  return (
    <div ref={noticeRef} tabIndex={tabIndex} role={role} className={cn('flex gap-3 rounded-md border border-current/20 px-4 py-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40', toneClass[tone], className)}>
      <Icon className="mt-0.5 size-4 shrink-0" aria-hidden />
      <div className="min-w-0 flex-1 space-y-1">
        <p className="font-semibold">{title}</p>
        {children ? <div className="text-fg">{children}</div> : null}
        {actions ? <div className="flex flex-wrap gap-2 pt-1.5">{actions}</div> : null}
      </div>
    </div>
  );
}

/** A form section: icon tile + heading + hint, then the fields in a responsive grid. */
export function FormCard({ icon: Icon, title, hint, children, className }: { icon: LucideIcon; title: string; hint?: string; children: React.ReactNode; className?: string }) {
  return (
    <section className={cn('rounded-md border border-line bg-surface shadow-e1', className)}>
      <header className="flex items-start gap-3 border-b border-line px-4 py-3 sm:px-5">
        <span className="grid size-9 shrink-0 place-items-center rounded-md bg-primary-subtle text-primary-subtle-fg"><Icon className="size-5" aria-hidden /></span>
        <div className="min-w-0">
          <h2 className="text-md font-semibold text-fg">{title}</h2>
          {hint ? <p className="text-sm text-fg-tertiary">{hint}</p> : null}
        </div>
      </header>
      <div className="grid grid-cols-1 gap-x-5 gap-y-4 p-4 sm:grid-cols-2 sm:p-5">{children}</div>
    </section>
  );
}

/** Horizontal stepper from sm up (numbered circles, check when done, connecting line), compact "step n of 5" + progress bar below. */
export function Stepper({ steps, current, reached, label, onGo, stepWord }: { steps: { key: string; label: string; done: boolean }[]; current: number; reached: number; label: string; onGo: (i: number) => void; stepWord: string }) {
  return (
    <nav aria-label={label} className="rounded-md border border-line bg-surface px-4 py-3 shadow-e1 sm:px-5 sm:py-4">
      <p className="flex items-baseline justify-between text-sm sm:hidden"><span className="font-semibold text-fg">{steps[current]?.label}</span><span className="tabular text-fg-tertiary">{stepWord}</span></p>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-surface-hover sm:hidden" role="presentation"><div className="h-full rounded-full bg-primary transition-[width] duration-[var(--dur-base)]" style={{ width: `${((current + 1) / steps.length) * 100}%` }} /></div>
      <ol className="hidden items-start sm:flex">
        {steps.map((s, i) => {
          const isCur = i === current;
          const can = i <= reached && !isCur;
          const inner = (
            <>
              <span className={cn('grid size-8 shrink-0 place-items-center rounded-full border-2 text-sm font-semibold tabular transition-colors', isCur ? 'border-primary bg-primary text-primary-fg' : s.done ? 'border-success bg-success-bg text-success' : 'border-line-strong bg-surface text-fg-tertiary')}>
                {s.done && !isCur ? <Check className="size-4" aria-hidden strokeWidth={3} /> : i + 1}
              </span>
              <span className={cn('mt-1.5 block text-sm', isCur ? 'font-semibold text-fg' : s.done ? 'font-medium text-fg-secondary' : 'text-fg-tertiary')}>{s.label}</span>
            </>
          );
          return (
            <li key={s.key} aria-current={isCur ? 'step' : undefined} className="relative flex-1 last:flex-none [&:not(:last-child)]:pe-2">
              <div className="flex items-center gap-2">
                {can ? (
                  <button type="button" onClick={() => onGo(i)} className="flex min-h-11 flex-col items-start rounded-sm text-start focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40">{inner}</button>
                ) : (
                  <div className="flex min-h-11 flex-col items-start">{inner}</div>
                )}
                {i < steps.length - 1 ? <span aria-hidden className={cn('mb-6 h-0.5 min-w-6 flex-1 rounded-full', s.done ? 'bg-success' : 'bg-line')} /> : null}
              </div>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

/** A group of the review: heading, "Edit" link that jumps back to its step, a label/value list. */
export function ReviewGroup({ icon: Icon, title, editLabel, onEdit, children }: { icon: LucideIcon; title: string; editLabel: string; onEdit?: () => void; children: React.ReactNode }) {
  return (
    <section className="rounded-md border border-line bg-surface shadow-e1">
      <header className="flex items-center justify-between gap-3 border-b border-line px-4 py-2.5 sm:px-5">
        <h3 className="flex items-center gap-2 text-md font-semibold text-fg"><Icon className="size-4 text-primary" aria-hidden />{title}</h3>
        {onEdit ? <button type="button" onClick={onEdit} className="inline-flex min-h-11 items-center gap-1.5 rounded-sm px-2 text-sm font-medium text-primary hover:bg-primary-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"><Pencil className="size-3.5" aria-hidden />{editLabel}<span className="sr-only"> · {title}</span></button> : null}
      </header>
      <dl className="grid grid-cols-1 gap-x-6 gap-y-3 p-4 sm:grid-cols-2 sm:p-5">{children}</dl>
    </section>
  );
}
export function Row({ label, children, full, mono, none = '—' }: { label: string; children: React.ReactNode; full?: boolean; mono?: boolean; none?: string }) {
  return (
    <div className={cn('min-w-0', full && 'sm:col-span-2')}>
      <dt className="text-sm text-fg-tertiary">{label}</dt>
      <dd className={cn('mt-0.5 break-words text-base text-fg', mono && 'tabular font-mono')}>{children || <span className="font-sans text-fg-tertiary">{none}</span>}</dd>
    </div>
  );
}
