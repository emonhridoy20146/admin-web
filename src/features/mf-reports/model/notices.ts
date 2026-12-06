import { AlertOctagon, Bell, Info, type LucideIcon } from 'lucide-react';
import type { Tone } from '@/shared/ui/status';
import type { NoticeCreate, NoticeRecipient, Priority, SentNotice, StaffRow } from '../api/notices';

export const PRIORITIES = ['normal', 'important', 'urgent'] as const satisfies readonly Priority[];
/** Priority = colour + icon + word (never colour alone). */
export const PRIORITY: Record<Priority, { tone: Tone; icon: LucideIcon; rank: number }> = {
  normal: { tone: 'info', icon: Info, rank: 0 },
  important: { tone: 'warning', icon: Bell, rank: 1 },
  urgent: { tone: 'danger', icon: AlertOctagon, rank: 2 },
};
export const priorityOf = (n: Pick<SentNotice, 'priority'>): Priority => n.priority ?? 'normal';

export const AUDIENCE_MODES = ['all', 'branch', 'role', 'staff'] as const;
export type AudienceMode = (typeof AUDIENCE_MODES)[number];
/** Roles a notice can be addressed to. */
export const AUDIENCE_ROLES = ['mf_field_staff', 'mf_branch_manager', 'mf_area_manager', 'mf_viewer'] as const;

export const TITLE_MAX = 200;
export const BODY_MAX = 4000;

/** Which audience kind a sent notice has, read from what the server stored. */
export function audienceModeOf(n: Pick<SentNotice, 'branchIds' | 'roles' | 'userIds'>): AudienceMode {
  if (n.userIds?.length) return 'staff';
  if (n.branchIds?.length) return 'branch';
  if (n.roles?.length) return 'role';
  return 'all';
}

export interface Audience { mode: AudienceMode; branchIds: string[]; roles: string[]; userIds: string[] }
export const emptyAudience = (): Audience => ({ mode: 'all', branchIds: [], roles: [], userIds: [] });

/** The same rule the server applies: active people in the chosen branches and roles (or exactly the chosen people). */
export function resolveRecipients(staff: StaffRow[], a: Audience): StaffRow[] {
  const live = staff.filter((u) => u.active);
  if (a.mode === 'staff') return live.filter((u) => a.userIds.includes(u.id));
  return live.filter((u) => (a.mode !== 'branch' || u.branchIds.some((b) => a.branchIds.includes(b))) && (a.mode !== 'role' || a.roles.includes(u.role)));
}

export interface NoticeForm { titleBn: string; titleEn: string; bodyBn: string; bodyEn: string; priority: Priority; requireAck: boolean; audience: Audience; expiresOn: string }
export const emptyForm = (): NoticeForm => ({ titleBn: '', titleEn: '', bodyBn: '', bodyEn: '', priority: 'normal', requireAck: false, audience: emptyAudience(), expiresOn: '' });

/** Returns i18n keys (namespace mf-reports) per field. */
export function validateForm(v: NoticeForm, recipients: number, today: string): Partial<Record<'titleBn' | 'bodyBn' | 'audience' | 'expiresOn', string>> {
  const e: Partial<Record<'titleBn' | 'bodyBn' | 'audience' | 'expiresOn', string>> = {};
  if (!v.titleBn.trim()) e.titleBn = 'notices.err.required';
  if (!v.bodyBn.trim()) e.bodyBn = 'notices.err.required';
  if (recipients === 0) e.audience = 'notices.err.nobody';
  if (v.expiresOn && v.expiresOn < today) e.expiresOn = 'notices.err.past';
  return e;
}

/** The end of the chosen day in Dhaka (UTC+6), as an instant. */
export const expiryInstant = (day: string) => new Date(`${day}T23:59:59+06:00`).toISOString();

export function toCreate(v: NoticeForm): NoticeCreate {
  const a = v.audience;
  const en = (s: string) => s.trim() || undefined;
  return {
    title: { bn: v.titleBn.trim(), ...(en(v.titleEn) ? { en: en(v.titleEn) } : {}) },
    body: { bn: v.bodyBn.trim(), ...(en(v.bodyEn) ? { en: en(v.bodyEn) } : {}) },
    ...(a.mode === 'branch' ? { branchIds: a.branchIds } : {}),
    ...(a.mode === 'role' ? { roles: a.roles } : {}),
    ...(a.mode === 'staff' ? { userIds: a.userIds } : {}),
    requireAck: v.requireAck,
    priority: v.priority,
    ...(v.expiresOn ? { expiresAt: expiryInstant(v.expiresOn) } : {}),
  };
}

/** Share of recipients who read it (0..1); 0 when it went to nobody. */
export function readShare(n: Pick<SentNotice, 'recipientCount' | 'ackCount'>): number {
  const total = n.recipientCount ?? 0;
  return total > 0 ? Math.min(1, (n.ackCount ?? 0) / total) : 0;
}

export type NoticeState = 'expired' | 'waiting' | 'allRead' | 'active';
/** Expired wins; a must-read notice is waiting until everyone confirmed; others are simply active. */
export function stateOf(n: SentNotice, now: number): NoticeState {
  if (n.expiresAt && Date.parse(n.expiresAt) < now) return 'expired';
  if (n.requireAck) return (n.ackCount ?? 0) >= (n.recipientCount ?? 0) ? 'allRead' : 'waiting';
  return 'active';
}

/** Not read first, then by name; keeps a filtered list stable. */
export function sortRecipients(items: NoticeRecipient[], locale: 'bn' | 'en'): NoticeRecipient[] {
  const name = (r: NoticeRecipient) => (locale === 'bn' ? r.name?.bn || r.name?.en : r.name?.en || r.name?.bn) ?? '';
  return [...items].sort((a, b) => Number(!!a.acked) - Number(!!b.acked) || name(a).localeCompare(name(b)));
}

export interface NoticeFilters { q: string; priority: Priority | ''; audience: AudienceMode | ''; from: string; to: string }

/** Client-side filters (the list endpoint has none); `day` is the Dhaka business date of the sent time. */
export function filterNotices(items: SentNotice[], f: NoticeFilters, dayOf: (iso: string) => string, text: (t: SentNotice['title']) => string): SentNotice[] {
  const q = f.q.trim().toLowerCase();
  return items.filter((n) => {
    if (f.priority && priorityOf(n) !== f.priority) return false;
    if (f.audience && audienceModeOf(n) !== f.audience) return false;
    const d = dayOf(n.createdAt);
    if (f.from && d < f.from) return false;
    if (f.to && d > f.to) return false;
    if (q && !`${text(n.title)} ${text(n.body)} ${n.title.bn ?? ''} ${n.title.en ?? ''} ${n.createdBy?.name?.bn ?? ''} ${n.createdBy?.name?.en ?? ''}`.toLowerCase().includes(q)) return false;
    return true;
  });
}
