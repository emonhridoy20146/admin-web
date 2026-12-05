'use client';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { BellRing, CalendarClock, CheckCheck, Clock, Users } from 'lucide-react';
import { formatDateTime, formatNumber, pickText } from '@/shared/lib/format';
import { useUi } from '@/shared/lib/ui-store';
import { oneOf, useUrlState } from '@/shared/lib/url-state';
import { Avatar, Segmented } from '@/shared/ui/primitives';
import { Badge } from '@/shared/ui/badge';
import { Drawer } from '@/shared/ui/overlay';
import { ErrorBanner, Skeleton } from '@/shared/ui/feedback';
import { useNoticeRecipients, type SentNotice } from '../api/notices';
import { PRIORITY, priorityOf, sortRecipients, stateOf } from '../model/notices';
import { PriorityBadge, ReadMeter, StateBadge, useAudienceText, useRoleName } from './notice-parts';

const SHOW = ['unread', 'read', 'all'] as const;

/** One notice in full: message (both languages), who it went to, and who has read it. */
export function NoticeDrawer({ n, onClose }: { n: SentNotice | null; onClose: () => void }) {
  const { t } = useTranslation('mf-reports');
  const locale = useUi((s) => s.locale);
  useUi((s) => s.bnDigits);
  const url = useUrlState();
  const audienceText = useAudienceText();
  const roleName = useRoleName();
  const show = oneOf(url.get('show'), SHOW, 'unread');
  const r = useNoticeRecipients(n?.id ?? null);
  const items = useMemo(() => sortRecipients(r.data?.items ?? [], locale), [r.data, locale]);
  const unread = items.filter((x) => !x.acked);
  const shown = show === 'all' ? items : show === 'read' ? items.filter((x) => x.acked) : unread;
  const other = locale === 'bn' ? 'en' : 'bn';
  const mainBody = n ? pickText(n.body, locale) : '';
  const otherBody = n?.body?.[other];
  const counts = r.data ? { recipientCount: items.length, ackCount: items.length - unread.length } : n ?? {};
  const prio = n ? PRIORITY[priorityOf(n)] : null;

  return (
    <Drawer
      open={!!n}
      onOpenChange={(o) => { if (!o) { url.set({ show: null }); onClose(); } }}
      title={n ? <span lang={locale}>{pickText(n.title, locale)}</span> : ''}
      subtitle={n ? <span>{t('notices.sentBy', { name: pickText(n.createdBy?.name, locale) || t('notices.unknownSender'), at: formatDateTime(n.createdAt) })}</span> : undefined}
      width={560}
    >
      {n && prio && (
        <div className="space-y-5" data-testid="notice-drawer">
          <div className="flex flex-wrap items-center gap-2">
            <PriorityBadge n={n} />
            <StateBadge state={stateOf(n, Date.now())} />
            {n.requireAck ? <Badge tone="neutral" icon={BellRing}>{t('notices.mustRead')}</Badge> : null}
          </div>

          <section className="rounded-md border border-line bg-surface p-4" aria-label={t('notices.message')}>
            <p className="whitespace-pre-line text-base text-fg" lang={locale}>{mainBody}</p>
            {otherBody && otherBody !== mainBody && (
              <div className="mt-3 border-t border-line pt-3" lang={other}>
                <p className="mb-1 text-xs font-medium uppercase tracking-wide text-fg-tertiary">{t(`notices.lang.${other}`)}</p>
                {n.title?.[other] && n.title[other] !== pickText(n.title, locale) && <p className="text-sm font-medium text-fg-secondary">{n.title[other]}</p>}
                <p className="whitespace-pre-line text-sm text-fg-secondary">{otherBody}</p>
              </div>
            )}
          </section>

          <dl className="grid gap-3 rounded-md border border-line bg-surface-subtle p-4 text-sm sm:grid-cols-2">
            <div>
              <dt className="mb-0.5 flex items-center gap-1.5 text-xs text-fg-tertiary"><Users className="size-3.5" aria-hidden />{t('notices.col.audience')}</dt>
              <dd className="font-medium text-fg">{audienceText(n)}</dd>
            </div>
            <div>
              <dt className="mb-0.5 flex items-center gap-1.5 text-xs text-fg-tertiary"><CalendarClock className="size-3.5" aria-hidden />{t('notices.expiry')}</dt>
              <dd className="font-medium text-fg">{n.expiresAt ? formatDateTime(n.expiresAt) : t('notices.noExpiry')}</dd>
            </div>
          </dl>

          <section aria-label={t('notices.recipients.title')}>
            <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
              <h3 className="text-sm font-semibold text-fg">{t('notices.recipients.title')} <span className="tabular font-normal text-fg-tertiary">({formatNumber(counts.recipientCount ?? 0)})</span></h3>
              <ReadMeter n={counts} />
            </div>
            <Segmented
              className="mb-3"
              label={t('notices.recipients.show')}
              value={show}
              onChange={(v) => url.set({ show: v === 'unread' ? null : v })}
              options={SHOW.map((s) => ({ value: s, label: t(`notices.recipients.${s}`), count: s === 'unread' ? unread.length : s === 'read' ? items.length - unread.length : undefined }))}
            />
            {r.isLoading ? (
              <div className="space-y-2">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-12" />)}</div>
            ) : r.error ? (
              <ErrorBanner error={r.error} onRetry={() => r.refetch()} />
            ) : shown.length === 0 ? (
              <p className="rounded-md border border-dashed border-line px-3 py-6 text-center text-sm text-fg-tertiary">{show === 'unread' ? t('notices.recipients.noneUnread') : t('notices.recipients.none')}</p>
            ) : (
              <ul className="divide-y divide-line rounded-md border border-line bg-surface">
                {shown.map((x) => {
                  const name = pickText(x.name, locale) || x.employeeCode || '';
                  return (
                    <li key={x.userId} className="flex flex-wrap items-center gap-3 px-3 py-2.5">
                      <Avatar name={name} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium text-fg" lang={locale}>{name}</span>
                        <span className="block text-xs text-fg-tertiary"><span className="font-mono">{x.employeeCode}</span>{x.role ? ` · ${roleName(x.role)}` : ''}</span>
                      </span>
                      {x.acked ? (
                        <Badge tone="success" icon={CheckCheck}>{x.ackedAt ? t('notices.recipients.readAt', { at: formatDateTime(x.ackedAt) }) : t('notices.recipients.readNoTime')}</Badge>
                      ) : (
                        <Badge tone={n.requireAck ? 'warning' : 'neutral'} icon={n.requireAck ? BellRing : Clock}>{t('notices.recipients.notRead')}</Badge>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>
      )}
    </Drawer>
  );
}
