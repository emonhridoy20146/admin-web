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
import { formatDateTime, formatNumber, pickText } from '@/shared/lib/format';
import { FilterChip } from '@/shared/ui/primitives';
import { groupByBranch, pruneSamityIds, useSamities, type MfSamity } from '@/features/mf-samities';
import { useBranches, useShifts, useUserMutations, useUsers, type MfUser } from '../api/hooks';
import { FormDialog, Table, Td } from '../components/ui';

const DAYS = ['sat', 'sun', 'mon', 'tue', 'wed', 'thu', 'fri'] as const;
const ROLES = ['mf_super_admin', 'mf_area_manager', 'mf_branch_manager', 'mf_field_staff', 'mf_viewer'] as const;

export function UsersPage() {
  return <MfPage permission="mf.user.view"><Inner /></MfPage>;
}

function Inner() {
  const { t } = useTranslation('mf-admin');
  const [role, setRole] = useState('');
  const [branchId, setBranchId] = useState('');
  const [status, setStatus] = useState<'all' | 'active' | 'inactive'>('all');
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
  const all = q.data?.items ?? [];
  const n = { all: all.length, active: all.filter((u) => u.active).length, inactive: all.filter((u) => !u.active).length };
  const rows = all.filter((u) => status === 'all' || (status === 'active' ? u.active : !u.active));
  const shifts = useShifts();
  const shiftName = (u: MfUser) => (u.shiftId ? pickText(shifts.data?.items.find((x) => x.id === u.shiftId)?.name) || '—' : t('users.shiftBranch'));
  const offText = (u: MfUser) => (u.weeklyOffDays ? `${t('users.offPrefix')} ${u.weeklyOffDays.length ? u.weeklyOffDays.map((d) => t(`days.${d}`)).join(', ') : t('users.noWeeklyOff')}` : `${t('users.offPrefix')} ${t('users.offBranch')}`);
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
      <div className="mb-3 flex flex-wrap gap-2" role="group" aria-label={t('users.status')}>
        {(['all', 'active', 'inactive'] as const).map((k) => (
          <FilterChip key={k} selected={status === k} count={n[k]} onClick={() => setStatus(k)}>{t(`users.show.${k}`)}</FilterChip>
        ))}
      </div>
      {q.error ? <ErrorBanner error={q.error} onRetry={() => q.refetch()} /> : null}
      {q.isLoading ? <Skeleton className="h-40 w-full" /> : (
        <Table head={[t('users.name'), t('users.phone'), t('users.role'), t('users.branches'), t('users.samities'), t('users.shift'), t('users.lastLogin'), t('users.status'), '']} empty={rows.length ? undefined : t(status === 'inactive' ? 'users.noneInactive' : 'users.empty')}>
          {rows.map((u) => (
            <tr key={u.id} className={u.active ? undefined : 'bg-surface-sunken/60 text-fg-secondary'}>
              <Td>{pickText(u.name)}<div className="text-xs text-fg-tertiary">{u.employeeCode}{u.linkedFosUserId ? ` · ${t('users.linked')}` : ''}</div></Td>
              <Td className="font-mono text-xs">{u.phone}</Td>
              <Td>{t(`roles.${u.role}`, { defaultValue: u.role })}</Td>
              <Td><div className="flex flex-wrap gap-1">{u.branchIds.map((b) => <Badge key={b}>{bname(b)}</Badge>)}</div></Td>
              <Td>{u.role === 'mf_super_admin' ? '—' : <SamityChips user={u} />}</Td>
              <Td className="text-xs">{shiftName(u)}<div className="text-fg-tertiary">{offText(u)}</div></Td>
              <Td>{u.lastLoginAt ? formatDateTime(u.lastLoginAt) : '—'}</Td>
              <Td><Badge tone={u.active ? 'success' : 'neutral'}>{u.active ? t('common.active') : t('common.inactive')}</Badge></Td>
              <Td className="whitespace-nowrap text-right">
                {manageable(u) ? (
                  <div className="flex justify-end gap-1">
                    <Button size="sm" variant="secondary" onClick={() => setEdit(u)}>{t('common.edit')}</Button>
                    <Button size="sm" variant="secondary" className="border-warning/50 bg-warning-bg text-warning hover:opacity-90" onClick={() => setReset(u)}>{t('users.resetPassword')}</Button>
                    {u.role === 'mf_super_admin' && u.active ? null : u.active
                      ? <Button size="sm" variant="destructive" onClick={() => setToggle(u)}>{t('users.deactivate')}</Button>
                      : <Button size="sm" variant="secondary" className="border-success/50 bg-success-bg text-success hover:opacity-90" onClick={() => setToggle(u)}>{t('users.activate')}</Button>}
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
  // samities this person may work in; empty = every samity of their branches (the server's rule too)
  const [sids, setSids] = useState<string[]>(user?.samityIds ?? []);
  const allSamities = useSamities();
  const samityList = allSamities.data ?? [];
  const setBranches = (next: string[]) => { setBids(next); setSids((cur) => pruneSamityIds(cur, [...samityList, ...(user?.samities ?? [])], next)); };
  const shifts = useShifts();
  const [shiftId, setShiftId] = useState<string>(user?.shiftId ?? '');
  // own weekly off days: off = follows the branch
  const [ownOff, setOwnOff] = useState(!!user?.weeklyOffDays);
  const [off, setOff] = useState<string[]>(user?.weeklyOffDays ?? ['fri']);
  const valid = bn.trim() && phone.trim().length >= 6 && code.trim() && bids.length > 0;
  const hasSamityField = role !== 'mf_super_admin';
  const roles = ROLES.filter((r) => myRole === 'mf_super_admin' || !['mf_super_admin', 'mf_area_manager', 'mf_branch_manager'].includes(r));
  return (
    <FormDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={user ? t('users.edit') : t('users.new')}
      submitLabel={t('common.save')}
      disabled={!valid}
      onSubmit={async () => {
        const body = { name: { bn: bn.trim() }, phone: phone.trim(), role: role as (typeof ROLES)[number], branchIds: bids, samityIds: hasSamityField ? pruneSamityIds(sids, [...samityList, ...(user?.samities ?? [])], bids) : [], employeeCode: code.trim(), shiftId: shiftId || null, weeklyOffDays: ownOff ? (off as ('sun' | 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat')[]) : null };
        if (user) await m.patch.mutateAsync({ id: user.id, body: { ...body, ...(myRole === 'mf_super_admin' ? { linkedFosUserId: link.trim() || null } : {}) } });
        else onTemp((await m.create.mutateAsync(body)).temporaryPassword);
      }}
    >
      <Field label={t('users.name')} required>{(id) => <Input id={id} value={bn} onChange={(e) => setBn(e.target.value)} />}</Field>
      <Field label={t('users.phone')} required>{(id) => <Input id={id} value={phone} inputMode="tel" onChange={(e) => setPhone(e.target.value)} />}</Field>
      <Field label={t('users.employeeCode')} required>{(id) => <Input id={id} value={code} onChange={(e) => setCode(e.target.value)} />}</Field>
      <Field label={t('users.role')}>{(id) => <Select id={id} value={role} onChange={(e) => setRole(e.target.value)}>{roles.map((r) => <option key={r} value={r}>{t(`roles.${r}`)}</option>)}</Select>}</Field>
      <Field label={t('users.shift')} help={t('users.shiftHelp')}>
        {(id) => (
          <Select id={id} value={shiftId} onChange={(e) => setShiftId(e.target.value)}>
            <option value="">{t('users.shiftBranch')}</option>
            {(shifts.data?.items ?? []).filter((x) => x.active !== false).map((x) => <option key={x.id} value={x.id}>{pickText(x.name)} · {x.startTime}–{x.endTime}</option>)}
          </Select>
        )}
      </Field>
      <fieldset>
        <legend className="mb-1 text-sm font-medium">{t('users.weeklyOff')}</legend>
        <label className="mb-2 flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" checked={!ownOff} onChange={(e) => setOwnOff(!e.target.checked)} />{t('users.offBranch')}</label>
        <div className="flex flex-wrap gap-2">
          {DAYS.map((d) => (
            <label key={d} className={`flex min-h-11 items-center gap-2 rounded-md border border-line px-3 text-sm ${ownOff ? '' : 'opacity-50'}`}>
              <input type="checkbox" disabled={!ownOff} checked={off.includes(d)} onChange={(e) => setOff((cur) => (e.target.checked ? [...cur, d] : cur.filter((x) => x !== d)))} />
              {t(`days.${d}`)}
            </label>
          ))}
        </div>
        {ownOff && !off.length ? <p className="mt-1 text-xs text-fg-tertiary">{t('users.noWeeklyOffHelp')}</p> : null}
      </fieldset>
      <fieldset>
        <legend className="mb-1 text-sm font-medium">{t('users.branches')} <span className="font-normal text-fg-tertiary">{t('users.firstIsHome')}</span></legend>
        <div className="flex flex-wrap gap-2">
          {(branches.data?.items ?? []).filter((b) => b.active).map((b) => (
            <label key={b.id} className="flex min-h-11 items-center gap-2 rounded-md border border-line px-3 text-sm">
              <input type="checkbox" checked={bids.includes(b.id)} onChange={(e) => setBranches(e.target.checked ? [...bids, b.id] : bids.filter((x) => x !== b.id))} />
              {b.code} · {pickText(b.name)}
            </label>
          ))}
        </div>
      </fieldset>
      {hasSamityField ? <SamityAccess branchIds={bids} branches={branches.data?.items ?? []} samities={samityList} chosen={sids} onChange={setSids} loading={allSamities.isLoading} /> : null}
      {user && myRole === 'mf_super_admin' ? <Field label={t('users.linkedFos')} help={t('users.linkedFosHelp')}>{(id) => <Input id={id} value={link} onChange={(e) => setLink(e.target.value)} />}</Field> : null}
    </FormDialog>
  );
}

/** Short samity list of a staff member: their codes (first two, then +N), or "All samities" when none is limited. */
function SamityChips({ user }: { user: MfUser }) {
  const { t } = useTranslation('mf-admin');
  const list = user.samities ?? [];
  if (!list.length) return <Badge icon={false}>{t('users.allSamities')}</Badge>;
  return (
    <div className="flex flex-wrap gap-1" title={list.map((x) => x.code).join(', ')}>
      {list.slice(0, 2).map((x) => <Badge key={x.id} tone="brand" icon={false}>{x.code}</Badge>)}
      {list.length > 2 ? <Badge icon={false}>+{formatNumber(list.length - 2)}</Badge> : null}
    </div>
  );
}

/** "Samities (access)": the samities of the picked branches, grouped by branch. Nothing picked = all of them. */
function SamityAccess({ branchIds, branches, samities, chosen, onChange, loading }: { branchIds: string[]; branches: { id: string; code: string; name: { bn?: string; en?: string } }[]; samities: MfSamity[]; chosen: string[]; onChange: (ids: string[]) => void; loading: boolean }) {
  const { t } = useTranslation('mf-admin');
  const groups = groupByBranch(samities.filter((s) => branchIds.includes(s.branchId)), branchIds);
  const bLabel = (id: string) => { const b = branches.find((x) => x.id === id); return b ? `${b.code} · ${pickText(b.name)}` : id; };
  const picked = chosen.filter((id) => groups.some((g) => g.items.some((s) => s.id === id)));
  return (
    <fieldset>
      <legend className="mb-1 flex flex-wrap items-center gap-2 text-sm font-medium">
        {t('users.samityAccess')}
        {picked.length ? <Badge tone="brand" icon={false}>{t('users.samityChosen', { n: formatNumber(picked.length) })}</Badge> : <Badge icon={false}>{t('users.allSamities')}</Badge>}
      </legend>
      <p className="mb-2 text-xs text-fg-secondary">{t('users.samityHelp')}</p>
      {!branchIds.length ? <p className="text-xs text-fg-tertiary">{t('users.samityPickBranch')}</p> : loading ? <Skeleton className="h-11 w-full" /> : !groups.length ? <p className="text-xs text-fg-tertiary">{t('users.samityNone')}</p> : (
        <div className="space-y-3">
          {groups.map((g) => (
            <fieldset key={g.branchId}>
              <legend className="mb-1 text-xs font-medium text-fg-secondary">{bLabel(g.branchId)}</legend>
              <div className="flex flex-wrap gap-2">
                {g.items.map((s) => (
                  <label key={s.id} className="flex min-h-11 items-center gap-2 rounded-md border border-line px-3 text-sm">
                    <input type="checkbox" checked={chosen.includes(s.id)} onChange={(e) => onChange(e.target.checked ? [...chosen, s.id] : chosen.filter((x) => x !== s.id))} />
                    <span className="font-mono text-xs">{s.code}</span> {s.name.bn}{s.active ? null : <span className="text-xs text-fg-tertiary"> ({t('users.samityInactive')})</span>}
                  </label>
                ))}
              </div>
            </fieldset>
          ))}
          {picked.length ? <Button size="sm" variant="ghost" onClick={() => onChange([])}>{t('users.samityClear')}</Button> : null}
        </div>
      )}
    </fieldset>
  );
}
