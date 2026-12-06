'use client';
import { useTranslation } from 'react-i18next';
import { X } from 'lucide-react';
import { cn } from '@/shared/lib/cn';
import { formatNumber } from '@/shared/lib/format';
import { PinIcon } from '@/shared/map/pin-icon';
import { MF_PAY_STATES, PS_CLASS, isMfPay, payLook, type MfPay } from '../model/pay';

/** Pay state = colour + pin glyph + words (never colour alone), the same pin as on the member map. */
export function PayStateBadge({ state, className }: { state: string; className?: string }) {
  const { t } = useTranslation('mf-customers');
  if (!isMfPay(state)) return <span className="text-xs text-fg-tertiary">{state}</span>;
  return (
    <span data-testid={`mf-pay-${state}`} className={cn('inline-flex h-[22px] items-center gap-1 rounded-xs px-1.5 text-xs font-medium whitespace-nowrap', PS_CLASS[state].badge, className)}>
      <PinIcon look={payLook(state)} size={15} className="-ms-0.5 shrink-0" />
      {t(`pay.${state}`)}
    </span>
  );
}

/** The legend that is also the colour filter: press a state to see only those members (several can be on), with counts. */
export function PayFilter({ selected, counts, onToggle, onClear }: { selected: MfPay[]; counts: Record<string, number> | null; onToggle: (s: MfPay) => void; onClear: () => void }) {
  const { t } = useTranslation('mf-customers');
  return (
    <div role="group" aria-label={t('list.payLegend')} className="scrollbar-thin -mx-4 flex items-center gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">
      <span className="shrink-0 text-xs font-semibold text-fg-tertiary">{t('list.payLegend')}</span>
      {MF_PAY_STATES.map((s) => {
        const on = selected.includes(s);
        const n = counts?.[s];
        return (
          <button
            key={s}
            type="button"
            aria-pressed={on}
            onClick={() => onToggle(s)}
            data-testid={`pay-chip-${s}`}
            className={cn(
              'inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-2.5 text-sm font-medium [@media(pointer:coarse)]:h-11',
              on ? cn('border-current', PS_CLASS[s].badge) : 'border-line bg-surface text-fg-secondary hover:border-line-strong hover:text-fg',
            )}
          >
            <PinIcon look={payLook(s)} size={18} />
            {t(`pay.${s}`)}
            {n != null && <span className="tabular rounded-full bg-surface-hover px-1.5 text-xs text-fg-secondary">{formatNumber(n)}</span>}
          </button>
        );
      })}
      {selected.length > 0 && (
        <button type="button" onClick={onClear} className="inline-flex h-9 shrink-0 items-center gap-1 rounded-full px-2.5 text-sm font-medium text-primary hover:bg-surface-hover [@media(pointer:coarse)]:h-11">
          <X className="size-3.5" aria-hidden />
          {t('list.allStates')}
        </button>
      )}
    </div>
  );
}
