'use client';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CheckCircle2, CircleOff, ShieldAlert, ToggleRight } from 'lucide-react';
import { MfPage } from '@/features/mf-session';
import { PageHeader } from '@/shared/ui/page';
import { Badge } from '@/shared/ui/badge';
import { Switch } from '@/shared/ui/primitives';
import { EmptyState, ErrorBanner, Skeleton } from '@/shared/ui/feedback';
import { ReasonDialog } from '@/shared/ui/reason-dialog';
import { StatStrip } from '@/shared/ui/stat-strip';
import { formatNumber, formatRelative } from '@/shared/lib/format';
import { useFlags, useSetFlag } from '../api/hooks';

/** Turning these off stops daily field work (money, duty, members), so it asks for a reason with a warning and a red button. */
const CRITICAL = new Set(['mf.module.customers', 'mf.module.collections', 'mf.module.attendance', 'mf.module.location']);

export function FlagsPage() {
  return <MfPage permission="mf.flag.manage"><Inner /></MfPage>;
}

function Inner() {
  const { t } = useTranslation('mf-admin');
  const q = useFlags();
  const set = useSetFlag();
  const [pick, setPick] = useState<{ key: string; enabled: boolean } | null>(null);
  const global = (q.data?.items ?? []).filter((f) => !f.branchId);
  const nOn = global.filter((f) => f.enabled).length;
  const nameOf = (key: string) => t(`flags.names.${key}`, { defaultValue: t('flags.unknown') });
  const what = (key: string) => t(`flags.desc.${key}.what`, { defaultValue: '' });
  const impactOf = (key: string) => t(`flags.desc.${key}.impact`, { defaultValue: '' });
  const pickName = pick ? nameOf(pick.key) : '';
  return (
    <>
      <PageHeader title={t('flags.title')}><span>{t('flags.subtitle')}</span></PageHeader>
      {q.error ? <ErrorBanner error={q.error} onRetry={() => q.refetch()} /> : null}
      {!q.error ? (
        <StatStrip
          label={t('flags.kpi')}
          loading={q.isLoading}
          stats={[
            { key: 'total', label: t('flags.total'), icon: <ToggleRight className="size-3.5" aria-hidden />, value: formatNumber(global.length) },
            { key: 'on', label: t('flags.onN'), icon: <CheckCircle2 className="size-3.5 text-success" aria-hidden />, value: formatNumber(nOn) },
            { key: 'off', label: t('flags.offN'), icon: <CircleOff className="size-3.5 text-fg-tertiary" aria-hidden />, value: formatNumber(global.length - nOn) },
          ]}
        />
      ) : null}
      {q.isLoading ? <Skeleton className="h-64 w-full" /> : q.error ? null : global.length === 0 ? (
        <div className="rounded-md border border-line bg-surface shadow-e1"><EmptyState icon={ToggleRight} title={t('flags.empty')} /></div>
      ) : (
        <ul className="divide-y divide-line rounded-md border border-line bg-surface shadow-e1" data-testid="flag-list">
          {global.map((f) => {
            const name = nameOf(f.key);
            const known = what(f.key);
            return (
              <li key={f.key} className={`flex items-start justify-between gap-3 px-4 py-3 sm:items-center ${f.enabled ? '' : 'bg-surface-sunken/50'}`}>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium">{name}</span>
                    {CRITICAL.has(f.key) ? <Badge tone="warning" icon={ShieldAlert}>{t('flags.critical')}</Badge> : null}
                  </div>
                  {known ? <p className="mt-0.5 text-sm text-fg-secondary">{known} <span className="text-fg-tertiary">· {impactOf(f.key)}</span></p> : null}
                  {f.updatedAt ? <p className="mt-0.5 text-xs text-fg-tertiary">{t('flags.changed', { when: formatRelative(f.updatedAt) })}</p> : null}
                </div>
                <div className="flex shrink-0 items-center gap-3 pt-0.5">
                  {f.enabled ? <Badge tone="success" icon={CheckCircle2}>{t('flags.on')}</Badge> : <Badge tone="neutral" icon={CircleOff}>{t('flags.off')}</Badge>}
                  <Switch checked={f.enabled} aria-label={t('flags.toggle', { name })} onCheckedChange={(c) => setPick({ key: f.key, enabled: c })} />
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <ReasonDialog
        open={!!pick}
        onOpenChange={(o) => !o && setPick(null)}
        title={pick ? t(pick.enabled ? 'flags.onTitle' : 'flags.offTitle', { name: pickName }) : ''}
        description={pick ? t(pick.enabled ? 'flags.onWarn' : 'flags.offWarn', { impact: pickName }) : undefined}
        minLength={3}
        destructive={!!pick && !pick.enabled && CRITICAL.has(pick.key)}
        confirmLabel={pick ? t(pick.enabled ? 'flags.turnOn' : 'flags.turnOff') : ''}
        onSubmit={(v) => set.mutateAsync({ key: pick!.key, body: { enabled: pick!.enabled, reason: v.reason } })}
      />
    </>
  );
}
