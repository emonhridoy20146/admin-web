'use client';
import { useTranslation } from 'react-i18next';
import { CheckCheck, Clock, Hourglass, Megaphone, Timer } from 'lucide-react';
import { cn } from '@/shared/lib/cn';
import { formatNumber, formatPercent, pickText } from '@/shared/lib/format';
import { useUi } from '@/shared/lib/ui-store';
import { Badge } from '@/shared/ui/badge';
import { useAudienceBranches, type SentNotice } from '../api/notices';
import { audienceModeOf, PRIORITY, priorityOf, readShare, type AudienceMode, type NoticeState } from '../model/notices';

/** Priority = colour + icon + word. */
export function PriorityBadge({ n, priority }: { n?: Pick<SentNotice, 'priority'>; priority?: keyof typeof PRIORITY }) {
  const { t } = useTranslation('mf-reports');
  const p = priority ?? priorityOf(n ?? {});
  return <Badge tone={PRIORITY[p].tone} icon={PRIORITY[p].icon} testId={`priority-${p}`}>{t(`notices.priority.${p}`)}</Badge>;
}

const STATE_LOOK: Record<NoticeState, { tone: 'warning' | 'success' | 'neutral' | 'brand'; icon: typeof Clock }> = {
  waiting: { tone: 'warning', icon: Hourglass },
  allRead: { tone: 'success', icon: CheckCheck },
  active: { tone: 'brand', icon: Megaphone },
  expired: { tone: 'neutral', icon: Timer },
};
export function StateBadge({ state }: { state: NoticeState }) {
  const { t } = useTranslation('mf-reports');
  const l = STATE_LOOK[state];
  return <Badge tone={l.tone} icon={l.icon} testId={`state-${state}`}>{t(`notices.state.${state}`)}</Badge>;
}

/** "5 of 8 read · 63%" with a bar; the bar is never the only signal. */
export function ReadMeter({ n, wide }: { n: Pick<SentNotice, 'recipientCount' | 'ackCount'>; wide?: boolean }) {
  const { t } = useTranslation('mf-reports');
  useUi((s) => s.bnDigits);
  const share = readShare(n);
  const pct = Math.round(share * 100);
  const label = t('notices.readOf', { read: formatNumber(n.ackCount ?? 0), total: formatNumber(n.recipientCount ?? 0) });
  return (
    <span className="inline-flex min-w-0 flex-col gap-1">
      <span className="tabular whitespace-nowrap text-sm">
        {label}
        <span className="ms-1.5 text-fg-secondary">· {formatPercent(share)}</span>
      </span>
      <span role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} className={cn('h-1.5 overflow-hidden rounded-full bg-surface-hover', wide ? 'w-full min-w-40' : 'w-28')}>
        <span className={cn('block h-full rounded-full', share >= 1 ? 'bg-success' : share >= 0.5 ? 'bg-primary' : 'bg-warning')} style={{ width: `${pct}%` }} />
      </span>
    </span>
  );
}

/** Roles by name (the MF role keys are not in the common catalogue). */
export function useRoleName() {
  const { t } = useTranslation('mf-reports');
  return (r: string) => t(`notices.role.${r}`, { defaultValue: r });
}

/** The audience in words: "All staff", "Branch: Galachipa, Dumki", "Role: Field staff", "3 chosen staff". */
export function useAudienceText() {
  const { t } = useTranslation('mf-reports');
  const locale = useUi((s) => s.locale);
  const branches = useAudienceBranches(true);
  const roleName = useRoleName();
  const branchName = (id: string) => pickText(branches.data?.items.find((b) => b.id === id)?.name, locale) || id;
  const list = (xs: string[]) => (xs.length > 2 ? `${xs.slice(0, 2).join(', ')} ${t('notices.aud.more', { n: formatNumber(xs.length - 2) })}` : xs.join(', '));
  return (x: Pick<SentNotice, 'branchIds' | 'roles' | 'userIds'>, mode: AudienceMode = audienceModeOf(x)) => {
    if (mode === 'staff') return t('notices.aud.staff', { n: formatNumber(x.userIds?.length ?? 0) });
    if (mode === 'branch') return x.branchIds?.length ? t('notices.aud.branch', { names: list(x.branchIds.map(branchName)) }) : t('notices.aud.none');
    if (mode === 'role') return x.roles?.length ? t('notices.aud.role', { names: list(x.roles.map(roleName)) }) : t('notices.aud.none');
    return t('notices.aud.all');
  };
}
