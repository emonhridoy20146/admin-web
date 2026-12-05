import type { PinGlyph, PinLook } from '@/shared/map/pin-icon';

/**
 * The colour of a member's pin on the map = the member's pay state, worst first. Same colours, glyphs and pin shape as the
 * Howlader customer map (`--ps-*` tokens): red "!" matured-unpaid, orange / yellow with the number missed, blue dot due today,
 * green tick on track, grey tick paid off. The glyph says the same as the colour, so the map works without colour vision.
 */
export const MF_PAY_STATES = ['bad', 'missedMany', 'missedOne', 'dueToday', 'onTrack', 'paidOff'] as const;
export type MfPay = (typeof MF_PAY_STATES)[number];

const CSS: Record<MfPay, string> = { bad: 'bad', missedMany: 'missed-many', missedOne: 'missed-one', dueToday: 'due-today', onTrack: 'on-track', paidOff: 'paid-off' };
export const isMfPay = (v: unknown): v is MfPay => typeof v === 'string' && (MF_PAY_STATES as readonly string[]).includes(v);
export const payRank = (s: string) => { const i = (MF_PAY_STATES as readonly string[]).indexOf(s); return i < 0 ? 99 : i; };

/** CSS variable for a part of the state's colour: `pin` (fill), `fg` (outline / text), `bg` (soft background). */
export const psToken = (s: MfPay, part: 'pin' | 'fg' | 'bg') => `--ps-${CSS[s]}-${part}`;

/** Tailwind classes written out so the build keeps them. */
export const PS_CLASS: Record<MfPay, { badge: string; bar: string }> = {
  bad: { badge: 'bg-ps-bad-bg text-ps-bad', bar: 'bg-ps-bad-pin' },
  missedMany: { badge: 'bg-ps-missed-many-bg text-ps-missed-many', bar: 'bg-ps-missed-many-pin' },
  missedOne: { badge: 'bg-ps-missed-one-bg text-ps-missed-one', bar: 'bg-ps-missed-one-pin' },
  dueToday: { badge: 'bg-ps-due-today-bg text-ps-due-today', bar: 'bg-ps-due-today-pin' },
  onTrack: { badge: 'bg-ps-on-track-bg text-ps-on-track', bar: 'bg-ps-on-track-pin' },
  paidOff: { badge: 'bg-ps-paid-off-bg text-ps-paid-off', bar: 'bg-ps-paid-off-pin' },
};

export function payGlyph(s: MfPay, fmt: (n: number) => string = String): PinGlyph {
  if (s === 'bad') return 'alert';
  if (s === 'missedMany') return { text: fmt(2) };
  if (s === 'missedOne') return { text: fmt(1) };
  if (s === 'dueToday') return 'dot';
  return 'check';
}

export const payLook = (s: MfPay, fmt?: (n: number) => string): PinLook => ({ fill: psToken(s, 'pin'), edge: psToken(s, 'fg'), glyph: payGlyph(s, fmt) });
