'use client';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { MfPage } from '@/features/mf-session';
import { useMfCan } from '@/shared/auth/mf-session';
import { PageHeader } from '@/shared/ui/page';
import { Badge } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';
import { Select } from '@/shared/ui/form';
import { ErrorBanner, Skeleton } from '@/shared/ui/feedback';
import { ReasonDialog } from '@/shared/ui/reason-dialog';
import { pickText } from '@/shared/lib/format';
import { useEffective, usePermissionCatalog, useSetOverride, useUsers } from '../api/hooks';
import { Table, Td } from '../components/ui';

const ROLES = ['mf_super_admin', 'mf_area_manager', 'mf_branch_manager', 'mf_field_staff', 'mf_viewer'] as const;

export function PermissionsPage() {
  return <MfPage permission="mf.rbac.view"><Inner /></MfPage>;
}

function Inner() {
  const { t } = useTranslation('mf-admin');
  const cat = usePermissionCatalog();
  const users = useUsers({});
  const [uid, setUid] = useState<string | null>(null);
  const eff = useEffective(uid);
  const set = useSetOverride();
  const canManage = useMfCan('mf.rbac.manage');
  const [pick, setPick] = useState<{ key: string; effect: 'allow' | 'deny' | 'inherit' } | null>(null);
  const mark = (v: boolean | undefined, never: boolean) => (never ? '—' : v ? '●' : '○');
  return (
    <>
      <PageHeader title={t('permissions.title')}><span>{t('permissions.subtitle')}</span></PageHeader>
      {cat.error ? <ErrorBanner error={cat.error} onRetry={() => cat.refetch()} /> : null}
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Select value={uid ?? ''} onChange={(e) => setUid(e.target.value || null)} aria-label={t('permissions.pickUser')}>
          <option value="">{t('permissions.matrixOnly')}</option>
          {(users.data?.items ?? []).map((u) => <option key={u.id} value={u.id}>{pickText(u.name)} · {t(`roles.${u.role}`, { defaultValue: u.role })}</option>)}
        </Select>
        <span className="text-xs text-fg-tertiary">{t('permissions.legend')}</span>
      </div>
      {cat.isLoading ? <Skeleton className="h-64 w-full" /> : (
        <Table head={[t('permissions.key'), ...ROLES.map((r) => t(`roles.${r}`)), ...(uid ? [t('permissions.effective'), ''] : [])]}>
          {(cat.data?.items ?? []).map((p) => {
            const e = eff.data?.items.find((x) => x.key === p.key);
            return (
              <tr key={p.key}>
                <Td><div className="font-mono text-xs">{p.key}</div><div className="text-xs text-fg-tertiary">{pickText(p.description)}</div></Td>
                {ROLES.map((r) => <Td key={r} className="text-center" ><span aria-label={String((p.defaults as Record<string, boolean> | undefined)?.[r] ?? false)}>{mark((p.defaults as Record<string, boolean> | undefined)?.[r], (p.neverFor ?? []).includes(r))}</span></Td>)}
                {uid ? (
                  <>
                    <Td>{e ? <Badge tone={e.allowed ? 'success' : 'neutral'}>{e.allowed ? t('permissions.allowed') : t('permissions.denied')} · {t(`permissions.source.${e.source}`)}</Badge> : null}</Td>
                    <Td>{canManage && e && e.source !== 'neverFor' ? <Button size="sm" variant="secondary" onClick={() => setPick({ key: p.key, effect: e.allowed ? 'deny' : 'allow' })}>{e.allowed ? t('permissions.deny') : t('permissions.allow')}</Button> : null}</Td>
                  </>
                ) : null}
              </tr>
            );
          })}
        </Table>
      )}
      <ReasonDialog
        open={!!pick}
        onOpenChange={(o) => !o && setPick(null)}
        title={t('permissions.overrideTitle', { key: pick?.key })}
        minLength={3}
        confirmLabel={t('common.save')}
        onSubmit={(v) => set.mutateAsync({ scope: 'user', id: uid!, body: { key: pick!.key, effect: pick!.effect, reason: v.reason } })}
      />
    </>
  );
}
