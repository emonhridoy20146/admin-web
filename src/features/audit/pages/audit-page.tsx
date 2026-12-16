'use client';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Check, Copy, ScrollText, X } from 'lucide-react';
import { useBranches } from '@/features/shell';
import { cn } from '@/shared/lib/cn';
import { useUi } from '@/shared/lib/ui-store';
import { formatDateTime, formatRelative, pickText } from '@/shared/lib/format';
import { FEED_PRESETS } from '@/shared/lib/date-range';
import { oneOf, useUrlState } from '@/shared/lib/url-state';
import { PageHeader, DescList } from '@/shared/ui/page';
import { DataTable, useCursorPager, type Column } from '@/shared/ui/data-table';
import { EmptyState } from '@/shared/ui/feedback';
import { Badge } from '@/shared/ui/badge';
import { Avatar, Tooltip } from '@/shared/ui/primitives';
import { DateRangeFilter, useDateRange } from '@/shared/ui/date-range-filter';
import { Select } from '@/shared/ui/form';
import { StaffSelect } from '@/shared/ui/staff-select';
import { Button } from '@/shared/ui/button';
import { Drawer } from '@/shared/ui/overlay';
import { useAudit, type AuditEntry } from '../api/audit';
import { diffRows, show } from '../model/diff';

const GROUPS = ['user', 'rbac', 'settings', 'flag', 'collection', 'deposit', 'tag', 'handover', 'auth', 'location'] as const;
const ENTITIES = ['user', 'branch', 'settings', 'feature_flag', 'collection', 'deposit', 'customer', 'handover', 'session'] as const;

export function AuditPage() {
  const { t } = useTranslation('audit');
  const { t: tc } = useTranslation();
  const locale = useUi((s) => s.locale);
  useUi((s) => s.bnDigits);
  const url = useUrlState();
  // FR-W-068: the shared date filter (presets, custom range, Asia/Dhaka days, in the link; old `range=today|7d|30d|all`
  // links open as the same preset). The server filters by Asia/Dhaka business dates (contract 1.48.0 `from`/`to`), so
  // paging stays exact.
  const range = useDateRange({ presets: FEED_PRESETS, fallback: '7d', reset: ['cursor'] });
  const action = oneOf(url.get('action'), ['', ...GROUPS] as const, '');
  const entity = oneOf(url.get('entity'), ['', ...ENTITIES] as const, '');
  const entityId = url.get('entityId');
  const actorId = url.get('actor');
  const cursor = url.get('cursor');
  const [limit, setLimit] = useState(25);
  const q = useAudit({ from: range.from || undefined, to: range.to || undefined, action: action || undefined, entity: entity || undefined, entityId: entityId || undefined, actorId: actorId || undefined, cursor: cursor || undefined, limit });
  const pager = useCursorPager(cursor, (c) => url.set({ cursor: c }));
  const drawer = url.get('drawer');
  const drawerId = drawer.startsWith('audit:') ? drawer.slice(6) : null;
  const selected = q.data?.items?.find((a) => a.id === drawerId) ?? null;
  const reset = (patch: Record<string, string | null>) => (pager.reset(), url.set({ ...patch, cursor: null }));

  const actionLabel = (a: AuditEntry) => pickText(a.label, locale) || t(`actions.${a.action}`, { defaultValue: a.action ?? '' });
  /** What the entry is about in words (1.61.0 `target`): "Karim (FS014)"; the record kind when the server cannot name it. */
  const targetText = (a: AuditEntry) => {
    const name = a.target?.name ? pickText(a.target.name, locale) : '';
    const code = a.target?.code && a.target.code !== name ? a.target.code : '';
    return name ? (code ? `${name} (${code})` : name) : '';
  };
  const columns: Column<AuditEntry>[] = [
    {
      id: 'at', header: t('col.at'), priority: 1, mobile: 'meta', width: '150px',
      cell: (a) => (a.at ? <Tooltip content={formatDateTime(a.at)}><span tabIndex={0} className="whitespace-nowrap">{formatRelative(a.at)}</span></Tooltip> : '—'),
    },
    {
      id: 'actor', header: t('col.actor'), priority: 1, mobile: 'subtitle',
      cell: (a) => (
        <span className="flex min-w-0 items-center gap-2">
          <Avatar name={a.actor?.name ?? '?'} className="size-7 text-[10px]" />
          <span className="min-w-0">
            <span className="block truncate font-medium text-fg">{a.actor?.name}</span>
            {a.actor?.role && <span className="block text-xs text-fg-secondary">{tc(`role.${a.actor.role}`, { defaultValue: a.actor.role })}</span>}
          </span>
        </span>
      ),
    },
    {
      id: 'action', header: t('col.action'), priority: 1, mobile: 'title',
      cell: (a) => (
        <span className="min-w-0">
          <span className="block font-medium text-fg">{actionLabel(a)}</span>
          {a.summary ? <span className="line-clamp-2 block text-xs text-fg-secondary" data-testid="audit-summary">{pickText(a.summary, locale)}</span> : null}
        </span>
      ),
    },
    {
      id: 'entity', header: t('col.entity'), priority: 3,
      cell: (a) => (
        <span className="min-w-0">
          {targetText(a) ? <span className="block max-w-[220px] truncate text-fg" data-testid="audit-target">{targetText(a)}</span> : null}
          <span className="block text-xs text-fg-secondary">{t(`entities.${a.entity}`, { defaultValue: a.entity ?? '' })}</span>
        </span>
      ),
    },
    {
      id: 'reason', header: t('col.reason'), priority: 2, mobile: 'badges',
      cell: (a) => (a.reason ? <span className="line-clamp-2 max-w-[360px] text-fg-secondary">{a.reason}</span> : <span className="text-fg-tertiary">{t('noReason')}</span>),
    },
  ];

  return (
    <>
      <PageHeader title={t('title')} print>
        <span>{t('subtitle')}</span>
      </PageHeader>
      <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center">
        <DateRangeFilter value={range} onChange={(c, r) => (pager.reset(), range.set(c, r))} label={t('col.at')} />
        <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap lg:ms-auto">
          <StaffSelect everyone value={actorId} onChange={(id) => reset({ actor: id })} label={t('col.actor')} allLabel={t('allActors')} knownName={q.data?.items?.find((a) => a.actor?.id === actorId)?.actor?.name} className="col-span-2 w-full sm:w-52" />
          <Select value={action} onChange={(e) => reset({ action: e.target.value || null })} className="h-9 w-full sm:w-48" aria-label={t('col.action')}>
            <option value="">{t('allActions')}</option>
            {GROUPS.map((g) => <option key={g} value={g}>{t(`groups.${g}`)}</option>)}
          </Select>
          <Select value={entity} onChange={(e) => reset({ entity: e.target.value || null })} className="h-9 w-full sm:w-44" aria-label={t('col.entity')}>
            <option value="">{t('allEntities')}</option>
            {ENTITIES.map((g) => <option key={g} value={g}>{t(`entities.${g}`)}</option>)}
          </Select>
        </div>
      </div>
      {entityId && (
        <div className="mb-3">
          <Badge tone="info" icon={false} className="gap-2">
            {t('entityFilter', { entity: entity ? t(`entities.${entity}`) : '', id: entityId })}
            <button type="button" onClick={() => reset({ entityId: null })} aria-label={t('clear')} className="rounded-full hover:bg-info/10"><X className="size-3.5" aria-hidden /></button>
          </Badge>
        </div>
      )}
      <DataTable
        tableId="audit"
        caption={t('title')}
        columns={columns}
        rows={q.data?.items}
        rowKey={(a) => a.id ?? ''}
        loading={q.isLoading}
        error={q.error}
        onRetry={() => q.refetch()}
        activeRowKey={drawerId}
        onRowClick={(a) => url.set({ drawer: `audit:${a.id}` }, { push: true })}
        pager={{ page: pager.page, hasPrev: pager.hasPrev, hasNext: !!q.data?.nextCursor, onPrev: pager.prev, onNext: () => pager.next(q.data?.nextCursor), pageSize: limit, onPageSize: (n) => (pager.reset(), setLimit(n), url.set({ cursor: null })) }}
        empty={<EmptyState icon={ScrollText} title={t('emptyTitle')} body={t('emptyBody')} />}
      />
      <AuditDrawer entry={selected} open={!!drawerId} onClose={() => url.set({ drawer: null })} locale={locale} />
    </>
  );
}

function AuditDrawer({ entry, open, onClose, locale }: { entry: AuditEntry | null; open: boolean; onClose: () => void; locale: string }) {
  const { t } = useTranslation('audit');
  const { t: tc } = useTranslation();
  const branches = useBranches();
  const [copied, setCopied] = useState(false);
  const rows = diffRows(entry?.before, entry?.after);
  const branch = branches.data?.find((b) => b.id === entry?.branchId);
  return (
    <Drawer
      open={open && !!entry}
      onOpenChange={(o) => !o && (setCopied(false), onClose())}
      width={560}
      title={entry ? pickText(entry.label, locale as 'bn' | 'en') || t(`actions.${entry.action}`, { defaultValue: entry.action ?? '' }) : t('detail.title')}
      subtitle={entry?.at ? `${formatDateTime(entry.at)} · ${entry.actor?.name ?? ''}` : undefined}
    >
      {entry && (
        <div className="space-y-6">
          {entry.summary ? <p className="text-base font-medium text-fg">{pickText(entry.summary, locale as 'bn' | 'en')}</p> : null}
          {entry.reason ? (
            <blockquote className="rounded-md border-s-4 border-primary bg-primary-subtle/50 px-4 py-3 text-sm text-fg">{entry.reason}</blockquote>
          ) : (
            <p className="text-sm text-fg-tertiary">{t('noReason')}</p>
          )}
          <section>
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-fg-tertiary">{t('detail.changes')}</h3>
            {rows.length === 0 ? (
              <p className="text-sm text-fg-tertiary">{t('detail.noChanges')}</p>
            ) : (
              <div className="overflow-hidden rounded-md border border-line">
                <table className="w-full table-fixed text-sm">
                  <thead className="bg-surface-subtle text-xs text-fg-secondary">
                    <tr>
                      <th scope="col" className="w-[34%] px-3 py-2 text-start font-medium">{t('detail.field')}</th>
                      <th scope="col" className="px-3 py-2 text-start font-medium">{t('detail.before')}</th>
                      <th scope="col" className="px-3 py-2 text-start font-medium">{t('detail.after')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r) => (
                      <tr key={r.key} className={cn('border-t border-line align-top', r.kind === 'same' && 'text-fg-tertiary')}>
                        <th scope="row" className="px-3 py-2 text-start font-normal">
                          <span className="block break-all font-mono text-xs">{r.key}</span>
                          {r.kind !== 'same' && <span className="sr-only">{t(`kind.${r.kind}`)}</span>}
                        </th>
                        <td className={cn('px-3 py-2 font-mono text-xs break-all', r.kind !== 'same' && r.kind !== 'added' && 'bg-danger-bg/60 text-danger')}>{show(r.before)}</td>
                        <td className={cn('px-3 py-2 font-mono text-xs break-all', r.kind !== 'same' && r.kind !== 'removed' && 'bg-success-bg/60 text-success')}>{show(r.after)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
          <section>
            <h3 className="mb-3 text-xs font-semibold uppercase tracking-wide text-fg-tertiary">{t('detail.meta')}</h3>
            <DescList
              items={[
                { label: t('col.actor'), value: `${entry.actor?.name ?? '—'}${entry.actor?.role ? ` · ${tc(`role.${entry.actor.role}`, { defaultValue: entry.actor.role })}` : ''}` },
                {
                  label: t('col.entity'),
                  value: (
                    <span>
                      {entry.target?.name ? <span className="block text-fg">{pickText(entry.target.name, locale as 'bn' | 'en')}{entry.target.code ? ` (${entry.target.code})` : ''}</span> : null}
                      <span>{t(`entities.${entry.entity}`, { defaultValue: entry.entity ?? '' })}</span> <span className="font-mono text-xs text-fg-tertiary">{entry.entityId}</span>
                    </span>
                  ),
                },
                { label: t('detail.code'), value: <span className="font-mono text-xs">{entry.action}</span> },
                ...(branch ? [{ label: t('detail.branch'), value: <span lang={locale}>{pickText(branch.name, locale as 'bn' | 'en')}</span> }] : []),
                { label: t('detail.ip'), value: <span className="font-mono">{entry.ip ?? '—'}</span> },
                ...(entry.deviceId ? [{ label: t('detail.device'), value: <span className="font-mono">{entry.deviceId}</span> }] : []),
                {
                  label: t('detail.requestId'),
                  value: (
                    <span className="inline-flex items-center gap-1.5">
                      <span className="font-mono">{entry.requestId ?? '—'}</span>
                      {entry.requestId && (
                        <Button variant="ghost" size="icon-sm" className="size-7" aria-label={t('detail.copy')} onClick={() => void navigator.clipboard?.writeText(entry.requestId!).then(() => setCopied(true))}>
                          {copied ? <Check className="size-3.5 text-success" aria-hidden /> : <Copy className="size-3.5" aria-hidden />}
                        </Button>
                      )}
                    </span>
                  ),
                },
              ]}
            />
          </section>
        </div>
      )}
    </Drawer>
  );
}
