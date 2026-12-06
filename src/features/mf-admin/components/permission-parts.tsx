'use client';
import { useId, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Ban, Check, ChevronDown, ChevronRight, Lock, Minus, ShieldCheck, X } from 'lucide-react';
import { cn } from '@/shared/lib/cn';
import { useUi } from '@/shared/lib/ui-store';
import { formatNumber, pickText } from '@/shared/lib/format';
import { Button } from '@/shared/ui/button';
import { SearchInput } from '@/shared/ui/form';
import { Tooltip } from '@/shared/ui/primitives';
import { permId, type CellState, type Effect, type LockInfo, type PermGroup, type PermissionDef } from '../model/permissions';

/** Bangla and English label + one-line description of every key, from the mf-admin i18n files (the server's descriptions are English only). */
export function usePermText() {
  const { t, i18n } = useTranslation('mf-admin');
  const locale = useUi((s) => s.locale);
  return useMemo(() => {
    const tb = i18n.getFixedT('bn', 'mf-admin');
    const te = i18n.getFixedT('en', 'mf-admin');
    const label = (p: PermissionDef) => t(`permissions.perm.${permId(p.key)}.label`, { defaultValue: p.key });
    const desc = (p: PermissionDef) => t(`permissions.perm.${permId(p.key)}.desc`, { defaultValue: pickText(p.description, locale) });
    const haystack = (p: PermissionDef) => {
      const id = permId(p.key);
      return [p.key, tb(`permissions.perm.${id}.label`, ''), tb(`permissions.perm.${id}.desc`, ''), te(`permissions.perm.${id}.label`, ''), te(`permissions.perm.${id}.desc`, '')].join(' ').toLowerCase();
    };
    return {
      label, desc, haystack,
      group: (g: string) => t(`permissions.groups.${g}.label`, { defaultValue: g }),
      groupDesc: (g: string) => t(`permissions.groups.${g}.desc`, { defaultValue: '' }),
    };
  }, [t, i18n, locale]);
}

/** Search, "changed only" and open/closed areas, shared by the matrix and the two editors. */
export function useCatalogView() {
  const [q, setQ] = useState('');
  const [changedOnly, setChangedOnly] = useState(false);
  const [closed, setClosed] = useState<Set<string>>(new Set());
  const text = usePermText();
  const needle = q.trim().toLowerCase();
  const filtering = needle !== '' || changedOnly;
  const matches = (p: PermissionDef, changed = false) => (!needle || text.haystack(p).includes(needle)) && (!changedOnly || changed);
  /** while searching or filtering every area with a hit is open, so no result hides behind a closed area */
  const isOpen = (g: string) => filtering || !closed.has(g);
  const toggle = (g: string) => setClosed((c) => { const n = new Set(c); if (n.has(g)) n.delete(g); else n.add(g); return n; });
  const setAll = (open: boolean, groups: PermGroup[]) => setClosed(open ? new Set() : new Set(groups.map((g) => g.group)));
  return { q, setQ, changedOnly, setChangedOnly, filtering, matches, isOpen, toggle, setAll, closed };
}
export type CatalogView = ReturnType<typeof useCatalogView>;

export function CatalogToolbar({ view, groups, showChanged, children }: { view: CatalogView; groups: PermGroup[]; showChanged?: boolean; children?: React.ReactNode }) {
  const { t } = useTranslation('mf-admin');
  const allOpen = view.closed.size === 0;
  return (
    <div className="mb-3 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end">
      <label className="flex min-w-0 flex-1 flex-col gap-1.5 text-sm font-medium sm:min-w-64">
        {t('permissions.search')}
        <SearchInput value={view.q} onChange={(e) => view.setQ(e.target.value)} placeholder={t('permissions.searchPlaceholder')} />
      </label>
      {children}
      {showChanged && (
        <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm">
          <input type="checkbox" className="size-5 accent-[var(--primary)]" checked={view.changedOnly} onChange={(e) => view.setChangedOnly(e.target.checked)} />
          {t('permissions.changedOnly')}
        </label>
      )}
      <Button variant="secondary" className="min-h-11" onClick={() => view.setAll(!allOpen, groups)} disabled={view.filtering}>
        {allOpen ? <ChevronRight className="size-4 rtl:rotate-180" aria-hidden /> : <ChevronDown className="size-4" aria-hidden />}
        {allOpen ? t('permissions.collapseAll') : t('permissions.expandAll')}
      </Button>
    </div>
  );
}

/** The area header: a real button that opens and closes the area. */
export function GroupHeader({ group, count, open, onToggle, panelId, extra }: { group: string; count: number; open: boolean; onToggle: () => void; panelId: string; extra?: React.ReactNode }) {
  const { t } = useTranslation('mf-admin');
  const text = usePermText();
  const Chevron = open ? ChevronDown : ChevronRight;
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={open}
      aria-controls={panelId}
      data-testid={`perm-group-${group}`}
      className="flex min-h-12 w-full items-center gap-2 px-3 py-2 text-start hover:bg-surface-hover focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary"
    >
      <Chevron className="size-4 shrink-0 text-fg-secondary rtl:rotate-180" aria-hidden />
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold text-fg">{text.group(group)}</span>
        <span className="hidden truncate text-xs text-fg-secondary sm:block">{text.groupDesc(group)}</span>
      </span>
      {extra}
      <span className="tabular shrink-0 text-xs text-fg-secondary">{t('permissions.groupCount', { n: formatNumber(count) })}</span>
    </button>
  );
}

const CELL = {
  on: { icon: Check, cls: 'bg-success-bg text-success font-medium' },
  off: { icon: Minus, cls: 'bg-surface-sunken text-fg-secondary' },
  never: { icon: Ban, cls: 'text-fg-secondary' },
  protected: { icon: ShieldCheck, cls: 'bg-info-bg text-info font-medium' },
} as const;

/** One state, always icon + words (never colour alone). Locked states explain themselves in a tooltip and for screen readers. */
export function StateBadge({ state, role, hint }: { state: CellState; role?: string; hint?: boolean }) {
  const { t } = useTranslation('mf-admin');
  const c = CELL[state];
  const Icon = c.icon;
  const roleName = role ? t(`roles.${role}`, { defaultValue: role }) : '';
  const locked = state === 'never' || state === 'protected';
  const hintText = state === 'never' ? t('permissions.neverHint', { role: roleName }) : state === 'protected' ? t('permissions.protectedHint', { role: roleName }) : '';
  const body = (
    <span
      data-state={state}
      tabIndex={locked && hint !== false ? 0 : undefined}
      className={cn('inline-flex min-h-8 items-center gap-1.5 rounded-sm px-2 text-sm', c.cls, locked && 'border border-dashed border-line-strong focus-visible:outline-2 focus-visible:outline-primary', state === 'never' && 'bg-surface-subtle')}
    >
      {locked ? <Lock className="size-3.5 shrink-0" aria-hidden /> : null}
      <Icon className="size-4 shrink-0" aria-hidden />
      {t(`permissions.state.${state}`)}
      {locked && hint !== false ? <span className="sr-only">. {hintText}</span> : null}
    </span>
  );
  return locked && hint !== false ? <Tooltip content={hintText}>{body}</Tooltip> : body;
}

/** Allowed / not allowed with icon and words. */
export function AllowedText({ allowed, className }: { allowed: boolean; className?: string }) {
  const { t } = useTranslation('mf-admin');
  return allowed ? (
    <span className={cn('inline-flex w-fit items-center gap-1 rounded-sm bg-success-bg px-2 py-0.5 text-sm font-medium text-success', className)}><Check className="size-4" aria-hidden />{t('permissions.resultAllowed')}</span>
  ) : (
    <span className={cn('inline-flex w-fit items-center gap-1 rounded-sm bg-surface-sunken px-2 py-0.5 text-sm text-fg-secondary', className)}><X className="size-4" aria-hidden />{t('permissions.resultDenied')}</span>
  );
}

/** Why a row is locked, in words (visible on touch screens, where there is no hover). */
export function LockNote({ lock, role }: { lock: LockInfo; role?: string }) {
  const { t } = useTranslation('mf-admin');
  const roleName = role ? t(`roles.${role}`, { defaultValue: role }) : '';
  const msg = lock.kind === 'never' ? t('permissions.neverHint', { role: roleName }) : lock.kind === 'protected' ? t('permissions.protectedHint', { role: roleName }) : t('permissions.selfHint');
  return (
    <p className="flex items-start gap-1.5 text-xs text-fg-secondary"><Lock className="mt-0.5 size-3.5 shrink-0" aria-hidden />{msg}</p>
  );
}

/** Default / Allow / Deny as native radios (arrow keys work), 44 px targets, icon + words. */
export function EffectSegment({ value, onChange, label, disabled, changed }: { value: Effect; onChange: (e: Effect) => void; label: string; disabled?: boolean; changed?: boolean }) {
  const { t } = useTranslation('mf-admin');
  const name = useId();
  const opts: { v: Effect; cls: string; icon?: typeof Check }[] = [
    { v: 'inherit', cls: 'peer-checked:bg-surface-sunken peer-checked:text-fg' },
    { v: 'allow', cls: 'peer-checked:bg-success-bg peer-checked:text-success', icon: Check },
    { v: 'deny', cls: 'peer-checked:bg-danger-bg peer-checked:text-danger', icon: X },
  ];
  return (
    <fieldset className={cn('inline-flex rounded-md border bg-surface p-0.5', changed ? 'border-primary ring-2 ring-primary/15' : 'border-line', disabled && 'opacity-60')} disabled={disabled}>
      <legend className="sr-only">{label}</legend>
      {opts.map((o) => (
        <label key={o.v} className="relative">
          <input type="radio" name={name} value={o.v} checked={value === o.v} onChange={() => onChange(o.v)} className="peer sr-only" />
          <span className={cn('inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center gap-1 rounded-sm px-3 text-sm font-medium text-fg-secondary hover:text-fg peer-checked:font-semibold peer-focus-visible:outline-2 peer-focus-visible:outline-primary peer-disabled:cursor-not-allowed', o.cls)}>
            {o.icon ? <o.icon className="size-4" aria-hidden /> : null}
            {t(`permissions.effect.${o.v}`)}
          </span>
        </label>
      ))}
    </fieldset>
  );
}
