import {
  BadgeCheck, Ban, CheckCheck, CircleDashed, CircleDot, Footprints, Handshake, HeartPulse, DoorClosed, MessageSquareWarning, OctagonX, PersonStanding, Replace, TriangleAlert, UserRoundX, Users, Wallet,
  type LucideIcon,
} from 'lucide-react';
import type { Tone } from '@/shared/ui/status';
import type { PromiseStatus } from '../api/hooks';

/** What a promise status looks like: token tone + icon + label (colour is never alone), one table for the whole page. */
export const PROMISE_LOOK: Record<PromiseStatus, { tone: Tone; icon: LucideIcon }> = {
  open: { tone: 'promised', icon: Handshake },
  kept: { tone: 'paid', icon: BadgeCheck },
  partially_kept: { tone: 'partial', icon: CircleDashed },
  broken: { tone: 'danger', icon: OctagonX },
  resolved: { tone: 'brand', icon: CheckCheck },
  cancelled: { tone: 'neutral', icon: Ban },
  superseded: { tone: 'neutral', icon: Replace },
};

/** The outcome of a visit: what happened, said with a tone and an icon. */
export const OUTCOME_LOOK: Record<string, { tone: Tone; icon: LucideIcon }> = {
  paid: { tone: 'paid', icon: Wallet },
  partial_paid: { tone: 'partial', icon: CircleDashed },
  promised: { tone: 'promised', icon: Handshake },
  not_home: { tone: 'warning', icon: DoorClosed },
  refused: { tone: 'danger', icon: MessageSquareWarning },
  shifted_address: { tone: 'info', icon: PersonStanding },
  customer_sick: { tone: 'info', icon: HeartPulse },
  customer_dead: { tone: 'neutral', icon: UserRoundX },
  runaway: { tone: 'danger', icon: OctagonX },
  guarantor_contacted: { tone: 'info', icon: Users },
  other: { tone: 'neutral', icon: CircleDot },
};
export const lookOfOutcome = (o: string) => OUTCOME_LOOK[o] ?? { tone: 'neutral' as Tone, icon: Footprints };

export const FLAG_LOOK: Record<string, { tone: Tone; icon: LucideIcon }> = {
  far_from_pin: { tone: 'warning', icon: TriangleAlert },
  mock_location: { tone: 'danger', icon: OctagonX },
  no_location: { tone: 'warning', icon: TriangleAlert },
  same_day_repeat: { tone: 'info', icon: CircleDot },
};
