'use client';
import { Fragment, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Info, Search } from 'lucide-react';
import { formatNumber } from '@/shared/lib/format';
import { Select } from '@/shared/ui/form';
import { EmptyState } from '@/shared/ui/feedback';
import { cellState, ROLES, type CellState, type PermGroup, type PermissionDef } from '../model/permissions';
import { CatalogToolbar, GroupHeader, LockNote, StateBadge, useCatalogView, usePermText } from './permission-parts';

const STATES: CellState[] = ['on', 'off', 'never', 'protected'];

export function Legend({ extra }: { extra?: boolean }) {
  const { t } = useTranslation('mf-admin');
  return (
    <ul className="mb-3 flex flex-wrap items-center gap-x-5 gap-y-2" aria-label={t('permissions.legend.title')}>
      {STATES.map((s) => (
        <li key={s} className="flex items-center gap-2 text-xs text-fg-secondary">
          <StateBadge state={s} hint={false} />
          <span>{t(`permissions.legend.${s}`)}</span>
        </li>
      ))}
      {extra ? <li className="flex items-center gap-2 text-xs text-fg-secondary"><span className="inline-block h-4 w-1 rounded-full bg-primary" aria-hidden />{t('permissions.legend.changed')}</li> : null}
    </ul>
  );
}

/** Role x permission matrix (wide screens) and a per-role list (phones). Role defaults are read only: the system fixes them. */
export function RoleMatrix({ groups, catalog }: { groups: PermGroup[]; catalog: PermissionDef[] }) {
  const { t } = useTranslation('mf-admin');
  const text = usePermText();
  const view = useCatalogView();
  const [roleFilter, setRoleFilter] = useState<'all' | (typeof ROLES)[number]>('all');
  const [mobileRole, setMobileRole] = useState<(typeof ROLES)[number]>('mf_branch_manager');
  const uid = useId();
  const roles = roleFilter === 'all' ? ROLES : ROLES.filter((r) => r === roleFilter);
  const shown = groups.map((g) => ({ ...g, perms: g.perms.filter((p) => view.matches(p)) })).filter((g) => g.perms.length > 0);
  const allowedCount = (r: string) => catalog.filter((p) => ['on', 'protected'].includes(cellState(p, r))).length;
  const mobileId = (g: string) => `${uid}-m-${g}`;
  const deskId = (g: string) => `${uid}-d-${g}`;

  return (
    <>
      <p className="mb-3 flex items-start gap-2 text-sm text-fg-secondary"><Info className="mt-0.5 size-4 shrink-0" aria-hidden />{t('permissions.matrixNote')}</p>
      <CatalogToolbar view={view} groups={groups}>
        <label className="hidden flex-col gap-1.5 text-sm font-medium sm:flex">
          {t('permissions.roleFilter')}
          <Select value={roleFilter} onChange={(e) => setRoleFilter(e.target.value as typeof roleFilter)} className="sm:w-52">
            <option value="all">{t('permissions.allRoles')}</option>
            {ROLES.map((r) => <option key={r} value={r}>{t(`roles.${r}`)}</option>)}
          </Select>
        </label>
        <label className="flex flex-col gap-1.5 text-sm font-medium sm:hidden">
          {t('permissions.mobileRole')}
          <Select value={mobileRole} onChange={(e) => setMobileRole(e.target.value as typeof mobileRole)}>
            {ROLES.map((r) => <option key={r} value={r}>{t(`roles.${r}`)}</option>)}
          </Select>
        </label>
      </CatalogToolbar>
      <Legend />
      {shown.length === 0 ? (
        <EmptyState icon={Search} title={t('permissions.noMatch')} />
      ) : (
        <>
          {/* wide: matrix with sticky header row and sticky first column */}
          <div className="scrollbar-thin relative hidden max-h-[calc(100vh-17rem)] min-h-64 overflow-auto rounded-md border border-line bg-surface shadow-e1 sm:block" data-testid="perm-matrix">
            <table className="w-full border-separate border-spacing-0 text-sm">
              <caption className="sr-only">{t('permissions.tabs.roles')}</caption>
              <thead>
                <tr>
                  <th scope="col" className="sticky start-0 top-0 z-30 w-[22rem] min-w-[16rem] border-b border-line bg-surface-subtle px-4 py-2.5 text-start text-xs font-medium text-fg-secondary">{t('permissions.col.permission')}</th>
                  {roles.map((r) => (
                    <th key={r} scope="col" className="sticky top-0 z-20 min-w-36 border-b border-line bg-surface-subtle px-3 py-2.5 text-start text-xs font-medium text-fg-secondary">
                      <span className="block text-sm font-semibold text-fg">{t(`roles.${r}`)}</span>
                      <span className="tabular block font-normal">{formatNumber(allowedCount(r))} / {formatNumber(catalog.length)} {t('permissions.state.on').toLowerCase()}</span>
                    </th>
                  ))}
                </tr>
              </thead>
              {shown.map((g) => (
                <Fragment key={g.group}>
                  <tbody>
                    <tr>
                      <th scope="rowgroup" colSpan={roles.length + 1} className="border-b border-line bg-surface-sunken p-0 text-start">
                        <div className="sticky start-0 w-[min(100%,calc(100vw-3rem))] max-w-[30rem]">
                          <GroupHeader group={g.group} count={g.perms.length} open={view.isOpen(g.group)} onToggle={() => view.toggle(g.group)} panelId={deskId(g.group)} />
                        </div>
                      </th>
                    </tr>
                  </tbody>
                  <tbody id={deskId(g.group)} hidden={!view.isOpen(g.group)}>
                    {g.perms.map((p) => (
                      <tr key={p.key} data-testid={`perm-row-${p.key}`} className="group">
                        <th scope="row" className="sticky start-0 z-10 border-b border-line bg-surface px-4 py-2.5 text-start font-normal group-hover:bg-surface-hover">
                          <span className="block font-medium text-fg">{text.label(p)}</span>
                          <span className="block text-xs text-fg-secondary">{text.desc(p)}</span>
                          <span className="block font-mono text-xs text-fg-tertiary">{p.key}</span>
                        </th>
                        {roles.map((r) => (
                          <td key={r} className="border-b border-line px-3 py-2.5 align-middle group-hover:bg-surface-hover">
                            <StateBadge state={cellState(p, r)} role={r} />
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </Fragment>
              ))}
            </table>
          </div>

          {/* phone: one role at a time as a list */}
          <div className="space-y-3 sm:hidden" data-testid="perm-role-list">
            <p className="text-sm text-fg-secondary"><span className="tabular font-medium text-fg">{formatNumber(allowedCount(mobileRole))} / {formatNumber(catalog.length)}</span> {t('permissions.state.on').toLowerCase()} · {t(`roles.${mobileRole}`)}</p>
            {shown.map((g) => (
              <section key={g.group} className="overflow-hidden rounded-md border border-line bg-surface shadow-e1">
                <div className="bg-surface-sunken"><GroupHeader group={g.group} count={g.perms.length} open={view.isOpen(g.group)} onToggle={() => view.toggle(g.group)} panelId={mobileId(g.group)} /></div>
                <ul id={mobileId(g.group)} hidden={!view.isOpen(g.group)} className="divide-y divide-line">
                  {g.perms.map((p) => (
                    <li key={p.key} className="flex items-start gap-3 px-3 py-3">
                      <div className="min-w-0 flex-1">
                        <div className="font-medium text-fg">{text.label(p)}</div>
                        <div className="text-xs text-fg-secondary">{text.desc(p)}</div>
                        <div className="break-all font-mono text-xs text-fg-tertiary">{p.key}</div>
                        {cellState(p, mobileRole) === 'never' || cellState(p, mobileRole) === 'protected' ? <div className="mt-1"><LockNote lock={{ kind: cellState(p, mobileRole) as 'never' | 'protected' }} role={mobileRole} /></div> : null}
                      </div>
                      <div className="shrink-0"><StateBadge state={cellState(p, mobileRole)} role={mobileRole} hint={false} /></div>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        </>
      )}
    </>
  );
}
