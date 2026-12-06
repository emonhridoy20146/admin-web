'use client';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Building2, CheckCircle2, Ban, Pencil, Plus, Power, UsersRound } from 'lucide-react';
import { MfPage } from '@/features/mf-session';
import { useMfCan } from '@/shared/auth/mf-session';
import { PageHeader } from '@/shared/ui/page';
import { Button } from '@/shared/ui/button';
import { Badge } from '@/shared/ui/badge';
import { Field, Input } from '@/shared/ui/form';
import { EmptyState, ErrorBanner, Skeleton } from '@/shared/ui/feedback';
import { StatStrip } from '@/shared/ui/stat-strip';
import { formatNumber, pickText } from '@/shared/lib/format';
import { useBranches, useSaveBranch, useUsers, type MfBranch } from '../api/hooks';
import { FormDialog, Table, Td } from '../components/ui';

export function BranchesPage() {
  return <MfPage permission="mf.branch.view" flag={undefined}><Inner /></MfPage>;
}

function Inner() {
  const { t } = useTranslation('mf-admin');
  const q = useBranches();
  const users = useUsers({});
  const save = useSaveBranch();
  const canManage = useMfCan('mf.branch.manage');
  const [edit, setEdit] = useState<MfBranch | 'new' | null>(null);
  const [toggle, setToggle] = useState<MfBranch | null>(null);
  const items = q.data?.items ?? [];
  const nActive = items.filter((b) => b.active).length;
  // staff per branch: only when the person may see users (the list answers 403 otherwise, and the column is left out)
  const staffOf = users.data ? (b: MfBranch) => users.data!.items.filter((u) => u.active && u.branchIds.includes(b.id)).length : null;
  const staffTotal = users.data ? users.data.items.filter((u) => u.active).length : null;
  const offText = (b: MfBranch) => (b.weeklyOffDays?.length ? b.weeklyOffDays.map((d) => t(`days.${d}`)).join(', ') : t('branches.noOff'));
  const status = (b: MfBranch) => (b.active ? <Badge tone="success" icon={CheckCircle2}>{t('common.active')}</Badge> : <Badge tone="neutral" icon={Ban}>{t('common.inactive')}</Badge>);
  const actions = (b: MfBranch) => canManage ? (
    <div className="flex flex-wrap justify-end gap-2">
      <Button size="sm" variant="secondary" onClick={() => setEdit(b)}><Pencil className="size-4" />{t('common.edit')}</Button>
      {b.active
        ? <Button size="sm" variant="secondary" className="border-danger/50 bg-danger-bg text-danger hover:opacity-90" onClick={() => setToggle(b)}><Power className="size-4" />{t('branches.deactivate')}</Button>
        : <Button size="sm" variant="secondary" className="border-success/50 bg-success-bg text-success hover:opacity-90" onClick={() => setToggle(b)}><Power className="size-4" />{t('branches.activate')}</Button>}
    </div>
  ) : null;
  return (
    <>
      <PageHeader title={t('branches.title')} actions={canManage ? <Button variant="primary" onClick={() => setEdit('new')}><Plus className="size-4" />{t('branches.new')}</Button> : undefined}>
        <span>{t('branches.subtitle')}</span>
      </PageHeader>
      {q.error ? <ErrorBanner error={q.error} onRetry={() => q.refetch()} /> : null}
      {!q.error ? (
        <StatStrip
          label={t('branches.kpi')}
          loading={q.isLoading}
          stats={[
            { key: 'total', label: t('branches.total'), icon: <Building2 className="size-3.5" aria-hidden />, value: formatNumber(items.length) },
            { key: 'active', label: t('branches.activeN'), icon: <CheckCircle2 className="size-3.5 text-success" aria-hidden />, value: formatNumber(nActive) },
            { key: 'inactive', label: t('branches.inactiveN'), icon: <Ban className="size-3.5 text-fg-tertiary" aria-hidden />, value: formatNumber(items.length - nActive) },
            ...(staffTotal != null ? [{ key: 'staff', label: t('branches.staffTotal'), icon: <UsersRound className="size-3.5" aria-hidden />, value: formatNumber(staffTotal) }] : []),
          ]}
        />
      ) : null}
      {q.isLoading ? <Skeleton className="h-40 w-full" /> : q.error ? null : items.length === 0 ? (
        <div className="rounded-md border border-line bg-surface shadow-e1"><EmptyState icon={Building2} title={t('branches.empty')} body={canManage ? t('branches.emptyHint') : undefined} /></div>
      ) : (
        <>
          <div className="hidden md:block">
            <Table head={[t('branches.code'), t('branches.name'), t('branches.address'), ...(staffOf ? [t('branches.staff')] : []), t('branches.offDays'), t('branches.status'), '']}>
              {items.map((b) => (
                <tr key={b.id} className={b.active ? undefined : 'bg-surface-sunken/60 text-fg-secondary'}>
                  <Td><Badge tone="brand" icon={false}>{b.code}</Badge></Td>
                  <Td className="font-medium">{pickText(b.name)}</Td>
                  <Td>{b.address ?? '—'}</Td>
                  {staffOf ? <Td className="tabular">{formatNumber(staffOf(b))}</Td> : null}
                  <Td className="text-sm">{offText(b)}</Td>
                  <Td>{status(b)}</Td>
                  <Td className="text-right">{actions(b)}</Td>
                </tr>
              ))}
            </Table>
          </div>
          <ul className="space-y-3 md:hidden" data-testid="branch-cards">
            {items.map((b) => (
              <li key={b.id} className={`rounded-md border border-line bg-surface p-4 shadow-e1 ${b.active ? '' : 'opacity-80'}`}>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-semibold">{pickText(b.name)}</div>
                    <div className="text-sm text-fg-tertiary">{b.address ?? '—'}</div>
                  </div>
                  {status(b)}
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-fg-secondary">
                  <Badge tone="brand" icon={false}>{b.code}</Badge>
                  {staffOf ? <span className="tabular">{t('branches.staff')}: {formatNumber(staffOf(b))}</span> : null}
                  <span>{t('branches.offDays')}: {offText(b)}</span>
                </div>
                {canManage ? <div className="mt-3">{actions(b)}</div> : null}
              </li>
            ))}
          </ul>
        </>
      )}
      {edit ? <BranchDialog branch={edit === 'new' ? null : edit} onClose={() => setEdit(null)} /> : null}
      {toggle ? (
        <FormDialog
          open
          onOpenChange={(o) => !o && setToggle(null)}
          title={t(toggle.active ? 'branches.deactivateTitle' : 'branches.activateTitle', { name: pickText(toggle.name) })}
          description={t(toggle.active ? 'branches.deactivateBody' : 'branches.activateBody')}
          submitLabel={toggle.active ? t('branches.deactivate') : t('branches.activate')}
          destructive={toggle.active}
          onSubmit={() => save.mutateAsync({ id: toggle.id, version: toggle.version, body: { active: !toggle.active } })}
        />
      ) : null}
    </>
  );
}

function BranchDialog({ branch, onClose }: { branch: MfBranch | null; onClose: () => void }) {
  const { t } = useTranslation('mf-admin');
  const save = useSaveBranch();
  const [code, setCode] = useState(branch?.code ?? '');
  const [bn, setBn] = useState(branch?.name.bn ?? '');
  const [en, setEn] = useState(branch?.name.en ?? '');
  const [address, setAddress] = useState(branch?.address ?? '');
  const valid = code.trim().length >= 2 && bn.trim().length > 0;
  return (
    <FormDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={branch ? t('branches.edit') : t('branches.new')}
      submitLabel={t('common.save')}
      disabled={!valid}
      onSubmit={() => save.mutateAsync({ id: branch?.id, version: branch?.version, body: { code: code.trim(), name: { bn: bn.trim(), ...(en.trim() ? { en: en.trim() } : {}) }, ...(address.trim() ? { address: address.trim() } : {}) } })}
    >
      <Field label={t('branches.code')} help={branch?.codeLocked ? t('branches.codeLocked') : undefined} required>{(id, d) => <Input id={id} aria-describedby={d} value={code} disabled={!!branch?.codeLocked} onChange={(e) => setCode(e.target.value)} maxLength={12} />}</Field>
      <Field label={t('branches.nameBn')} required>{(id) => <Input id={id} value={bn} onChange={(e) => setBn(e.target.value)} />}</Field>
      <Field label={t('branches.nameEn')}>{(id) => <Input id={id} value={en} onChange={(e) => setEn(e.target.value)} />}</Field>
      <Field label={t('branches.address')}>{(id) => <Input id={id} value={address} onChange={(e) => setAddress(e.target.value)} />}</Field>
    </FormDialog>
  );
}
