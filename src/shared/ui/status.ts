import {
  AlarmClock, BadgeCheck, CalendarClock, CheckCircle2, CircleDot, CircleDashed, Clock3, ClockAlert, CloudUpload, Contrast, Flag, HandCoins, Handshake,
  HeartCrack, Info, UserCog, RefreshCcwDot, CloudAlert, CalendarOff, CalendarHeart, Briefcase, Hourglass, Ban, FilePen, FileCheck2, UserX, UserCheck, PackageX, ShieldAlert, TriangleAlert, Replace, FilePlus2, OctagonX, Undo2, MapPinCheck, MapPinOff, LocateOff, SignalZero, BatteryWarning, CircleArrowUp,
  type LucideIcon,
} from 'lucide-react';

export type Tone =
  | 'success' | 'warning' | 'danger' | 'info' | 'neutral' | 'brand'
  | 'overdue' | 'dueToday' | 'promised' | 'current' | 'paid' | 'badSuggested' | 'tagged' | 'pending' | 'mock' | 'returned'
  // FR-W-078: a partly kept promise (orange, the existing `st-bad-suggested` tokens without the dashed "suggested" edge)
  | 'partial';

export const toneClass: Record<Tone, string> = {
  success: 'bg-success-bg text-success',
  warning: 'bg-warning-bg text-warning',
  danger: 'bg-danger-bg text-danger',
  info: 'bg-info-bg text-info',
  neutral: 'bg-surface-hover text-fg-secondary',
  brand: 'bg-primary-subtle text-primary-subtle-fg',
  overdue: 'bg-st-overdue-bg text-st-overdue',
  dueToday: 'bg-st-due-today-bg text-st-due-today',
  promised: 'bg-st-promised-bg text-st-promised',
  current: 'bg-st-current-bg text-st-current',
  paid: 'bg-st-paid-bg text-st-paid',
  badSuggested: 'bg-st-bad-suggested-bg text-st-bad-suggested border border-dashed border-st-bad-suggested',
  tagged: 'bg-st-tagged-bg text-st-tagged',
  pending: 'bg-st-pending-bg text-st-pending',
  mock: 'bg-st-mock-bg text-st-mock',
  returned: 'bg-st-returned-bg text-st-returned',
  partial: 'bg-st-bad-suggested-bg text-st-bad-suggested',
};

export const toneFg: Record<Tone, string> = {
  success: 'text-success', warning: 'text-warning', danger: 'text-danger', info: 'text-info', neutral: 'text-fg-tertiary',
  brand: 'text-primary', overdue: 'text-st-overdue', dueToday: 'text-st-due-today', promised: 'text-st-promised',
  current: 'text-st-current', paid: 'text-st-paid', badSuggested: 'text-st-bad-suggested', tagged: 'text-st-tagged-bg',
  pending: 'text-st-pending', mock: 'text-st-mock', returned: 'text-st-returned', partial: 'text-st-bad-suggested',
};

export const toneIcon: Record<Tone, LucideIcon> = {
  success: CheckCircle2, warning: TriangleAlert, danger: OctagonX, info: Info, neutral: CircleDot, brand: CircleDot,
  overdue: AlarmClock, dueToday: CalendarClock, promised: Handshake, current: CircleDot, paid: BadgeCheck,
  badSuggested: Flag, tagged: Flag, pending: CloudUpload, mock: ShieldAlert, returned: Undo2, partial: CircleDashed,
};

/** Domain status → tone + common i18n label key (+ its own icon when the tone's icon would not say it). One table so every screen "says" the same thing. */
export const STATUS: Record<string, { tone: Tone; label: string; icon?: LucideIcon }> = {
  // customer
  overdue: { tone: 'overdue', label: 'status.overdue' },
  due_today: { tone: 'dueToday', label: 'status.due_today' },
  promised_today: { tone: 'promised', label: 'status.promised_today' },
  paid_up: { tone: 'paid', label: 'status.paid_up' },
  current: { tone: 'current', label: 'status.current' },
  bad_suggested: { tone: 'badSuggested', label: 'status.bad_suggested' },
  tagged_bad: { tone: 'tagged', label: 'status.tagged_bad' },
  // contract 1.53.0 (FR-CUS-024, FR-W-074): invoices returned in the ERP are shown again but never counted
  returned: { tone: 'returned', label: 'status.returned', icon: Undo2 },
  returned_count: { tone: 'returned', label: 'status.returned_count', icon: Undo2 },
  only_returned: { tone: 'returned', label: 'status.only_returned', icon: PackageX },
  returned_payment: { tone: 'returned', label: 'status.returned_payment', icon: Undo2 },
  // contract 1.54.0 (FR-PRM-007, FR-W-078): where the customer stands with promises (`promiseCycle`)
  promise_open: { tone: 'promised', label: 'status.promise_open', icon: Handshake },
  promise_paid_open: { tone: 'promised', label: 'status.promise_paid_open', icon: HandCoins },
  promise_broken: { tone: 'danger', label: 'status.promise_broken', icon: HeartCrack },
  promise_partial: { tone: 'partial', label: 'status.promise_partial', icon: CircleDashed },
  promise_resolved_kept: { tone: 'success', label: 'status.promise_resolved_kept', icon: CheckCircle2 },
  promise_resolved_paid: { tone: 'paid', label: 'status.promise_resolved_paid', icon: BadgeCheck },
  // collection
  received: { tone: 'pending', label: 'status.received' },
  posting: { tone: 'pending', label: 'status.posting' },
  posted: { tone: 'paid', label: 'status.posted' },
  conflict: { tone: 'danger', label: 'status.conflict' },
  posting_failed: { tone: 'warning', label: 'status.posting_failed' },
  resolved_posted: { tone: 'success', label: 'status.resolved_posted' },
  resolved_refund: { tone: 'neutral', label: 'status.resolved_refund' },
  resolved_voided: { tone: 'neutral', label: 'status.resolved_voided' },
  voided: { tone: 'neutral', label: 'status.voided' },
  // deposit (`submitted`: 1.35.0, final and sent to the ERP; the other four are deposits from before 1.35.0)
  submitted: { tone: 'success', label: 'status.submitted' },
  pending: { tone: 'pending', label: 'status.pending' },
  verified: { tone: 'success', label: 'status.verified' },
  rejected: { tone: 'danger', label: 'status.rejected' },
  deleted: { tone: 'neutral', label: 'status.deleted' },
  // handover
  pending_acceptance: { tone: 'pending', label: 'status.pending_acceptance' },
  accepted: { tone: 'success', label: 'status.accepted' },
  cancelled: { tone: 'neutral', label: 'status.cancelled' },
  expired: { tone: 'warning', label: 'status.expired' },
  reverted: { tone: 'neutral', label: 'status.reverted' },
  // cash
  ok: { tone: 'success', label: 'status.cash_ok' },
  warning: { tone: 'warning', label: 'status.cash_warning' },
  exceeded: { tone: 'danger', label: 'status.cash_exceeded' },
  // severity
  critical: { tone: 'danger', label: 'severity.critical' },
  high: { tone: 'overdue', label: 'severity.high' },
  medium: { tone: 'warning', label: 'severity.medium' },
  low: { tone: 'neutral', label: 'severity.low' },
  // plan schedule
  paid: { tone: 'paid', label: 'status.paid' },
  partial: { tone: 'dueToday', label: 'status.partial' },
  due: { tone: 'current', label: 'status.due' },
  upcoming: { tone: 'neutral', label: 'status.upcoming' },
  // flags
  mock_location: { tone: 'mock', label: 'flags.mock_location' },
  far_from_pin: { tone: 'warning', label: 'flags.far_from_pin' },
  clock_skew: { tone: 'warning', label: 'flags.clock_skew' },
  late_sync: { tone: 'pending', label: 'flags.late_sync' },
  duplicate_txn_ref: { tone: 'danger', label: 'flags.duplicate_txn_ref' },
  // contract 1.19.0: staff may work on any customer of their branch, so this is information, not a warning
  not_in_scope_at_record_time: { tone: 'info', label: 'flags.not_in_scope_at_record_time' },
  no_location: { tone: 'warning', label: 'flags.no_location' },
  // attendance (contract 1.55.0, FR-ATT-015, FR-W-076): late by kind, and a big late day counts as half duty
  late_small: { tone: 'warning', label: 'status.late_small', icon: Clock3 },
  late_big: { tone: 'overdue', label: 'status.late_big', icon: ClockAlert },
  half_day: { tone: 'danger', label: 'status.half_day', icon: Contrast },
  // admin day override (contract 1.60.0, FR-ATT-017, FR-W-082): the badge on an overridden day and where it stands in the ERP
  att_overridden: { tone: 'brand', label: 'status.att_overridden', icon: UserCog },
  erp_sync_pending: { tone: 'pending', label: 'status.erp_sync_pending', icon: RefreshCcwDot },
  erp_sync_synced: { tone: 'success', label: 'status.erp_sync_synced', icon: BadgeCheck },
  erp_sync_refused: { tone: 'danger', label: 'status.erp_sync_refused', icon: CloudAlert },
  // tracking health (contract 1.58.0, FR-LOC-015, FR-W-080): prefixed, `ok` is the cash state
  tracking_ok: { tone: 'success', label: 'status.tracking_ok', icon: MapPinCheck },
  tracking_gps_off: { tone: 'danger', label: 'status.tracking_gps_off', icon: MapPinOff },
  tracking_permission_denied: { tone: 'danger', label: 'status.tracking_permission_denied', icon: LocateOff },
  tracking_tracking_lost: { tone: 'overdue', label: 'status.tracking_tracking_lost', icon: SignalZero },
  tracking_battery_optimized: { tone: 'warning', label: 'status.tracking_battery_optimized', icon: BatteryWarning },
  tracking_old_app: { tone: 'warning', label: 'status.tracking_old_app', icon: CircleArrowUp },
  // ERP HR (contract 1.59.0, field-api FR-HR-002/004, FR-W-081): the ERP's day status and payslip state, prefixed `hr_` / `payslip_` / `pay_`
  hr_present: { tone: 'success', label: 'status.hr_present', icon: UserCheck },
  hr_half_day: { tone: 'danger', label: 'status.half_day', icon: Contrast },
  hr_absent: { tone: 'danger', label: 'status.hr_absent', icon: UserX },
  hr_holiday: { tone: 'info', label: 'status.hr_holiday', icon: CalendarHeart },
  hr_weekly_off: { tone: 'neutral', label: 'status.hr_weekly_off', icon: CalendarOff },
  hr_off_day_duty: { tone: 'brand', label: 'status.hr_off_day_duty', icon: Briefcase },
  hr_pending: { tone: 'pending', label: 'status.hr_pending', icon: Hourglass },
  hr_not_employed: { tone: 'neutral', label: 'status.hr_not_employed', icon: Ban },
  payslip_draft: { tone: 'warning', label: 'status.payslip_draft', icon: FilePen },
  payslip_finalized: { tone: 'success', label: 'status.payslip_finalized', icon: FileCheck2 },
  pay_paid: { tone: 'paid', label: 'status.pay_paid', icon: BadgeCheck },
  pay_unpaid: { tone: 'overdue', label: 'status.pay_unpaid', icon: HandCoins },
  pay_partly: { tone: 'partial', label: 'status.pay_partly', icon: CircleDashed },
  // secondary address changes (contract 1.65.0, FR-CUS-025, FR-W-085), prefixed `addr_`
  addr_pending: { tone: 'pending', label: 'status.addr_pending', icon: Hourglass },
  addr_approved: { tone: 'success', label: 'status.addr_approved', icon: CheckCircle2 },
  addr_rejected: { tone: 'danger', label: 'status.addr_rejected', icon: OctagonX },
  addr_superseded: { tone: 'neutral', label: 'status.addr_superseded', icon: Replace },
  addr_applied: { tone: 'info', label: 'status.addr_applied', icon: FilePlus2 },
  // user
  active: { tone: 'success', label: 'status.active' },
  inactive: { tone: 'neutral', label: 'status.inactive' },
};

/** The fields of a customer row, map pin or search hit that say it has returned invoices (contract 1.53.0). */
export interface ReturnedLike {
  returnedInvoiceCount?: number | null;
  onlyReturned?: boolean | null;
}
/**
 * FR-W-074: which returned marker a customer shows. Every invoice returned (`onlyReturned`) → "Returned product customer";
 * some returned → "Returned ×N"; none → nothing. Older servers omit both fields (= none).
 */
export function returnedMark(x: ReturnedLike | null | undefined): { status: 'only_returned' | 'returned_count'; n: number } | null {
  const n = Math.max(0, x?.returnedInvoiceCount ?? 0);
  if (x?.onlyReturned) return { status: 'only_returned', n };
  return n > 0 ? { status: 'returned_count', n } : null;
}

/**
 * FR-W-074 (owner decision 2026-11-26, contract 1.53.0): a customer whose invoices were all returned (`onlyReturned`)
 * does not open — not its row, card, map pin or ⌘K hit — same as the staff app. It stays listed with its marker and says
 * why (`status.only_returned_hint`). `GET /customers/{id}` is untouched: a direct link still opens the page.
 */
export function opensCustomer(x: ReturnedLike | null | undefined): boolean {
  return !x?.onlyReturned;
}

/** Where a customer stands with promises (contract 1.54.0, FR-PRM-007). Older servers omit it (= `none`). */
export type PromiseState = 'none' | 'open' | 'broken' | 'partial' | 'resolved';
export interface PromiseCycleLike {
  state?: PromiseState | null;
  resolvedBy?: 'kept' | 'paid' | null;
  daysSinceBroken?: number | null;
  breakCount?: number | null;
  paidAfterLatestPromise?: boolean | null;
  latest?: { promisedDate?: string | null } | null;
}

/** The promise marker of a row (FR-W-078), from the contract's client rendering rule. */
export interface PromiseMarkVM {
  status: 'promise_open' | 'promise_paid_open' | 'promise_broken' | 'promise_partial' | 'promise_resolved_kept' | 'promise_resolved_paid';
  /** days since the promise broke (broken / partial); null when the server did not say */
  days: number | null;
  /** promises of the customer judged broken or partly kept, all time; "×N" is shown from 2 */
  breaks: number;
  /** the promised date of the open promise */
  date: string | null;
}

/**
 * FR-W-078 (contract 1.54.0 `CustomerPromiseCycle`): `open` + paid after the promise → "paid, promise open"; `open` →
 * "promise open" (a payment earlier this month is a separate, muted mark — never "kept"); `broken` → red "promise
 * broken N days ×breaks"; `partial` → orange "partly kept N days"; `resolved` → nothing on a row (`withResolved` shows
 * it on the customer page); `none` → nothing. Takes either the whole cycle or a bare `promiseState` (map pin, ⌘K hit).
 */
export function promiseMark(c: PromiseCycleLike | PromiseState | null | undefined, opts: { withResolved?: boolean } = {}): PromiseMarkVM | null {
  const x: PromiseCycleLike = typeof c === 'string' ? { state: c } : (c ?? {});
  const base = { days: x.daysSinceBroken ?? null, breaks: Math.max(0, x.breakCount ?? 0), date: x.latest?.promisedDate ?? null };
  switch (x.state) {
    case 'open':
      return { ...base, status: x.paidAfterLatestPromise ? 'promise_paid_open' : 'promise_open' };
    case 'broken':
      return { ...base, status: 'promise_broken' };
    case 'partial':
      return { ...base, status: 'promise_partial' };
    case 'resolved':
      return opts.withResolved ? { ...base, status: x.resolvedBy === 'paid' ? 'promise_resolved_paid' : 'promise_resolved_kept' } : null;
    default:
      return null;
  }
}

/** In the broken-promise list (filter `promise_broken`): the latest promise broke, or was partly kept, and nothing came since. */
export const inBrokenList = (c: PromiseCycleLike | PromiseState | null | undefined): boolean => {
  const s = typeof c === 'string' ? c : c?.state;
  return s === 'broken' || s === 'partial';
};
