'use client';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { MfPage } from '@/features/mf-session';
import { PageHeader } from '@/shared/ui/page';
import { Badge } from '@/shared/ui/badge';
import { Switch } from '@/shared/ui/primitives';
import { ErrorBanner, Skeleton } from '@/shared/ui/feedback';
import { ReasonDialog } from '@/shared/ui/reason-dialog';
import { useFlags, useSetFlag } from '../api/hooks';

export function FlagsPage() {
  return <MfPage permission="mf.flag.manage"><Inner /></MfPage>;
}

function Inner() {
  const { t } = useTranslation('mf-admin');
  const q = useFlags();
  const set = useSetFlag();
  const [pick, setPick] = useState<{ key: string; enabled: boolean } | null>(null);
  const global = (q.data?.items ?? []).filter((f) => !f.branchId);
  return (
    <>
      <PageHeader title={t('flags.title')}><span>{t('flags.subtitle')}</span></PageHeader>
      {q.error ? <ErrorBanner error={q.error} onRetry={() => q.refetch()} /> : null}
      {q.isLoading ? <Skeleton className="h-64 w-full" /> : (
        <ul className="divide-y divide-line rounded-md border border-line bg-surface shadow-e1">
          {global.map((f) => (
            <li key={f.key} className="flex items-center justify-between gap-3 px-4 py-3">
              <div>
                <div className="font-medium">{t(`flags.names.${f.key}`, { defaultValue: f.key })}</div>
                <div className="font-mono text-xs text-fg-tertiary">{f.key}</div>
              </div>
              <div className="flex items-center gap-3">
                <Badge tone={f.enabled ? 'success' : 'neutral'}>{f.enabled ? t('flags.on') : t('flags.off')}</Badge>
                <Switch checked={f.enabled} aria-label={f.key} onCheckedChange={(c) => setPick({ key: f.key, enabled: c })} />
              </div>
            </li>
          ))}
        </ul>
      )}
      <ReasonDialog open={!!pick} onOpenChange={(o) => !o && setPick(null)} title={t('flags.confirm', { key: pick?.key, state: pick?.enabled ? t('flags.on') : t('flags.off') })} minLength={3} confirmLabel={t('common.save')} onSubmit={(v) => set.mutateAsync({ key: pick!.key, body: { enabled: pick!.enabled, reason: v.reason } })} />
    </>
  );
}
