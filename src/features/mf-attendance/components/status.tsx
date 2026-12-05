'use client';
import { useTranslation } from 'react-i18next';
import { CalendarHeart, CalendarOff, CircleDashed, ClockAlert, Coffee, Flag, Hourglass, UserCheck, UserCog, UserX, PencilLine, Bot, ShieldAlert, MapPinOff, TimerReset, MapPin, ArrowDownUp, Copy, type LucideIcon } from 'lucide-react';
import { Badge } from '@/shared/ui/badge';
import type { Tone } from '@/shared/ui/status';
import type { Flag as FlagKey, Live, ViewStatus } from '../model/attendance';

/** One look per status: colour + icon + word (never colour alone), and the heat-map cell classes. */
export const LOOK: Record<ViewStatus | 'on_break', { tone: Tone; icon: LucideIcon; cell: string }> = {
  present: { tone: 'success', icon: UserCheck, cell: 'bg-success-bg text-success' },
  late: { tone: 'warning', icon: ClockAlert, cell: 'bg-warning-bg text-warning' },
  half_day: { tone: 'partial', icon: Hourglass, cell: 'bg-st-bad-suggested-bg text-st-bad-suggested' },
  absent: { tone: 'danger', icon: UserX, cell: 'bg-danger-bg text-danger' },
  leave: { tone: 'info', icon: CalendarHeart, cell: 'bg-info-bg text-info' },
  off: { tone: 'neutral', icon: CalendarOff, cell: 'bg-surface-hover text-fg-secondary' },
  holiday: { tone: 'neutral', icon: Flag, cell: 'bg-surface-hover text-fg-secondary' },
  not_started: { tone: 'pending', icon: CircleDashed, cell: 'bg-st-pending-bg text-st-pending' },
  on_break: { tone: 'info', icon: Coffee, cell: 'bg-info-bg text-info' },
};

export function StatusPill({ status, live, className }: { status: ViewStatus; live?: Live; className?: string }) {
  const { t } = useTranslation('mf-attendance');
  const look = LOOK[status];
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      <Badge tone={look.tone} icon={look.icon} className={className} testId="att-status" status={status}>{t(`s.${status}`)}</Badge>
      {live === 'on_break' ? <Badge tone="info" icon={Coffee} testId="att-on-break">{t('s.on_break')}</Badge> : null}
    </span>
  );
}

const FLAG_ICON: Record<FlagKey, LucideIcon> = { mock_location: ShieldAlert, no_location: MapPinOff, clock_skew: TimerReset, far_from_branch: MapPin, out_of_order: ArrowDownUp, duplicate: Copy, auto_closed: Bot, corrected: PencilLine };
const FLAG_TONE: Record<FlagKey, Tone> = { mock_location: 'danger', no_location: 'warning', clock_skew: 'warning', far_from_branch: 'warning', out_of_order: 'neutral', duplicate: 'neutral', auto_closed: 'warning', corrected: 'neutral' };

export function FlagBadge({ flag }: { flag: FlagKey }) {
  const { t } = useTranslation('mf-attendance');
  return <Badge tone={FLAG_TONE[flag]} icon={FLAG_ICON[flag]} testId={`att-flag-${flag}`}>{t(`flag.${flag}`)}</Badge>;
}

export function OverrideBadge({ reason }: { reason?: string }) {
  const { t } = useTranslation('mf-attendance');
  return <Badge tone="brand" icon={UserCog} testId="att-overridden" title={reason}>{t('badge.overridden')}</Badge>;
}
