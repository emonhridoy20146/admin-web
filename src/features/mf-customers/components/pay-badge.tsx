'use client';
import { useTranslation } from 'react-i18next';
import { Badge } from '@/shared/ui/badge';

const TONE = { bad: 'danger', missedMany: 'danger', missedOne: 'warning', dueToday: 'info', onTrack: 'success', paidOff: 'neutral' } as const;
export type MfPayState = keyof typeof TONE;

/** Pay state = colour + icon + label (never colour alone). The matured-unpaid state reads "মেয়াদোত্তীর্ণ বকেয়া". */
export function PayBadge({ state }: { state: string }) {
  const { t } = useTranslation('mf-customers');
  const tone = TONE[state as MfPayState] ?? 'neutral';
  return <Badge tone={tone} testId={`mf-pay-${state}`}>{t(`pay.${state}`, { defaultValue: state })}</Badge>;
}
