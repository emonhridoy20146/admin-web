'use client';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Building2, CalendarClock, Banknote, Footprints, HandCoins, MapPin, Bell, BarChart3, ShieldCheck, Smartphone, Users, Landmark, RotateCcw, SearchX, type LucideIcon } from 'lucide-react';
import { MfPage } from '@/features/mf-session';
import { isApiError } from '@/shared/api/problem';
import { useUi } from '@/shared/lib/ui-store';
import { cn } from '@/shared/lib/cn';
import { formatMoney, formatNumber, pickText } from '@/shared/lib/format';
import { PageHeader } from '@/shared/ui/page';
import { Button } from '@/shared/ui/button';
import { Badge } from '@/shared/ui/badge';
import { Card } from '@/shared/ui/card';
import { EmptyState, ErrorBanner, Skeleton } from '@/shared/ui/feedback';
import { SearchInput, Select } from '@/shared/ui/form';
import { Switch } from '@/shared/ui/primitives';
import { ReasonDialog } from '@/shared/ui/reason-dialog';
import { useBranches, useSaveSettings, useSettings } from '../api/hooks';
import { optionLabel, SettingControl, errText } from '../components/setting-control';
import { defOf, effective, GROUPS, parse, same, SETTINGS, toForm, type Errors, type Form, type GroupId, type SettingDef } from '../model/settings-catalog';

const GROUP_ICON: Record<GroupId, LucideIcon> = { org: Building2, customers: Users, loans: Landmark, collections: Banknote, visits: Footprints, promises: HandCoins, attendance: CalendarClock, location: MapPin, security: ShieldCheck, notifications: Bell, reports: BarChart3, app: Smartphone };

type TFn = (k: string, o?: Record<string, unknown>) => string;

/** A value in words for the "Default: …" line and the before/after list. */
export function display(d: SettingDef, raw: unknown, t: TFn): string {
  const v = effective(d, raw);
  switch (d.kind) {
    case 'bool': return v ? t('settings.on') : t('settings.off');
    case 'enum': return optionLabel(t, String(v));
    case 'int': return `${formatNumber(Number(v))}${d.unit ? ` ${t(`settings.units.${d.unit}`)}` : ''}`;
    case 'money': return formatMoney(Number(v));
    case 'multi': return (v as string[]).map((o) => optionLabel(t, o)).join(', ') || t('settings.none');
    case 'timeRange': return String(v).replace('-', ' – ');
    case 'text': return String(v) || t('settings.notSet');
    case 'shift': {
      const s = v as { start: string; end: string; weeklyOff: string[]; lateGraceMin: number; breakLimitMin: number };
      const off = s.weeklyOff.map((x) => t(`settings.days.${x}`)).join(', ') || t('settings.none');
      return `${s.start}–${s.end} · ${t('settings.shift.weeklyOff')}: ${off} · ${t('settings.shift.lateGraceMin')} ${formatNumber(s.lateGraceMin)} ${t('settings.units.min')} · ${t('settings.shift.breakLimitMin')} ${formatNumber(s.breakLimitMin)} ${t('settings.units.min')}`;
    }
    case 'sampling': {
      const s = v as Record<string, number>;
      return `${formatNumber(s.fastSec ?? 0)} / ${formatNumber(s.slowSec ?? 0)} / ${formatNumber(s.stillSec ?? 0)} ${t('settings.units.sec')}`;
    }
    default: return String(v);
  }
}

/** A server value this page has no editor for, in plain words (never raw JSON). */
function plain(v: unknown): string {
  if (Array.isArray(v)) return v.map(plain).join(', ') || '—';
  if (v && typeof v === 'object') return Object.entries(v).map(([k, x]) => `${k}: ${plain(x)}`).join(' · ') || '—';
  return v === '' || v == null ? '—' : String(v);
}

/** Lists compare as sets, so toggling an option on and off again is not an edit. */
const norm = (f: Form): unknown => (Array.isArray(f) ? [...f].sort() : f && typeof f === 'object' ? Object.fromEntries(Object.entries(f).map(([k, v]) => [k, Array.isArray(v) ? [...v].sort() : v])) : f);

export function SettingsPage() {
  return <MfPage permission="mf.settings.manage"><Inner /></MfPage>;
}

type Pending = { def: SettingDef; value: unknown; mode: 'save' | 'reset' | 'useOrg' } | null;

function Inner() {
  const { t: tr, i18n } = useTranslation('mf-admin');
  const t = tr as unknown as TFn;
  const locale = useUi((s) => s.locale);
  useUi((s) => s.bnDigits);
  const q = useSettings();
  const branches = useBranches();
  const save = useSaveSettings();
  const [branchId, setBranchId] = useState('');
  const [search, setSearch] = useState('');
  const [changedOnly, setChangedOnly] = useState(false);
  const [drafts, setDrafts] = useState<Record<string, Form>>({});
  const [pending, setPending] = useState<Pending>(null);

  const values = useMemo(() => q.data?.values ?? {}, [q.data?.values]);
  const overrides = useMemo(() => q.data?.branchOverrides ?? [], [q.data?.branchOverrides]);
  const branchList = useMemo(() => branches.data?.items ?? [], [branches.data?.items]);
  const nameOf = (id: string) => pickText(branchList.find((b) => b.id === id)?.name, locale) || branchList.find((b) => b.id === id)?.code || id;
  const branchName = branchId ? nameOf(branchId) : '';
  const dkey = (d: SettingDef) => `${branchId || 'org'}|${d.key}`;

  /** What is saved for this setting in the scope being viewed. */
  const savedOf = (d: SettingDef): { value: unknown; override: boolean } => {
    const org = values[d.key];
    if (!branchId) return { value: org, override: false };
    const o = overrides.find((x) => x.branchId === branchId && x.key === d.key);
    return o ? { value: o.value, override: true } : { value: org, override: false };
  };

  const label = (d: SettingDef) => t(`settings.f.${d.id}.label`);
  const needle = search.trim().toLowerCase();
  const matches = (d: SettingDef) => {
    if (!needle) return true;
    const hay = [d.key, ...['bn', 'en'].flatMap((lng) => [i18n.t(`mf-admin:settings.f.${d.id}.label`, { lng }), i18n.t(`mf-admin:settings.f.${d.id}.help`, { lng })])].join(' ').toLowerCase();
    return needle.split(/\s+/).every((w) => hay.includes(w));
  };

  const visible = SETTINGS.filter((d) => d.key in values && (!branchId || d.branch) && matches(d) && (!changedOnly || !same(d, savedOf(d).value, d.default)));
  const groups = GROUPS.map((g) => ({ id: g as GroupId, items: visible.filter((d) => d.group === g) })).filter((g) => g.items.length > 0);
  const unknown = Object.keys(values).filter((k) => !defOf(k) && !needle && !branchId && !changedOnly).sort();

  const submit = async (reason: string) => {
    if (!pending || !q.data) return;
    const { def, value } = pending;
    try {
      await save.mutateAsync({ version: q.data.version, body: { ...(branchId ? { branchOverrides: [{ branchId, key: def.key, value }] } : { values: { [def.key]: value } }), reason } });
    } catch (e) {
      if (isApiError(e) && e.status === 412) void q.refetch();
      throw e;
    }
    setDrafts((d) => { const n = { ...d }; delete n[dkey(def)]; return n; });
    toast.success(t(pending.mode === 'reset' ? 'settings.toast.reset' : branchId ? 'settings.toast.savedBranch' : 'settings.toast.saved', { name: label(def), branch: branchName }));
  };

  const title = pending
    ? t(pending.mode === 'save' ? (branchId ? 'settings.dialog.saveTitleBranch' : 'settings.dialog.saveTitle') : pending.mode === 'reset' ? (branchId ? 'settings.dialog.resetTitleBranch' : 'settings.dialog.resetTitle') : 'settings.dialog.useOrgTitle', { name: label(pending.def), branch: branchName })
    : '';

  return (
    <>
      <PageHeader title={t('settings.title')}>
        <span>{t('settings.subtitle')}</span>
      </PageHeader>

      <Card className="mb-5 grid gap-4 p-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,18rem)] sm:p-5">
        <div>
          <label htmlFor="set-search" className="mb-1.5 block text-sm font-medium text-fg">{t('settings.search')}</label>
          <SearchInput id="set-search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t('settings.searchPlaceholder')} />
          {!q.isLoading && !q.error && <p className="mt-3 text-sm text-fg-secondary" aria-live="polite">{t('settings.summary', { n: formatNumber(visible.length), changed: formatNumber(visible.filter((d) => !same(d, savedOf(d).value, d.default)).length) })}</p>}
          <div className="mt-1 flex min-h-11 items-center gap-3 text-sm text-fg">
            <Switch id="set-changed" checked={changedOnly} onCheckedChange={setChangedOnly} />
            <label htmlFor="set-changed" className="cursor-pointer">{t('settings.changedOnly')}</label>
          </div>
        </div>
        <div>
          <label htmlFor="set-scope" className="mb-1.5 block text-sm font-medium text-fg">{t('settings.scope.label')}</label>
          <Select id="set-scope" value={branchId} onChange={(e) => setBranchId(e.target.value)} aria-describedby="set-scope-d">
            <option value="">{t('settings.scope.all')}</option>
            {branchList.map((b) => <option key={b.id} value={b.id}>{pickText(b.name, locale) || b.code}</option>)}
          </Select>
          <p id="set-scope-d" className="mt-1.5 text-xs text-fg-secondary">{branchId ? t('settings.scope.branchNote', { name: branchName }) : t('settings.scope.allNote')}</p>
        </div>
      </Card>

      {q.error ? <ErrorBanner error={q.error} onRetry={() => q.refetch()} className="mb-4" /> : null}

      <div className="grid gap-6 lg:grid-cols-[13rem_minmax(0,1fr)]">
        <nav aria-label={t('settings.nav')} className="min-w-0">
          <ul className="flex gap-1 overflow-x-auto pb-1 text-sm lg:sticky lg:top-20 lg:block lg:space-y-0.5 lg:overflow-visible">
            {groups.map((g) => (
              <li key={g.id} className="shrink-0">
                <a href={`#set-${g.id}`} className="flex min-h-11 items-center justify-between gap-3 rounded-sm px-3 text-fg-secondary hover:bg-surface-hover hover:text-fg lg:min-h-9">
                  <span>{t(`settings.groups.${g.id}.title`)}</span>
                  <span className="tabular text-xs text-fg-tertiary">{formatNumber(g.items.length)}</span>
                </a>
              </li>
            ))}
          </ul>
        </nav>

        <div className="min-w-0 space-y-5">
          {q.isLoading ? Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-48 w-full rounded-md" />) : null}
          {!q.isLoading && !q.error && groups.length === 0 ? (
            <EmptyState icon={SearchX} title={t('settings.noMatch', { q: search.trim() || '—' })} action={<Button onClick={() => { setSearch(''); setChangedOnly(false); }}>{t('settings.clear')}</Button>} />
          ) : null}

          {groups.map((g) => (
            <Card key={g.id} id={`set-${g.id}`} className="scroll-mt-20 overflow-hidden p-0" role="region" aria-labelledby={`set-${g.id}-h`}>
              <div className="flex items-start gap-3 border-b border-line bg-surface-sunken px-4 py-3.5 sm:px-5">
                {(() => { const I = GROUP_ICON[g.id]; return <span className="grid size-9 shrink-0 place-items-center rounded-sm bg-primary-subtle text-primary-subtle-fg" aria-hidden><I className="size-5" /></span>; })()}
                <div className="min-w-0">
                  <h2 id={`set-${g.id}-h`} className="text-md font-semibold text-fg">{t(`settings.groups.${g.id}.title`)}</h2>
                  <p className="mt-0.5 text-sm text-fg-secondary">{t(`settings.groups.${g.id}.desc`)}</p>
                </div>
              </div>
              <div className="divide-y divide-line">
                {g.items.map((d) => {
                  const { value, override } = savedOf(d);
                  const draft = drafts[dkey(d)];
                  const form: Form = draft ?? toForm(d, value);
                  const dirty = draft !== undefined && JSON.stringify(norm(draft)) !== JSON.stringify(norm(toForm(d, value)));
                  const parsed = parse(d, form);
                  const hasErr = Object.keys(parsed.errors).length > 0;
                  return (
                    <Row
                      key={d.key}
                      def={d}
                      form={form}
                      dirty={dirty}
                      errors={dirty ? parsed.errors : {}}
                      hasErr={hasErr}
                      isDefault={same(d, value, d.default)}
                      override={override}
                      branchName={branchName}
                      orgValue={values[d.key]}
                      overrideBranches={!branchId ? overrides.filter((o) => o.key === d.key).map((o) => nameOf(o.branchId)) : []}
                      onChange={(f) => setDrafts((x) => ({ ...x, [dkey(d)]: f }))}
                      onUndo={() => setDrafts((x) => { const n = { ...x }; delete n[dkey(d)]; return n; })}
                      onSave={() => !hasErr && setPending({ def: d, value: parsed.value, mode: 'save' })}
                      onReset={() => setPending({ def: d, value: d.default, mode: 'reset' })}
                      onUseOrg={() => setPending({ def: d, value: values[d.key], mode: 'useOrg' })}
                      t={t}
                    />
                  );
                })}
              </div>
            </Card>
          ))}

          {unknown.length > 0 && (
            <Card className="overflow-hidden p-0">
              <div className="border-b border-line bg-surface-sunken px-4 py-3.5 sm:px-5">
                <h2 className="text-md font-semibold text-fg">{t('settings.unknownTitle')}</h2>
                <p className="mt-0.5 text-sm text-fg-secondary">{t('settings.unknownDesc')}</p>
              </div>
              <dl className="divide-y divide-line">
                {unknown.map((k) => (
                  <div key={k} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-4 py-3 sm:px-5">
                    <dt className="font-mono text-xs text-fg-secondary">{k}</dt>
                    <dd className="min-w-0 break-words text-sm text-fg">{plain(values[k])}</dd>
                  </div>
                ))}
              </dl>
            </Card>
          )}
        </div>
      </div>

      <ReasonDialog
        open={!!pending}
        onOpenChange={(o) => !o && setPending(null)}
        title={title}
        minLength={3}
        confirmLabel={t(pending?.mode === 'reset' ? 'settings.dialog.confirmReset' : 'settings.dialog.confirm')}
        errorText={(e) => (isApiError(e) && e.status === 412 ? t('settings.dialog.stale') : null)}
        onSubmit={({ reason }) => submit(reason)}
      >
        {pending && (
          <dl className="space-y-2 rounded-sm border border-line bg-surface-subtle p-3 text-sm">
            <div>
              <dt className="text-xs text-fg-tertiary">{t('settings.dialog.from')}</dt>
              <dd className="text-fg-secondary line-through">{display(pending.def, savedOf(pending.def).value, t)}</dd>
            </div>
            <div>
              <dt className="text-xs text-fg-tertiary">{t('settings.dialog.to')}</dt>
              <dd className="font-medium text-fg">{display(pending.def, pending.value, t)}</dd>
            </div>
          </dl>
        )}
      </ReasonDialog>
    </>
  );
}

/** Settings edited as one group of controls (not one input), so their label names a group, not a field. */
const GROUPED = new Set(['shift', 'sampling', 'multi', 'timeRange']);

function Row({ def, form, dirty, errors, hasErr, isDefault, override, branchName, orgValue, overrideBranches, onChange, onUndo, onSave, onReset, onUseOrg, t }: {
  def: SettingDef; form: Form; dirty: boolean; errors: Errors; hasErr: boolean; isDefault: boolean; override: boolean; branchName: string; orgValue: unknown; overrideBranches: string[];
  onChange: (f: Form) => void; onUndo: () => void; onSave: () => void; onReset: () => void; onUseOrg: () => void; t: TFn;
}) {
  const id = `s-${def.id}`;
  const whole = errors[''];
  const inBranch = !!branchName;
  const grouped = GROUPED.has(def.kind);
  const name = t(`settings.f.${def.id}.label`);
  return (
    <div className={cn('border-s-4 px-4 py-4 sm:px-5', dirty ? 'border-warning bg-warning-bg/40' : !isDefault && !inBranch ? 'border-primary' : override ? 'border-info' : 'border-transparent')} data-setting={def.key}>
      <div className={cn('grid gap-3', !grouped && 'lg:grid-cols-[minmax(0,1fr)_minmax(0,24rem)] lg:gap-8')}>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            {grouped ? <span id={`${id}-l`} className="text-base font-medium text-fg">{name}</span> : <label id={`${id}-l`} htmlFor={id} className="text-base font-medium text-fg">{name}</label>}
            {dirty && <Badge tone="warning">{t('settings.state.unsaved')}</Badge>}
            {!dirty && inBranch && (override ? <Badge tone="info">{t('settings.state.override')}</Badge> : <Badge tone="neutral">{t('settings.state.inherited')}</Badge>)}
            {!dirty && !inBranch && !isDefault && <Badge tone="brand">{t('settings.state.changed')}</Badge>}
            {!dirty && !inBranch && overrideBranches.length > 0 && <Badge tone="info">{t('settings.state.overrides', { n: formatNumber(overrideBranches.length) })}</Badge>}
          </div>
          <p id={`${id}-h`} className="mt-1 max-w-[68ch] text-sm leading-relaxed text-fg-secondary">{t(`settings.f.${def.id}.help`)}</p>
          <p className="mt-1.5 flex flex-wrap items-baseline gap-x-3 gap-y-0.5 text-xs text-fg-secondary">
            <span>{t('settings.meta.default', { v: display(def, def.default, t) })}</span>
            {inBranch && override && <span>{t('settings.meta.org', { v: display(def, orgValue, t) })}</span>}
            {!inBranch && overrideBranches.length > 0 && <span>{t('settings.meta.overrides', { names: overrideBranches.join(', ') })}</span>}
            <span className="font-mono" dir="ltr">{def.key}</span>
          </p>
        </div>
        <div className="min-w-0">
          <SettingControl def={def} id={id} form={form} onChange={onChange} errors={errors} describedBy={whole ? `${id}-e` : `${id}-h`} />
          {whole && <p id={`${id}-e`} className="mt-1.5 text-xs text-danger">{errText(t, whole)}</p>}
        </div>
      </div>
      {(dirty || !isDefault || (inBranch && override)) && <div className="mt-3 flex flex-wrap items-center gap-2">
        {dirty && <Button variant="primary" disabled={hasErr} onClick={onSave}>{inBranch ? t('settings.actions.saveBranch', { name: branchName }) : t('settings.actions.save')}</Button>}
        {dirty && <Button variant="ghost" onClick={onUndo}>{t('settings.actions.discard')}</Button>}
        {!dirty && !isDefault && <Button variant="ghost" className="text-warning" onClick={onReset} aria-label={`${t('settings.actions.reset')}: ${name}`}><RotateCcw className="size-4" aria-hidden />{t('settings.actions.reset')}</Button>}
        {!dirty && inBranch && override && <Button variant="ghost" onClick={onUseOrg} aria-label={`${t('settings.actions.useOrg')}: ${name}`}>{t('settings.actions.useOrg')}</Button>}
      </div>}
    </div>
  );
}
