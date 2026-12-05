'use client';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Info, Pencil, ShieldAlert, Users } from 'lucide-react';
import { MfPage } from '@/features/mf-session';
import { useMfCan, useMfSession } from '@/shared/auth/mf-session';
import { useUi } from '@/shared/lib/ui-store';
import { formatNumber, pickText } from '@/shared/lib/format';
import { oneOf, useUrlState } from '@/shared/lib/url-state';
import { PageHeader } from '@/shared/ui/page';
import { Card } from '@/shared/ui/card';
import { Badge } from '@/shared/ui/badge';
import { Avatar, Tabs, TabsContent, TabsList, TabsTrigger } from '@/shared/ui/primitives';
import { EmptyState, ErrorBanner, Skeleton } from '@/shared/ui/feedback';
import { Select, SearchInput } from '@/shared/ui/form';
import { Button } from '@/shared/ui/button';
import { ReasonDialog } from '@/shared/ui/reason-dialog';
import { StagedBar } from '@/shared/ui/staged-bar';
import { PartialSaveError, useBranches, useEffective, usePermissionCatalog, useSetOverrides, useUsers } from '../api/hooks';
import { BRANCH_ROLES, grantsMore, groupPermissions, isNever, lockFor, resolveEffect, roleDefault, toChanges, userOverrides, type Effect, type PermGroup, type PermissionDef } from '../model/permissions';
import { AllowedText, usePermText } from '../components/permission-parts';
import { RoleMatrix, Legend } from '../components/role-matrix';
import { OverrideEditor } from '../components/override-editor';

const TABS = ['roles', 'user', 'branch'] as const;

export function PermissionsPage() {
  return <MfPage permission="mf.rbac.view"><Inner /></MfPage>;
}

function Inner() {
  const { t } = useTranslation('mf-admin');
  const url = useUrlState();
  const tab = oneOf(url.get('tab'), TABS, url.get('user') ? 'user' : 'roles');
  const cat = usePermissionCatalog();
  const catalog = useMemo(() => cat.data?.items ?? [], [cat.data]);
  const groups = useMemo(() => groupPermissions(catalog), [catalog]);
  const loading = cat.isLoading;
  return (
    <>
      <PageHeader title={t('permissions.title')}><span>{t('permissions.subtitle')}</span></PageHeader>
      {cat.error ? <ErrorBanner error={cat.error} onRetry={() => cat.refetch()} className="mb-4" /> : null}
      <Tabs value={tab} onValueChange={(v) => url.set({ tab: v === 'roles' ? null : v })}>
        <TabsList className="mb-5">
          {TABS.map((x) => <TabsTrigger key={x} value={x}>{t(`permissions.tabs.${x}`)}</TabsTrigger>)}
        </TabsList>
        <TabsContent value="roles">{loading ? <Skeleton className="h-96 w-full rounded-md" /> : <RoleMatrix groups={groups} catalog={catalog} />}</TabsContent>
        <TabsContent value="user">{loading ? <Skeleton className="h-96 w-full rounded-md" /> : <UserTab groups={groups} catalog={catalog} />}</TabsContent>
        <TabsContent value="branch">{loading ? <Skeleton className="h-96 w-full rounded-md" /> : <BranchTab groups={groups} />}</TabsContent>
      </Tabs>
    </>
  );
}

type Change = { key: string; effect: Effect; from: Effect };

/** Staged edits that survive until saved; cleared when the target changes. */
function useStaged(target: unknown) {
  const [staged, setStaged] = useState<Record<string, Effect>>({});
  useEffect(() => setStaged({}), [target]);
  return [staged, setStaged] as const;
}

/** What will change, in words and icons: from -> to, and the access that results. A warning when access grows. */
function DiffList({ changes, baseOf, labelOf }: { changes: Change[]; baseOf: (key: string) => boolean; labelOf: (key: string) => string }) {
  const { t } = useTranslation('mf-admin');
  const more = changes.filter((c) => grantsMore(c, baseOf(c.key))).length;
  return (
    <div className="space-y-3">
      {more > 0 && (
        <p className="flex items-start gap-2 rounded-sm bg-warning-bg px-3 py-2 text-sm text-warning" role="note"><ShieldAlert className="mt-0.5 size-4 shrink-0" aria-hidden />{t('permissions.diffRisk', { n: formatNumber(more) })}</p>
      )}
      <ul className="max-h-60 divide-y divide-line overflow-y-auto rounded-sm border border-line bg-surface-subtle" aria-label={t('permissions.reviewTitleOne')} data-testid="perm-diff">
        {changes.map((c) => {
          const base = baseOf(c.key);
          return (
            <li key={c.key} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-3 py-2 text-sm">
              <span className="min-w-0">
                <span className="block font-medium text-fg">{labelOf(c.key)}</span>
                <span className="block font-mono text-xs text-fg-tertiary">{c.key}</span>
              </span>
              {c.from === c.effect ? <span className="text-xs font-medium text-fg">{t('permissions.exceptionRemoved')}</span> : (
              <span className="flex flex-wrap items-center gap-x-2 text-xs text-fg-secondary">
                <span>{t(`permissions.effect.${c.from}`)}</span>
                <span aria-hidden>→</span>
                <span className="font-medium text-fg">{t(`permissions.effect.${c.effect}`)}</span>
                <span className="mx-1 text-fg-tertiary" aria-hidden>·</span>
                <AllowedText allowed={resolveEffect(c.from, base)} />
                <span aria-hidden>→</span>
                <AllowedText allowed={resolveEffect(c.effect, base)} />
              </span>)}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** Save bar + review dialog with the diff and the mandatory reason (the server needs one for every override). */
function SaveFlow({ changes, scopeText, baseOf, onSave, onSaved, onPartial, onDiscard }: {
  changes: Change[];
  scopeText: string;
  baseOf: (key: string) => boolean;
  onSave: (changes: Change[], reason: string) => Promise<unknown>;
  onSaved: () => void;
  onPartial: (done: number) => void;
  onDiscard: () => void;
}) {
  const { t } = useTranslation('mf-admin');
  const text = usePermText();
  const [open, setOpen] = useState(false);
  const catalogLabel = (key: string) => text.label({ key } as PermissionDef);
  return (
    <>
      <StagedBar label={changes.length ? t('permissions.staged', { count: changes.length, n: formatNumber(changes.length) }) : null} discardLabel={t('permissions.discard')} saveLabel={t('permissions.review')} onDiscard={onDiscard} onSave={() => setOpen(true)} />
      <ReasonDialog
        open={open}
        onOpenChange={setOpen}
        title={changes.length === 1 ? t('permissions.reviewTitleOne') : t('permissions.reviewTitle', { n: formatNumber(changes.length) })}
        description={scopeText}
        minLength={5}
        confirmLabel={t('permissions.confirm')}
        errorText={(e) => (e instanceof PartialSaveError ? t('permissions.savePartial', { done: formatNumber(e.done), total: formatNumber(e.total) }) : null)}
        onSubmit={async ({ reason }) => {
          try {
            await onSave(changes, reason);
          } catch (e) {
            if (e instanceof PartialSaveError) onPartial(e.done);
            throw e;
          }
          onSaved();
          toast.success(t('permissions.saved', { count: changes.length, n: formatNumber(changes.length) }));
        }}
      >
        <DiffList changes={changes} baseOf={baseOf} labelOf={catalogLabel} />
        <p className="text-xs text-fg-secondary">{t('permissions.reasonNote')}</p>
      </ReasonDialog>
    </>
  );
}

function ViewOnly() {
  const { t } = useTranslation('mf-admin');
  return <p className="mb-3 flex items-start gap-2 rounded-sm bg-info-bg px-3 py-2 text-sm text-info" role="note"><Info className="mt-0.5 size-4 shrink-0" aria-hidden />{t('permissions.viewOnly')}</p>;
}

function UserTab({ groups, catalog }: { groups: PermGroup[]; catalog: PermissionDef[] }) {
  const { t } = useTranslation('mf-admin');
  const locale = useUi((s) => s.locale);
  const url = useUrlState();
  const canManage = useMfCan('mf.rbac.manage');
  const meId = useMfSession((s) => s.me?.id);
  const userId = url.get('user') || null;
  const users = useUsers({});
  const u = users.data?.items.find((x) => x.id === userId);
  const eff = useEffective(userId);
  const current = useMemo(() => userOverrides(eff.data?.items), [eff.data]);
  const byKey = useMemo(() => Object.fromEntries((eff.data?.items ?? []).map((e) => [e.key, e])), [eff.data]);
  const [staged, setStaged] = useStaged(userId);
  const save = useSetOverrides();
  const changes = toChanges(current, staged);
  const baseOf = (key: string) => {
    const e = byKey[key];
    const p = catalog.find((x) => x.key === key);
    return e && e.source !== 'user' ? e.allowed : !!p && roleDefault(p, u?.role);
  };

  if (!userId) return <UserPicker onPick={(id) => url.set({ user: id, tab: 'user' })} />;
  const name = u ? pickText(u.name, locale) : '';
  return (
    <>
      <Card className="mb-4 flex flex-wrap items-center gap-3 p-4">
        {u ? <Avatar name={name} className="size-10 text-sm" /> : <Skeleton className="size-10 rounded-full" />}
        <div className="min-w-[13rem] flex-1">
          <div className="truncate font-semibold text-fg" lang={locale}>{u ? name : <Skeleton className="h-5 w-40" />}</div>
          {u && eff.data && (
            <div className="mt-1 flex flex-wrap gap-2">
              <Badge tone="success">{t('permissions.summaryAllowed', { n: formatNumber(eff.data.items.filter((e) => e.allowed).length), total: formatNumber(eff.data.items.length) })}</Badge>
              <Badge tone="info" icon={Pencil}>{t('permissions.summaryOverrides', { n: formatNumber(Object.keys(current).length) })}</Badge>
            </div>
          )}
          {u && <div className="text-sm text-fg-secondary">{t('permissions.userLine', { code: u.employeeCode ?? '', role: t(`roles.${u.role}`, { defaultValue: u.role }) })}</div>}
        </div>
        <Button variant="secondary" className="min-h-11 w-full sm:w-auto" onClick={() => url.set({ user: null })}>{t('permissions.changeUser')}</Button>
      </Card>
      {!canManage && <ViewOnly />}
      <p className="mb-3 flex items-start gap-2 text-sm text-fg-secondary"><Info className="mt-0.5 size-4 shrink-0" aria-hidden />{t('permissions.userNotice')}</p>
      <Legend extra />
      {eff.error ? <ErrorBanner error={eff.error} onRetry={() => eff.refetch()} className="mb-3" /> : null}
      {eff.isLoading || !u ? (
        users.error ? <ErrorBanner error={users.error} onRetry={() => users.refetch()} /> : <Skeleton className="h-96 w-full rounded-md" />
      ) : (
        <OverrideEditor
          groups={groups}
          readOnly={!canManage}
          row={(p) => ({ base: baseOf(p.key), current: current[p.key] ?? 'inherit', staged: staged[p.key], source: byKey[p.key]?.source, lock: lockFor(p, u.role, userId === meId), role: u.role })}
          onStage={(key, e) => setStaged((s) => ({ ...s, [key]: e }))}
          onReset={(key) => setStaged((s) => ({ ...s, [key]: 'inherit' }))}
        />
      )}
      <SaveFlow
        changes={changes}
        baseOf={baseOf}
        scopeText={t('permissions.scopeUser', { name, role: u ? t(`roles.${u.role}`) : '' })}
        onSave={(c, reason) => save.mutateAsync({ scope: 'user', id: userId, changes: c.map(({ key, effect }) => ({ key, effect })), reason })}
        onSaved={() => setStaged({})}
        onPartial={(done) => setStaged((s) => { const n = { ...s }; for (const c of changes.slice(0, done)) delete n[c.key]; return n; })}
        onDiscard={() => setStaged({})}
      />
    </>
  );
}

function UserPicker({ onPick }: { onPick: (id: string) => void }) {
  const { t } = useTranslation('mf-admin');
  const locale = useUi((s) => s.locale);
  const [q, setQ] = useState('');
  const [debounced, setDebounced] = useState('');
  useEffect(() => {
    const id = setTimeout(() => setDebounced(q.trim()), 250);
    return () => clearTimeout(id);
  }, [q]);
  const res = useUsers({ q: debounced || undefined });
  const items = res.data?.items ?? [];
  return (
    <Card className="mx-auto max-w-xl p-6">
      <h2 className="text-md font-semibold text-fg">{t('permissions.pickUser')}</h2>
      <p className="mb-4 text-sm text-fg-secondary">{t('permissions.pickUserHint')}</p>
      <SearchInput value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('permissions.searchUser')} aria-label={t('permissions.searchUser')} autoFocus />
      {res.error ? <ErrorBanner error={res.error} onRetry={() => res.refetch()} className="mt-3" /> : null}
      <ul className="mt-3 max-h-96 divide-y divide-line overflow-y-auto rounded-sm border border-line" aria-live="polite">
        {res.isLoading && <li className="p-3"><Skeleton className="h-5 w-48" /></li>}
        {items.map((u) => (
          <li key={u.id}>
            <button type="button" onClick={() => onPick(u.id)} className="flex min-h-12 w-full items-center gap-3 px-3 py-2 text-start hover:bg-surface-hover focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary">
              <Avatar name={pickText(u.name, locale)} />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium text-fg" lang={locale}>{pickText(u.name, locale)}</span>
                <span className="block text-xs text-fg-secondary">{t('permissions.userLine', { code: u.employeeCode ?? '', role: t(`roles.${u.role}`, { defaultValue: u.role }) })}</span>
              </span>
            </button>
          </li>
        ))}
        {res.data && items.length === 0 && <li><EmptyState icon={Users} title={t('permissions.noUsers')} /></li>}
      </ul>
    </Card>
  );
}

function BranchTab({ groups }: { groups: PermGroup[] }) {
  const { t } = useTranslation('mf-admin');
  const locale = useUi((s) => s.locale);
  const canManage = useMfCan('mf.rbac.manage');
  const url = useUrlState();
  const branches = useBranches();
  const list = branches.data?.items ?? [];
  const branchId = url.get('b') || list[0]?.id || '';
  const role = oneOf(url.get('role'), BRANCH_ROLES, 'mf_field_staff');
  const holders = useUsers({ role, branchId: branchId || undefined });
  const [staged, setStaged] = useStaged(`${branchId}:${role}`);
  const save = useSetOverrides();
  const catalogByKey = useMemo(() => new Map(groups.flatMap((g) => g.perms).map((p) => [p.key, p])), [groups]);
  const changes: Change[] = Object.entries(staged).map(([key, effect]) => ({ key, effect, from: 'inherit' as Effect }));
  const baseOf = (key: string) => { const p = catalogByKey.get(key); return !!p && roleDefault(p, role); };
  const branch = list.find((b) => b.id === branchId);
  const n = holders.data?.items.length ?? 0;

  return (
    <>
      {!canManage && <ViewOnly />}
      <div className="mb-3 flex flex-col gap-3 sm:flex-row sm:items-end">
        <label className="flex flex-col gap-1.5 text-sm font-medium">
          {t('permissions.branch')}
          <Select value={branchId} onChange={(e) => url.set({ b: e.target.value })} className="sm:w-64">
            {list.map((b) => <option key={b.id} value={b.id}>{`${pickText(b.name, locale)} · ${b.code}`}</option>)}
          </Select>
        </label>
        <label className="flex flex-col gap-1.5 text-sm font-medium">
          {t('permissions.role')}
          <Select value={role} onChange={(e) => url.set({ role: e.target.value })} className="sm:w-56">
            {BRANCH_ROLES.map((r) => <option key={r} value={r}>{t(`roles.${r}`)}</option>)}
          </Select>
        </label>
        <span className="inline-flex items-center gap-1.5 pb-2 text-sm text-fg-secondary sm:ms-auto" aria-live="polite">
          <Users className="size-4" aria-hidden />
          {holders.isLoading ? <Skeleton className="h-4 w-32" /> : n ? t('permissions.affects', { n: formatNumber(n) }) : t('permissions.affectsNone')}
        </span>
      </div>
      <p className="mb-3 flex items-start gap-2 text-sm text-fg-secondary"><Info className="mt-0.5 size-4 shrink-0" aria-hidden />{t('permissions.branchNotice')}</p>
      <Legend extra />
      {branches.error ? <ErrorBanner error={branches.error} onRetry={() => branches.refetch()} /> : null}
      {branches.isLoading ? <Skeleton className="h-96 w-full rounded-md" /> : (
        <OverrideEditor
          groups={groups}
          unknownCurrent
          readOnly={!canManage}
          resetLabel={t('permissions.discard')}
          row={(p) => ({ base: roleDefault(p, role), current: 'inherit', staged: staged[p.key], lock: isNever(p, role) ? { kind: 'never' } : null, role })}
          onStage={(key, e) => setStaged((s) => ({ ...s, [key]: e }))}
          onReset={(key) => setStaged((s) => { const x = { ...s }; delete x[key]; return x; })}
        />
      )}
      <SaveFlow
        changes={changes}
        baseOf={baseOf}
        scopeText={t('permissions.scopeBranch', { role: t(`roles.${role}`), branch: pickText(branch?.name, locale) })}
        onSave={(c, reason) => save.mutateAsync({ scope: 'branch', id: branchId, role, changes: c.map(({ key, effect }) => ({ key, effect })), reason })}
        onSaved={() => setStaged({})}
        onPartial={(done) => setStaged((s) => { const x = { ...s }; for (const c of changes.slice(0, done)) delete x[c.key]; return x; })}
        onDiscard={() => setStaged({})}
      />
    </>
  );
}
