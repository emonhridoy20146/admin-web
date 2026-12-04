'use client';
import Link from 'next/link';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Plus } from 'lucide-react';
import { MfPage } from '@/features/mf-session';
import { useMfCan } from '@/shared/auth/mf-session';
import { PageHeader } from '@/shared/ui/page';
import { Button } from '@/shared/ui/button';
import { Select, SearchInput } from '@/shared/ui/form';
import { FilterChip } from '@/shared/ui/primitives';
import { ErrorBanner, Skeleton } from '@/shared/ui/feedback';
import { MoneyText } from '@/shared/ui/money';
import { Checkbox } from '@/shared/ui/primitives';
import { ReasonDialog } from '@/shared/ui/reason-dialog';
import { formatNumber, pickText } from '@/shared/lib/format';
import { useMfSession } from '@/shared/auth/mf-session';
import { mfApi, unwrapMf } from '@/shared/api/mf-client';
import { useQuery } from '@tanstack/react-query';
import { useCustomerMutations, useCustomers } from '../api/hooks';
import { PayBadge } from '../components/pay-badge';

const PAY = ['bad', 'missedMany', 'missedOne', 'dueToday', 'onTrack', 'paidOff'] as const;
const PAGE = 100;

export function CustomersPage() {
  return <MfPage permission="mf.customer.view" flag="mf.module.customers"><Inner /></MfPage>;
}

function Inner() {
  const { t } = useTranslation('mf-customers');
  const me = useMfSession((s) => s.me);
  const canCreate = useMfCan('mf.customer.create');
  const canAssign = useMfCan('mf.customer.edit');
  const [q, setQ] = useState('');
  const [branchId, setBranchId] = useState('');
  const [pay, setPay] = useState<string[]>([]);
  const [flags, setFlags] = useState({ dueToday: false, overdue: false, maturedUnpaid: false, noLocation: false });
  const [sort, setSort] = useState('');
  const [page, setPage] = useState(0);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [assign, setAssign] = useState(false);
  const [assignee, setAssignee] = useState('');
  const staff = useQuery({ queryKey: ['mf-customers', 'staff'], enabled: canAssign, queryFn: () => unwrapMf(mfApi.GET('/mf/users', { params: { query: { role: 'mf_field_staff', limit: 100 } as never } })) });
  const m = useCustomerMutations();
  const res = useCustomers({ q: q || undefined, branchId: branchId || undefined, payState: pay, ...Object.fromEntries(Object.entries(flags).filter(([, v]) => v)), sort: sort || undefined, offset: page * PAGE, limit: PAGE });
  const toggle = (k: keyof typeof flags) => { setFlags((f) => ({ ...f, [k]: !f[k] })); setPage(0); };
  const total = res.data?.total ?? 0;
  return (
    <>
      <PageHeader title={t('title')} actions={canCreate ? <Link href="/mf/customers/new/"><Button><Plus className="size-4" />{t('new')}</Button></Link> : undefined}>
        <span>{res.data?.totals ? `${t('subtitle')} · ${formatNumber(res.data.totals.customers ?? 0)}` : t('subtitle')}</span>
      </PageHeader>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <SearchInput value={q} onChange={(e) => { setQ(e.target.value); setPage(0); }} placeholder={t('search')} aria-label={t('search')} className="w-72" />
        <Select value={branchId} onChange={(e) => { setBranchId(e.target.value); setPage(0); }} aria-label={t('branch')}>
          <option value="">{t('allBranches')}</option>
          {(me?.branches ?? []).map((b) => <option key={b.id} value={b.id}>{b.code} · {pickText(b.name)}</option>)}
        </Select>
        <Select value={sort} onChange={(e) => { setSort(e.target.value); setPage(0); }} aria-label={t('sort')}>
          <option value="">{t('sorts.default')}</option>
          <option value="-daysOverdue">{t('sorts.overdue')}</option>
          <option value="-outstandingPoisha">{t('sorts.outstanding')}</option>
          <option value="name">{t('sorts.name')}</option>
        </Select>
      </div>
      <div className="mb-3 flex flex-wrap gap-2">
        {PAY.map((p) => <FilterChip key={p} selected={pay.includes(p)} onClick={() => { setPay((c) => (c.includes(p) ? c.filter((x) => x !== p) : [...c, p])); setPage(0); }}>{t(`pay.${p}`)}</FilterChip>)}
        {(['dueToday', 'overdue', 'maturedUnpaid', 'noLocation'] as const).map((k) => <FilterChip key={k} selected={flags[k]} onClick={() => toggle(k)}>{t(`filters.${k}`)}</FilterChip>)}
      </div>
      {res.error ? <ErrorBanner error={res.error} onRetry={() => res.refetch()} /> : null}
      {canAssign && picked.size > 0 ? (
        <div className="mb-2 flex items-center gap-2 rounded-md border border-line bg-surface-sunken px-3 py-2 text-sm">
          <span>{t('selected', { count: picked.size })}</span>
          <Button size="sm" onClick={() => setAssign(true)}>{t('assign')}</Button>
          <Button size="sm" variant="ghost" onClick={() => setPicked(new Set())}>{t('clear')}</Button>
        </div>
      ) : null}
      {res.isLoading ? <Skeleton className="h-64 w-full" /> : (
        <div className="overflow-x-auto rounded-md border border-line bg-surface shadow-e1">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-line bg-surface-sunken text-xs uppercase tracking-wide text-fg-tertiary">
              <tr>{canAssign ? <th className="w-10 px-3 py-2" /> : null}{['code', 'name', 'branch', 'phone', 'outstanding', 'arrears', 'overdue', 'state'].map((h) => <th key={h} className="px-3 py-2 font-medium">{t(`cols.${h}`)}</th>)}</tr>
            </thead>
            <tbody className="divide-y divide-line">
              {(res.data?.items ?? []).map((c) => (
                <tr key={c.id} className="hover:bg-surface-sunken">
                  {canAssign ? <td className="px-3 py-2"><Checkbox checked={picked.has(c.id)} aria-label={pickText(c.name)} onCheckedChange={(v) => setPicked((s) => { const n = new Set(s); if (v) n.add(c.id); else n.delete(c.id); return n; })} /></td> : null}
                  <td className="px-3 py-2 font-mono text-xs">{c.code}</td>
                  <td className="px-3 py-2"><Link className="font-medium text-primary hover:underline" href={`/mf/customers/view/?id=${c.id}`}>{pickText(c.name)}</Link><div className="text-xs text-fg-tertiary">{c.fatherName}</div></td>
                  <td className="px-3 py-2">{c.branch.code}</td>
                  <td className="px-3 py-2 font-mono text-xs">{c.phone}</td>
                  <td className="px-3 py-2"><MoneyText poisha={c.totals.outstandingPoisha} /></td>
                  <td className="px-3 py-2"><MoneyText poisha={c.totals.arrearsPoisha} /></td>
                  <td className="px-3 py-2">{c.totals.daysOverdue ? formatNumber(c.totals.daysOverdue) : '—'}</td>
                  <td className="px-3 py-2"><PayBadge state={c.payState} /></td>
                </tr>
              ))}
            </tbody>
          </table>
          {res.data?.items.length ? null : <p className="p-4 text-sm text-fg-tertiary">{t('empty')}</p>}
        </div>
      )}
      <div className="mt-3 flex items-center justify-between text-sm text-fg-secondary">
        <span>{t('page', { from: formatNumber(total ? page * PAGE + 1 : 0), to: formatNumber(Math.min(total, (page + 1) * PAGE)), total: formatNumber(total) })}</span>
        <span className="flex gap-2">
          <Button size="sm" variant="secondary" disabled={page === 0} onClick={() => setPage((p) => p - 1)}>{t('prev')}</Button>
          <Button size="sm" variant="secondary" disabled={(page + 1) * PAGE >= total} onClick={() => setPage((p) => p + 1)}>{t('next')}</Button>
        </span>
      </div>
      <ReasonDialog
        open={assign}
        onOpenChange={setAssign}
        title={t('assign')}
        description={<Select value={assignee} onChange={(e) => setAssignee(e.target.value)} aria-label={t('assignee')}><option value="">{t('unassign')}</option>{(staff.data?.items ?? []).map((u) => <option key={u.id} value={u.id}>{pickText(u.name)}</option>)}</Select>}
        minLength={0}
        confirmLabel={t('assign')}
        onSubmit={async () => { await m.assignBulk.mutateAsync({ customerIds: [...picked], assigneeId: assignee || null }); setPicked(new Set()); }}
      />
    </>
  );
}
