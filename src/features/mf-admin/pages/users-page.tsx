'use client';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Plus } from 'lucide-react';
import { MfPage } from '@/features/mf-session';
import { useMfCan, useMfSession } from '@/shared/auth/mf-session';
import { PageHeader } from '@/shared/ui/page';
import { Button } from '@/shared/ui/button';
import { Badge } from '@/shared/ui/badge';
import { Field, Input, Select } from '@/shared/ui/form';
import { ErrorBanner, Skeleton } from '@/shared/ui/feedback';
import { ReasonDialog } from '@/shared/ui/reason-dialog';
import { formatDateTime, pickText } from '@/shared/lib/format';
import { useBranches, useUserMutations, useUsers, type MfUser } from '../api/hooks';
import { FormDialog, Table, Td } from '../components/ui';

const ROLES = ['mf_super_admin', 'mf_area_manager', 'mf_branch_manager', 'mf_field_staff', 'mf_viewer'] as const;

export function UsersPage() {
  return <MfPage permission="mf.user.view"><Inner /></MfPage>;
}

function Inner() {
  const { t } = useTranslation('mf-admin');
  const [role, setRole] = useState('');
  const [branchId, setBranchId] = useState('');
  const [edit, setEdit] = useState<MfUser | 'new' | null>(null);
  const [reset, setReset] = useState<MfUser | null>(null);
  const [toggle, setToggle] = useState<MfUser | null>(null);
  const [temp, setTemp] = useState<string | null>(null);
  const q = useUsers({ role: role || undefined, branchId: branchId || undefined });
  const branches = useBranches();
  const m = useUserMutations();
  const canManage = useMfCan('mf.user.manage');
  const myRole = useMfSession((s) => s.me?.role);
  const manageable = (u: MfUser) => canManage && (myRole === 'mf_super_admin' || !['mf_super_admin', 'mf_area_manager', 'mf_branch_manager'].includes(u.role));
  const bname = (id: string) => branches.data?.items.find((b) => b.id === id)?.code ?? id;
  return (
    <>
      <PageHeader title={t('users.title')} actions={canManage ? <Button onClick={() => setEdit('new')}><Plus className="size-4" />{t('users.new')}</Button> : undefined}>
        <span>{t('users.subtitle')}</span>
      </PageHeader>
      <div className="mb-3 flex flex-wrap gap-2">
        <Select value={role} onChange={(e) => setRole(e.target.value)} aria-label={t('users.role')}>
          <option value="">{t('users.allRoles')}</option>
          {ROLES.map((r) => <option key={r} value={r}>{t(`roles.${r}`)}</option>)}
        </Select>
        <Select value={branchId} onChange={(e) => setBranchId(e.target.value)} aria-label={t('users.branches')}>
          <option value="">{t('users.allBranches')}</option>
          {(branches.data?.items ?? []).map((b) => <option key={b.id} value={b.id}>{b.code} · {pickText(b.name)}</option>)}
        </Select>
      </div>
      {q.error ? <ErrorBanner error={q.error} onRetry={() => q.refetch()} /> : null}
      {q.isLoading ? <Skeleton className="h-40 w-full" /> : (
        <Table head={[t('users.name'), t('users.phone'), t('users.role'), t('users.branches'), t('users.lastLogin'), t('users.status'), '']} empty={q.data?.items.length ? undefined : t('users.empty')}>
          {(q.data?.items ?? []).map((u) => (
            <tr key={u.id}>
              <Td>{pickText(u.name)}<div className="text-xs text-fg-tertiary">{u.employeeCode}{u.linkedFosUserId ? ` · ${t('users.linked')}` : ''}</div></Td>
              <Td className="font-mono text-xs">{u.phone}</Td>
              <Td>{t(`roles.${u.role}`, { defaultValue: u.role })}</Td>
              <Td><div className="flex flex-wrap gap-1">{u.branchIds.map((b) => <Badge key={b}>{bname(b)}</Badge>)}</div></Td>
              <Td>{u.lastLoginAt ? formatDateTime(u.lastLoginAt) : '—'}</Td>
              <Td><Badge tone={u.active ? 'success' : 'neutral'}>{u.active ? t('common.active') : t('common.inactive')}</Badge></Td>
              <Td className="whitespace-nowrap text-right">
                {manageable(u) ? (
                  <div className="flex justify-end gap-1">
                    <Button size="sm" variant="secondary" onClick={() => setEdit(u)}>{t('common.edit')}</Button>
                    <Button size="sm" variant="secondary" onClick={() => setReset(u)}>{t('users.resetPassword')}</Button>
                    {u.role === 'mf_super_admin' && u.active ? null : <Button size="sm" variant="secondary" onClick={() => setToggle(u)}>{u.active ? t('users.deactivate') : t('users.activate')}</Button>}
                  </div>
                ) : null}
              </Td>
            </tr>
          ))}
        </Table>
      )}
      {edit ? <UserDialog user={edit === 'new' ? null : edit} onClose={() => setEdit(null)} onTemp={setTemp} /> : null}
      <ReasonDialog open={!!reset} onOpenChange={(o) => !o && setReset(null)} title={t('users.resetPassword')} description={reset ? pickText(reset.name) : ''} minLength={0} confirmLabel={t('users.resetPassword')} onSubmit={async (v) => { const r = await m.reset.mutateAsync({ id: reset!.id, reason: v.reason || undefined }); setTemp(r.temporaryPassword); }} />
      <ReasonDialog open={!!toggle} onOpenChange={(o) => !o && setToggle(null)} title={toggle?.active ? t('users.deactivate') : t('users.activate')} description={toggle ? pickText(toggle.name) : ''} minLength={0} destructive={!!toggle?.active} confirmLabel={toggle?.active ? t('users.deactivate') : t('users.activate')} onSubmit={(v) => m.setActive.mutateAsync({ id: toggle!.id, active: !toggle!.active, reason: v.reason || undefined })} />
      <FormDialog open={!!temp} onOpenChange={(o) => !o && setTemp(null)} title={t('users.tempTitle')} description={t('users.tempBody')} submitLabel={t('common.done')} onSubmit={async () => undefined}>
        <p className="select-all rounded-md border border-line bg-surface-sunken p-3 text-center font-mono text-lg" data-testid="mf-temp-password">{temp}</p>
      </FormDialog>
    </>
  );
}

function UserDialog({ user, onClose, onTemp }: { user: MfUser | null; onClose: () => void; onTemp: (p: string) => void }) {
  const { t } = useTranslation('mf-admin');
  const m = useUserMutations();
  const branches = useBranches();
  const myRole = useMfSession((s) => s.me?.role);
  const [bn, setBn] = useState(user?.name.bn ?? '');
  const [phone, setPhone] = useState(user?.phone ?? '');
  const [role, setRole] = useState<string>(user?.role ?? 'mf_field_staff');
  const [code, setCode] = useState(user?.employeeCode ?? '');
  const [bids, setBids] = useState<string[]>(user?.branchIds ?? []);
  const [link, setLink] = useState(user?.linkedFosUserId ?? '');
  const valid = bn.trim() && phone.trim().length >= 6 && code.trim() && bids.length > 0;
  const roles = ROLES.filter((r) => myRole === 'mf_super_admin' || !['mf_super_admin', 'mf_area_manager', 'mf_branch_manager'].includes(r));
  return (
    <FormDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={user ? t('users.edit') : t('users.new')}
      submitLabel={t('common.save')}
      disabled={!valid}
      onSubmit={async () => {
        const body = { name: { bn: bn.trim() }, phone: phone.trim(), role: role as (typeof ROLES)[number], branchIds: bids, employeeCode: code.trim() };
        if (user) await m.patch.mutateAsync({ id: user.id, body: { ...body, ...(myRole === 'mf_super_admin' ? { linkedFosUserId: link.trim() || null } : {}) } });
        else onTemp((await m.create.mutateAsync(body)).temporaryPassword);
      }}
    >
      <Field label={t('users.name')} required>{(id) => <Input id={id} value={bn} onChange={(e) => setBn(e.target.value)} />}</Field>
      <Field label={t('users.phone')} required>{(id) => <Input id={id} value={phone} inputMode="tel" onChange={(e) => setPhone(e.target.value)} />}</Field>
      <Field label={t('users.employeeCode')} required>{(id) => <Input id={id} value={code} onChange={(e) => setCode(e.target.value)} />}</Field>
      <Field label={t('users.role')}>{(id) => <Select id={id} value={role} onChange={(e) => setRole(e.target.value)}>{roles.map((r) => <option key={r} value={r}>{t(`roles.${r}`)}</option>)}</Select>}</Field>
      <fieldset>
        <legend className="mb-1 text-sm font-medium">{t('users.branches')} <span className="font-normal text-fg-tertiary">{t('users.firstIsHome')}</span></legend>
        <div className="flex flex-wrap gap-2">
          {(branches.data?.items ?? []).filter((b) => b.active).map((b) => (
            <label key={b.id} className="flex min-h-11 items-center gap-2 rounded-md border border-line px-3 text-sm">
              <input type="checkbox" checked={bids.includes(b.id)} onChange={(e) => setBids((cur) => (e.target.checked ? [...cur, b.id] : cur.filter((x) => x !== b.id)))} />
              {b.code} · {pickText(b.name)}
            </label>
          ))}
        </div>
      </fieldset>
      {user && myRole === 'mf_super_admin' ? <Field label={t('users.linkedFos')} help={t('users.linkedFosHelp')}>{(id) => <Input id={id} value={link} onChange={(e) => setLink(e.target.value)} />}</Field> : null}
    </FormDialog>
  );
}
