'use client';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { Pencil, RotateCcw, Search } from 'lucide-react';
import { cn } from '@/shared/lib/cn';
import { Badge } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';
import { EmptyState } from '@/shared/ui/feedback';
import { resolveEffect, type Effect, type LockInfo, type PermGroup, type PermissionDef } from '../model/permissions';
import { AllowedText, CatalogToolbar, EffectSegment, GroupHeader, LockNote, useCatalogView, usePermText } from './permission-parts';

export interface EditorRow {
  /** value without an override at this level (what "Default" gives) */
  base: boolean;
  /** override saved on the server at this level (`inherit` when none, or unknown) */
  current: Effect;
  staged?: Effect;
  /** where the saved result comes from */
  source?: string;
  lock: LockInfo | null;
  /** role of the person/branch target, for the lock wording */
  role?: string;
}

/**
 * Permission rows grouped by area, each with Default / Allow / Deny, a reset, a "changed" marker and (when locked) the reason.
 * One layout for phone and desktop: the row wraps, so there is no second DOM for small screens.
 */
export function OverrideEditor({ groups, row, onStage, onReset, readOnly, resetLabel, unknownCurrent }: {
  groups: PermGroup[];
  row: (p: PermissionDef) => EditorRow;
  onStage: (key: string, e: Effect) => void;
  onReset: (key: string) => void;
  readOnly?: boolean;
  resetLabel?: string;
  /** the server cannot list the saved overrides of this level (branch): any staged value, "Default" included, is a change to send */
  unknownCurrent?: boolean;
}) {
  const { t } = useTranslation('mf-admin');
  const text = usePermText();
  const view = useCatalogView();
  const uid = useId();
  const isUnsaved = (r: EditorRow) => r.staged !== undefined && (!!unknownCurrent || r.staged !== r.current);
  const isChanged = (r: EditorRow) => r.current !== 'inherit' || isUnsaved(r);
  const shown = groups
    .map((g) => ({ ...g, perms: g.perms.filter((p) => view.matches(p, isChanged(row(p)))) }))
    .filter((g) => g.perms.length > 0);

  return (
    <>
      <CatalogToolbar view={view} groups={groups} showChanged />
      <div className="mb-1 hidden grid-cols-[minmax(0,1fr)_9rem_17rem_10rem_9.5rem] gap-4 px-4 text-xs font-medium text-fg-secondary md:grid" aria-hidden>
        <span>{t('permissions.col.permission')}</span><span>{t('permissions.col.default')}</span><span>{t('permissions.col.override')}</span><span>{t('permissions.col.effective')}</span><span />
      </div>
      {shown.length === 0 ? (
        <EmptyState icon={Search} title={t('permissions.noMatch')} action={<Button variant="secondary" onClick={() => { view.setQ(''); view.setChangedOnly(false); }}>{t('permissions.clearFilters')}</Button>} />
      ) : (
        <div className="space-y-3">
          {shown.map((g) => {
            const changedCount = g.perms.filter((p) => isChanged(row(p))).length;
            const panel = `${uid}-${g.group}`;
            return (
              <section key={g.group} className="overflow-hidden rounded-md border border-line bg-surface shadow-e1" aria-label={text.group(g.group)}>
                <div className="bg-surface-sunken">
                  <GroupHeader group={g.group} count={g.perms.length} open={view.isOpen(g.group)} onToggle={() => view.toggle(g.group)} panelId={panel}
                    extra={changedCount ? <Badge tone="info" icon={Pencil}>{t('permissions.changed')} · {changedCount}</Badge> : null} />
                </div>
                <ul id={panel} hidden={!view.isOpen(g.group)} className="divide-y divide-line">
                  {g.perms.map((p) => {
                    const r = row(p);
                    const value: Effect = r.staged ?? r.current;
                    const unsaved = isUnsaved(r);
                    const marked = r.current !== 'inherit' || unsaved;
                    const result = resolveEffect(value, r.base);
                    const locked = r.lock !== null;
                    return (
                      <li key={p.key} data-testid={`perm-row-${p.key}`} data-changed={marked ? 'true' : 'false'}
                        className={cn('flex flex-col gap-3 px-3 py-3 md:grid md:grid-cols-[minmax(0,1fr)_9rem_17rem_10rem_9.5rem] md:items-center md:gap-4', marked && 'border-s-4 border-s-primary ps-2')}>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-medium text-fg">{text.label(p)}</span>
                            {unsaved ? <Badge tone="warning" icon={Pencil}>{t('permissions.stagedChange')}</Badge> : r.current !== 'inherit' ? <Badge tone="info" icon={Pencil}>{t('permissions.changedFrom')}</Badge> : null}
                          </div>
                          <div className="text-sm text-fg-secondary">{text.desc(p)}</div>
                          <div className="break-all font-mono text-xs text-fg-tertiary">{p.key}</div>
                          {r.lock ? <div className="mt-1"><LockNote lock={r.lock} role={r.role} /></div> : null}
                        </div>
                        <div className="grid grid-cols-2 gap-x-5 gap-y-3 md:contents">
                          <div className="flex flex-col gap-1">
                            <span className="text-xs text-fg-tertiary md:sr-only">{t('permissions.col.default')}</span>
                            <AllowedText allowed={r.base} />
                          </div>
                          <div className="col-span-2 flex flex-col gap-1 md:col-span-1">
                            <span className="text-xs text-fg-tertiary md:sr-only">{t('permissions.col.override')}</span>
                            {locked ? (
                              <span className="inline-flex min-h-11 items-center text-sm text-fg-secondary">{t('permissions.effect.inherit')}</span>
                            ) : (
                              <EffectSegment value={value} onChange={(e) => onStage(p.key, e)} label={text.label(p)} disabled={readOnly} changed={unsaved} />
                            )}
                          </div>
                          <div className="flex flex-col gap-1">
                            <span className="text-xs text-fg-tertiary md:sr-only">{t('permissions.col.effective')}</span>
                            <AllowedText allowed={locked && r.lock?.kind === 'never' ? false : result} />
                            {r.source && !unsaved ? <span className="text-xs text-fg-tertiary">{t(`permissions.source.${r.source}`, { defaultValue: r.source })}</span> : null}
                          </div>
                          <div className="col-span-2 md:col-span-1">
                            {!locked && !readOnly && (value !== 'inherit' || unsaved) ? (
                              <Button variant="ghost" className="min-h-11" onClick={() => onReset(p.key)} aria-label={t('permissions.resetNamed', { name: text.label(p) })}>
                                <RotateCcw className="size-4" aria-hidden />
                                {resetLabel ?? t('permissions.reset')}
                              </Button>
                            ) : null}
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </section>
            );
          })}
        </div>
      )}
    </>
  );
}
