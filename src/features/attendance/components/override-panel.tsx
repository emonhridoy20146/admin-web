'use client';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowRight, UserCog } from 'lucide-react';
import { useCan } from '@/shared/auth/session';
import { formatDateTime } from '@/shared/lib/format';
import { Badge, StatusBadge } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';
import { useOverrideHistory, type AttendanceDay } from '../api/attendance';
import { overrideView, type ErpSync } from '../model/override';
import { OverrideDialog } from './override-dialog';

/** Bangla text gets `lang="bn"` (03 §accessibility); a reason is typed in either language. */
export const langOf = (s: string | null | undefined) => (s && /[ঀ-৿]/.test(s) ? 'bn' : 'en');

/** "Admin override" badge (colour + icon + label) with the reason as its title, for the day list. */
export function OverrideBadge({ reason }: { reason?: string | null }) {
  const { t } = useTranslation();
  return (
    <Badge tone="brand" icon={UserCog} status="att_overridden" testId="override-badge" title={reason ?? undefined}>
      {t('status.att_overridden')}
    </Badge>
  );
}

/**
 * FR-W-082 (contract 1.60.0, FR-ATT-017): the day's admin override in the day drawer: what it counts as, the reason,
 * who and when, where it stands in the ERP, every change, and the "Override" action (attendance.override).
 */
export function OverridePanel({ userId, name, date, day, className }: { userId: string; name: string; date: string; day: AttendanceDay | undefined; className?: string }) {
  const { t } = useTranslation('attendance');
  const can = useCan('attendance.override');
  const hist = useOverrideHistory(userId, date, can);
  const v = overrideView(day, hist.data);
  const [open, setOpen] = useState(false);
  if (!can && !v.override && !v.history.length) return null;

  return (
    <section className={className} aria-labelledby="override-panel-title" data-testid="override-panel">
      <div className="rounded-md border border-line bg-surface p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 id="override-panel-title" className="flex items-center gap-1.5 text-sm font-semibold text-fg">
            <UserCog className="size-4 text-fg-tertiary" aria-hidden />
            {t('override.panel')}
          </h3>
          {can && (
            <Button size="sm" variant="secondary" className="[@media(pointer:coarse)]:h-11" onClick={() => setOpen(true)} aria-label={t('override.actionFor', { name })}>
              {t('override.action')}
            </Button>
          )}
        </div>
        {v.override ? (
          <div className="mt-2 space-y-1.5 text-sm" data-testid="override-current">
            <p className="flex flex-wrap items-center gap-1.5">
              <StatusBadge status="att_overridden" testId="override-badge" />
              <span className="text-fg-secondary">{t('override.countedAs')}:</span>
              <span className="font-medium text-fg" data-testid="override-status">{t(`override.status.${v.override.status}`)}</span>
            </p>
            <p className="text-fg">
              <span className="text-fg-tertiary">{t('override.reason')}:</span> <span lang={langOf(v.override.reason)}>{v.override.reason}</span>
            </p>
            <p className="tabular text-xs text-fg-tertiary">{t('override.by', { name: v.override.byName, at: formatDateTime(v.override.at) })}</p>
            <p className="text-xs text-fg-secondary">{t('override.punchesKept')}</p>
          </div>
        ) : (
          <p className="mt-2 text-sm text-fg-secondary">{t('override.none')}</p>
        )}
        {v.erpSync ? <ErpSyncLine sync={v.erpSync} /> : null}
        {v.history.length > 0 && (
          <div className="mt-3 border-t border-line pt-2">
            <h4 className="mb-1.5 text-xs font-medium text-fg-tertiary">{t('override.history')}</h4>
            <ol className="space-y-2" data-testid="override-history">
              {v.history.map((c, i) => (
                <li key={`${c.at}-${i}`} className="text-sm">
                  <p className="flex flex-wrap items-center gap-1 font-medium text-fg">
                    <span>{c.from ? t(`override.status.${c.from}`) : t('override.fromPunches')}</span>
                    <ArrowRight className="size-3.5 text-fg-tertiary rtl:rotate-180" aria-label={t('override.to')} />
                    <span>{c.to === 'auto' ? t('override.fromPunches') : t(`override.status.${c.to}`)}</span>
                  </p>
                  <p className="text-fg-secondary" lang={langOf(c.reason)}>{c.reason}</p>
                  <p className="tabular text-xs text-fg-tertiary">{t('override.by', { name: c.byName, at: formatDateTime(c.at) })}</p>
                </li>
              ))}
            </ol>
          </div>
        )}
      </div>
      <OverrideDialog target={open ? { userId, name, date, current: v.override?.status ?? null } : null} onClose={() => setOpen(false)} />
    </section>
  );
}

/** Where the last change stands in the ERP: waiting (or not linked yet), updated, refused with the ERP's code and message. */
export function ErpSyncLine({ sync }: { sync: ErpSync }) {
  const { t } = useTranslation('attendance');
  const why = sync.state === 'pending' && sync.code === 'NOT_LINKED' ? t('override.erp.notLinked') : sync.state === 'refused' ? [sync.code ? t(`override.erp.codes.${sync.code}`, { defaultValue: sync.code }) : null, sync.message].filter(Boolean).join(' — ') : null;
  return (
    <p className="mt-2 flex flex-wrap items-center gap-1.5 text-sm" data-testid="override-erp" data-state={sync.state}>
      <StatusBadge status={`erp_sync_${sync.state}`} />
      {why ? <span className={sync.state === 'refused' ? 'text-danger' : 'text-fg-secondary'} lang={langOf(why)}>{why}</span> : null}
      {sync.at ? <span className="tabular text-xs text-fg-tertiary">{formatDateTime(sync.at)}</span> : null}
    </p>
  );
}
