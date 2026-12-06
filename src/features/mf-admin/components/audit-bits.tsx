'use client';
import { useCallback } from 'react';
import Link from 'next/link';
import { useTranslation } from 'react-i18next';
import { Building2, CalendarCheck, FileText, HandCoins, KeyRound, Landmark, LogIn, Megaphone, Pencil, Plus, Settings2, Smartphone, ToggleRight, Trash2, UserCog, UserRound, type LucideIcon } from 'lucide-react';
import { cn } from '@/shared/lib/cn';
import { Badge } from '@/shared/ui/badge';
import { Avatar } from '@/shared/ui/primitives';
import { toneClass } from '@/shared/ui/status';
import { useMfCan } from '@/shared/auth/mf-session';
import { actorName, describeAction, entityHref, entityLabel, entityTitle, toneOf, type AuditTone, type Lookup, type MfAuditRow } from '../model/audit';

/** i18n as the audit model wants it: the text, or `undefined` when the key has none (never the key itself). */
export function useLook(): Lookup {
  const { t } = useTranslation('mf-admin');
  return useCallback<Lookup>((key, vars) => {
    const r = t(key, { ...vars, defaultValue: '' });
    return r ? String(r) : undefined;
  }, [t]);
}

const ENTITY_ICON: Record<string, LucideIcon> = {
  customer: UserRound, loan: Landmark, collection: HandCoins, user: UserCog, branch: Building2, settings: Settings2, feature_flag: ToggleRight,
  permission: KeyRound, device: Smartphone, attendance_day: CalendarCheck, notice: Megaphone, session: LogIn,
};
export const entityIcon = (entity: string | null | undefined): LucideIcon => (entity ? ENTITY_ICON[entity] : undefined) ?? FileText;
const TONE_ICON: Record<AuditTone, LucideIcon> = { success: Plus, danger: Trash2, info: Pencil };

/** The action as a coloured icon and a sentence: green made, red removed or closed, blue changed (icon + colour + words, never colour alone). */
export function ActionCell({ row, look, size = 'md' }: { row: MfAuditRow; look: Lookup; size?: 'md' | 'lg' }) {
  const tone = toneOf(row.action);
  const Icon = TONE_ICON[tone];
  return (
    <span className="flex min-w-0 items-center gap-2" data-tone={tone}>
      <span className={cn('inline-flex shrink-0 items-center justify-center rounded-full', size === 'lg' ? 'size-9' : 'size-7', toneClass[tone])} title={look(`audit.tone.${tone}`)}>
        <Icon className={size === 'lg' ? 'size-5' : 'size-4'} aria-hidden />
        <span className="sr-only">{look(`audit.tone.${tone}`)}</span>
      </span>
      <span className="min-w-0 font-medium text-fg" data-testid="audit-action">{describeAction(row.action, row.entity, look)}</span>
    </span>
  );
}

/** Who did it: name, role badge and staff code. Never an id; no name = the system itself. */
export function ActorCell({ row, look, locale }: { row: MfAuditRow; look: Lookup; locale: 'bn' | 'en' }) {
  const name = actorName(row.actor, locale);
  const role = row.actor?.role ? look(`roles.${row.actor.role}`) ?? row.actor.role : '';
  return (
    <span className="flex min-w-0 items-center gap-2" data-testid="audit-actor">
      <Avatar name={name || look('audit.system') || '?'} className="size-8 text-xs" />
      <span className="min-w-0">
        <span className="block truncate font-medium text-fg">{name || look('audit.system')}</span>
        <span className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
          {role ? <Badge tone="brand" icon={false}>{role}</Badge> : null}
          {row.actor?.employeeCode ? <span className="font-mono text-xs text-fg-tertiary">{row.actor.employeeCode}</span> : null}
        </span>
      </span>
    </span>
  );
}

/** What it was done to: the record kind with its icon and the record's name; a link where the record has a page. */
export function TargetCell({ row, look }: { row: MfAuditRow; look: Lookup }) {
  const Icon = entityIcon(row.entity);
  const name = entityTitle(row);
  const href = entityHref(row.entity, row.entityId);
  const canCustomer = useMfCan('mf.customer.view');
  const canLoan = useMfCan('mf.loan.view');
  const linked = href && (row.entity === 'customer' ? canCustomer : canLoan);
  return (
    <span className="flex min-w-0 items-center gap-2" data-testid="audit-target">
      <Icon className="size-4 shrink-0 text-fg-tertiary" aria-hidden />
      <span className="min-w-0">
        {name ? (
          linked ? (
            <Link href={href} onClick={(e) => e.stopPropagation()} className="inline-flex min-h-6 items-center truncate font-medium text-primary hover:underline [@media(pointer:coarse)]:min-h-11">{name}</Link>
          ) : (
            <span className="block truncate font-medium text-fg">{name}</span>
          )
        ) : null}
        <span className={cn('block text-xs', name ? 'text-fg-tertiary' : 'text-fg-secondary')}>{entityLabel(row.entity, look)}</span>
      </span>
    </span>
  );
}
