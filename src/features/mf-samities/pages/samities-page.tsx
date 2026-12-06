'use client';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CircleCheck, CirclePause, Ellipsis, Network, Pencil, Plus, Power } from 'lucide-react';
import { MfPage } from '@/features/mf-session';
import { useMfCan, useMfSession } from '@/shared/auth/mf-session';
import { PageHeader } from '@/shared/ui/page';
import { Button } from '@/shared/ui/button';
import { Badge } from '@/shared/ui/badge';
import { SearchInput, Select } from '@/shared/ui/form';
import { EmptyState } from '@/shared/ui/feedback';
import { DataTable, type Column } from '@/shared/ui/data-table';
import { DropdownContent, DropdownItem, DropdownMenu, DropdownTrigger, FilterChip } from '@/shared/ui/primitives';
import { formatNumber, pickText } from '@/shared/lib/format';
import { useSamities } from '../api/hooks';
import { matchesSamity, type MfSamity } from '../model/samity';
import { SamityDialog } from '../components/samity-dialog';
import { SamityStatusDialog } from '../components/samity-status-dialog';

type Status = 'all' | 'active' | 'inactive';

export function SamitiesPage() {
  return <MfPage permission="mf.samity.view"><Inner /></MfPage>;
}

function Inner() {
  const { t } = useTranslation('mf-samities');
  const branches = useMfSession((s) => s.me?.branches) ?? [];
  const canManage = useMfCan('mf.samity.manage');
  const [branchId, setBranchId] = useState(branches.length === 1 ? branches[0]!.id : '');
  const [q, setQ] = useState('');
  const [status, setStatus] = useState<Status>('all');
  const [edit, setEdit] = useState<MfSamity | 'new' | null>(null);
  const [toggle, setToggle] = useState<MfSamity | null>(null);
  // every branch the user works in when none is picked ("select branch" narrows it); no branch list = the server's own scope
  const scope = branchId ? [branchId] : branches.length ? branches.map((b) => b.id) : undefined;
  const res = useSamities({ branchIds: scope });
  const searched = useMemo(() => (res.data ?? []).filter((s) => matchesSamity(s, q)), [res.data, q]);
  const n = { all: searched.length, active: searched.filter((s) => s.active).length, inactive: searched.filter((s) => !s.active).length };
  const rows = searched.filter((s) => status === 'all' || (status === 'active' ? s.active : !s.active));

  const columns: Column<MfSamity>[] = [
    { id: 'code', header: t('cols.code'), priority: 1, mobile: 'subtitle', cell: (s) => <span className="font-mono text-xs">{s.code}</span> },
    { id: 'name', header: t('cols.name'), priority: 1, mobile: 'title', cell: (s) => <span className="font-medium">{s.name.bn}{s.name.en ? <span className="ms-2 text-xs font-normal text-fg-tertiary">{s.name.en}</span> : null}</span> },
    { id: 'branch', header: t('cols.branch'), priority: 2, mobile: 'meta', cell: (s) => <span>{s.branch.code}<span className="ms-1 text-fg-tertiary">{pickText(s.branch.name)}</span></span> },
    { id: 'members', header: t('cols.members'), priority: 2, align: 'end', mobile: 'meta', cell: (s) => <span className="tabular">{formatNumber(s.memberCount)}</span> },
    { id: 'users', header: t('cols.users'), priority: 2, align: 'end', mobile: 'meta', cell: (s) => <span className="tabular">{formatNumber(s.userCount)}</span> },
    { id: 'status', header: t('cols.status'), priority: 1, mobile: 'badges', cell: (s) => <Badge tone={s.active ? 'success' : 'neutral'} icon={s.active ? CircleCheck : CirclePause}>{s.active ? t('status.active') : t('status.inactive')}</Badge> },
    ...(canManage ? [{
      id: 'actions', header: t('cols.actions'), priority: 1 as const, align: 'end' as const, mobile: 'amount' as const, hideable: false,
      cell: (s: MfSamity) => (
        <DropdownMenu>
          <DropdownTrigger asChild>
            <Button variant="ghost" size="icon" aria-label={t('actionsFor', { name: `${s.code} ${s.name.bn}` })}><Ellipsis className="size-4" aria-hidden /></Button>
          </DropdownTrigger>
          <DropdownContent>
            <DropdownItem onSelect={() => setEdit(s)}><Pencil className="size-4 text-fg-tertiary" aria-hidden />{t('edit')}</DropdownItem>
            <DropdownItem className={s.active ? 'text-danger' : 'text-success'} onSelect={() => setToggle(s)}><Power className="size-4" aria-hidden />{s.active ? t('deactivate') : t('activate')}</DropdownItem>
          </DropdownContent>
        </DropdownMenu>
      ),
    }] : []),
  ];

  const filtered = !!q.trim() || status !== 'all';
  const newButton = canManage && branches.length ? <Button variant="primary" onClick={() => setEdit('new')}><Plus className="size-4" aria-hidden />{t('new')}</Button> : undefined;
  const empty = filtered && (res.data?.length ?? 0) > 0
    ? <EmptyState icon={Network} title={t('empty.noMatchTitle')} body={t('empty.noMatchBody')} />
    : <EmptyState icon={Network} title={t(branchId ? 'empty.branchTitle' : 'empty.allTitle')} body={t(!branches.length ? 'empty.noBranchBody' : branchId ? 'empty.branchBody' : 'empty.allBody')} action={canManage ? newButton : undefined} />;

  return (
    <>
      <PageHeader title={t('title')} actions={newButton}>
        <span>{t('subtitle')}</span>
      </PageHeader>
      <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-end">
        <div className="sm:w-64">
          <label htmlFor="samity-branch" className="mb-1 block text-xs font-medium text-fg-secondary">{t('branchFilter')}</label>
          <Select id="samity-branch" value={branchId} onChange={(e) => setBranchId(e.target.value)}>
            <option value="">{t('allBranches')}</option>
            {branches.map((b) => <option key={b.id} value={b.id}>{b.code} · {pickText(b.name)}</option>)}
          </Select>
        </div>
        <SearchInput value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('search')} aria-label={t('search')} className="sm:w-72" />
      </div>
      <div className="mb-3 flex flex-wrap gap-2" role="group" aria-label={t('statusGroup')}>
        {(['all', 'active', 'inactive'] as const).map((k) => (
          <FilterChip key={k} selected={status === k} count={formatNumber(n[k])} onClick={() => setStatus(k)}>{t(`show.${k}`)}</FilterChip>
        ))}
      </div>
      <DataTable
        tableId="mf-samities"
        caption={t('caption')}
        columns={columns}
        rows={res.data ? rows : undefined}
        rowKey={(s) => s.id}
        loading={res.isLoading}
        error={res.error}
        onRetry={res.refetch}
        empty={empty}
      />
      {edit ? <SamityDialog samity={edit === 'new' ? null : edit} branches={branches} defaultBranchId={branchId} onClose={() => setEdit(null)} /> : null}
      {toggle ? <SamityStatusDialog samity={toggle} onClose={() => setToggle(null)} /> : null}
    </>
  );
}
