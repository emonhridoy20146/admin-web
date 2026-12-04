'use client';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Plus } from 'lucide-react';
import { MfPage } from '@/features/mf-session';
import { useMfCan } from '@/shared/auth/mf-session';
import { PageHeader } from '@/shared/ui/page';
import { Button } from '@/shared/ui/button';
import { Badge } from '@/shared/ui/badge';
import { Field, Input } from '@/shared/ui/form';
import { ErrorBanner, Skeleton } from '@/shared/ui/feedback';
import { pickText } from '@/shared/lib/format';
import { useBranches, useSaveBranch, type MfBranch } from '../api/hooks';
import { FormDialog, Table, Td } from '../components/ui';

export function BranchesPage() {
  return <MfPage permission="mf.branch.view" flag={undefined}><Inner /></MfPage>;
}

function Inner() {
  const { t } = useTranslation('mf-admin');
  const q = useBranches();
  const canManage = useMfCan('mf.branch.manage');
  const [edit, setEdit] = useState<MfBranch | 'new' | null>(null);
  return (
    <>
      <PageHeader title={t('branches.title')} actions={canManage ? <Button onClick={() => setEdit('new')}><Plus className="size-4" />{t('branches.new')}</Button> : undefined}>
        <span>{t('branches.subtitle')}</span>
      </PageHeader>
      {q.error ? <ErrorBanner error={q.error} onRetry={() => q.refetch()} /> : null}
      {q.isLoading ? <Skeleton className="h-40 w-full" /> : (
        <Table head={[t('branches.code'), t('branches.name'), t('branches.address'), t('branches.status'), '']} empty={q.data?.items.length ? undefined : t('branches.empty')}>
          {(q.data?.items ?? []).map((b) => (
            <tr key={b.id}>
              <Td className="font-mono">{b.code}</Td>
              <Td>{pickText(b.name)}</Td>
              <Td>{b.address ?? '—'}</Td>
              <Td><Badge tone={b.active ? 'success' : 'neutral'}>{b.active ? t('common.active') : t('common.inactive')}</Badge></Td>
              <Td className="text-right">{canManage ? <Button size="sm" variant="secondary" onClick={() => setEdit(b)}>{t('common.edit')}</Button> : null}</Td>
            </tr>
          ))}
        </Table>
      )}
      {edit ? <BranchDialog branch={edit === 'new' ? null : edit} onClose={() => setEdit(null)} /> : null}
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
  const [active, setActive] = useState(branch?.active ?? true);
  const valid = code.trim().length >= 2 && bn.trim().length > 0;
  return (
    <FormDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={branch ? t('branches.edit') : t('branches.new')}
      submitLabel={t('common.save')}
      disabled={!valid}
      onSubmit={() => save.mutateAsync({ id: branch?.id, version: branch?.version, body: { code: code.trim(), name: { bn: bn.trim(), ...(en.trim() ? { en: en.trim() } : {}) }, ...(address.trim() ? { address: address.trim() } : {}), ...(branch ? { active } : {}) } })}
    >
      <Field label={t('branches.code')} help={branch?.codeLocked ? t('branches.codeLocked') : undefined} required>{(id) => <Input id={id} value={code} disabled={!!branch?.codeLocked} onChange={(e) => setCode(e.target.value)} maxLength={12} />}</Field>
      <Field label={t('branches.nameBn')} required>{(id) => <Input id={id} value={bn} onChange={(e) => setBn(e.target.value)} />}</Field>
      <Field label={t('branches.nameEn')}>{(id) => <Input id={id} value={en} onChange={(e) => setEn(e.target.value)} />}</Field>
      <Field label={t('branches.address')}>{(id) => <Input id={id} value={address} onChange={(e) => setAddress(e.target.value)} />}</Field>
      {branch ? (
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} />{t('common.active')}</label>
      ) : null}
    </FormDialog>
  );
}
