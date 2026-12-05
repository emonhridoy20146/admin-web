'use client';
import { useTranslation } from 'react-i18next';
import { cn } from '@/shared/lib/cn';
import { PinIcon, type PinLook } from '@/shared/map/pin-icon';

/** Member pay state as the map shows it: pin glyph + words on the state's own tint (never colour alone). Tokens only. */
export const PAY_STATE = {
  bad: { cls: 'bg-ps-bad-bg text-ps-bad', css: 'bad', glyph: 'alert' },
  missedMany: { cls: 'bg-ps-missed-many-bg text-ps-missed-many', css: 'missed-many', glyph: 'alert' },
  missedOne: { cls: 'bg-ps-missed-one-bg text-ps-missed-one', css: 'missed-one', glyph: 'dot' },
  dueToday: { cls: 'bg-ps-due-today-bg text-ps-due-today', css: 'due-today', glyph: 'dot' },
  onTrack: { cls: 'bg-ps-on-track-bg text-ps-on-track', css: 'on-track', glyph: 'check' },
  paidOff: { cls: 'bg-ps-paid-off-bg text-ps-paid-off', css: 'paid-off', glyph: 'check' },
} as const;

export function payLookOf(state: string): PinLook {
  const s = PAY_STATE[state as keyof typeof PAY_STATE] ?? PAY_STATE.paidOff;
  return { fill: `--ps-${s.css}-pin`, edge: `--ps-${s.css}-fg`, glyph: s.glyph };
}

export function PayPinBadge({ state, className }: { state: string; className?: string }) {
  const { t } = useTranslation('mf-customers');
  const s = PAY_STATE[state as keyof typeof PAY_STATE] ?? PAY_STATE.paidOff;
  return (
    <span data-testid={`mf-pay-${state}`} className={cn('inline-flex h-6 items-center gap-1 rounded-xs px-1.5 text-sm font-medium whitespace-nowrap', s.cls, className)}>
      <PinIcon look={payLookOf(state)} size={16} className="-ms-0.5 shrink-0" />
      {t(`pay.${state}`, { defaultValue: state })}
    </span>
  );
}
