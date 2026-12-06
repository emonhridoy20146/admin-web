'use client';
import { useTranslation } from 'react-i18next';
import { ChevronDown, Users } from 'lucide-react';
import { cn } from '@/shared/lib/cn';
import { formatNumber, pickText } from '@/shared/lib/format';
import { Checkbox, Popover, PopoverContent, PopoverTrigger } from '@/shared/ui/primitives';
import type { SamityOption } from '../api/samity';

/** URL value for "members without a samity" (the API takes `none` in the same comma list). */
export const NO_SAMITY = 'none';

/**
 * Samity filter: several samities at once, plus "No samity". The list is the one of the chosen branch (all branches in scope when none is chosen).
 * A chosen value that is not in the list any more (another branch was picked) stays counted until the person clears it.
 */
export function SamityFilter({ options, selected, onChange }: { options: SamityOption[]; selected: string[]; onChange: (next: string[]) => void }) {
  const { t } = useTranslation('mf-customers');
  const toggle = (v: string) => onChange(selected.includes(v) ? selected.filter((x) => x !== v) : [...selected, v]);
  const rows = [{ value: NO_SAMITY, code: '', label: t('samity.noSamityOpt') }, ...options.map((s) => ({ value: s.id, code: s.code, label: pickText(s.name) }))];
  const one = selected.length === 1 ? rows.find((r) => r.value === selected[0]) : null;
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          data-testid="samity-filter"
          aria-label={t('samity.filter')}
          className={cn('inline-flex h-10 items-center gap-2 rounded-sm border bg-surface px-3 text-base shadow-e1 hover:border-fg-disabled focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/25 [@media(pointer:coarse)]:h-11', selected.length ? 'border-primary/40 text-primary-subtle-fg' : 'border-line-strong text-fg')}
        >
          <Users className="size-4 text-fg-tertiary" aria-hidden />
          <span className="truncate">{one ? `${one.code ? `${one.code} · ` : ''}${one.label}` : selected.length ? t('samity.filterN', { n: formatNumber(selected.length) }) : t('samity.allSamities')}</span>
          <ChevronDown className="size-4 text-fg-tertiary" aria-hidden />
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-72 max-w-[calc(100vw-2rem)] p-1">
        <ul role="group" aria-label={t('samity.filter')} className="max-h-72 overflow-auto">
          {rows.map((r) => {
            const on = selected.includes(r.value);
            return (
              <li key={r.value}>
                <label className="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-sm px-2.5 text-base hover:bg-surface-hover">
                  <Checkbox checked={on} onCheckedChange={() => toggle(r.value)} data-testid={`samity-opt-${r.value}`} aria-label={r.code ? `${r.code} · ${r.label}` : r.label} />
                  {r.code ? <span className="tabular font-mono text-sm text-fg-tertiary">{r.code}</span> : null}
                  <span className="min-w-0 flex-1 truncate">{r.label}</span>
                </label>
              </li>
            );
          })}
          {options.length === 0 ? <li className="px-2.5 py-2 text-sm text-fg-tertiary">{t('samity.noneInScope')}</li> : null}
        </ul>
        {selected.length ? (
          <button type="button" onClick={() => onChange([])} className="mt-1 flex min-h-11 w-full items-center rounded-sm border-t border-line px-2.5 text-sm font-medium text-primary hover:bg-surface-hover">{t('samity.clear')}</button>
        ) : null}
      </PopoverContent>
    </Popover>
  );
}
