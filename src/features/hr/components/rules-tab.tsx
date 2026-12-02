'use client';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pencil } from 'lucide-react';
import type { StaffTabProps } from '@/shared/feature/types';
import { formatNumber } from '@/shared/lib/format';
import { useUi } from '@/shared/lib/ui-store';
import { Badge } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';
import { ErrorBanner } from '@/shared/ui/feedback';
import { Field, Input } from '@/shared/ui/form';
import { Checkbox, Switch } from '@/shared/ui/primitives';
import { toast } from 'sonner';
import { useHrRules, useHrSettings, useHrUser, useSetHrRules } from '../api/hr';
import { erpRejected, erpText, parseRulesDraft, rulesDraftFrom, type HrRules, type RulesDraft } from '../model/hr';
import { ErpSourceLine, HrState } from './hr-common';
import { OwnerRules } from './owner-rules';

const WEEK = [0, 1, 2, 3, 4, 5, 6];

export function useWeekdayNames() {
  const { t } = useTranslation('hr');
  const names = t('weekdays', { returnObjects: true }) as string[];
  return (days: number[]) => (days.length ? days.map((d) => names[d] ?? String(d)).join(', ') : t('shiftRules.noOffs'));
}

/**
 * FR-W-081 tab "Shift and weekly off": what applies to the person in the ERP (own rule, branch rule or ERP default),
 * the branch's rule next to it, and an editor for the person's own shift, weekly off days and off-day duty rate
 * (attendance.manage; audited by field-api as `hr.rules_set`).
 */
export function HrRulesTab({ userId }: StaffTabProps) {
  const { t } = useTranslation('hr');
  useUi((s) => s.locale);
  const q = useHrRules(userId);
  const settings = useHrSettings(!!q.data);
  const user = useHrUser(userId);
  const [editing, setEditing] = useState(false);
  const days = useWeekdayNames();
  const branchId = user.data?.branchIds?.[0] ?? null;
  const s = settings.data;
  const branchShift = s?.shifts.find((x) => x.scope === 'branch' && x.branchId === branchId) ?? null;
  const branchOffs = s?.weeklyOffs.find((x) => x.scope === 'branch' && x.branchId === branchId) ?? null;
  const shiftText = (x: { start: string; end: string; graceMin: number | null } | null | undefined) =>
    x ? t('shiftRules.shiftText', { start: erpText(x.start), end: erpText(x.end) }) + (x.graceMin != null ? ` · ${t('shiftRules.grace', { n: formatNumber(x.graceMin) })}` : '') : '—';

  return (
    <div className="space-y-4" data-testid="hr-rules">
      <HrState q={q} userId={userId}>
        {(r) => (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <ErpSourceLine erpFetchedAt={r.erpFetchedAt} stale={r.stale} />
              {!editing && (
                <Button variant="secondary" size="sm" onClick={() => setEditing(true)} className="max-sm:h-11">
                  <Pencil className="size-3.5" aria-hidden />
                  {t('shiftRules.edit')}
                </Button>
              )}
            </div>
            {editing ? (
              <RulesForm userId={userId} rules={r} onDone={() => setEditing(false)} />
            ) : (
              <dl className="divide-y divide-line overflow-hidden rounded-md border border-line text-sm">
                <Row label={t('shiftRules.shift')} value={shiftText(r.shift)} scope={r.shift?.scope ?? 'none'} testId="hr-rule-shift" />
                <Row label={t('shiftRules.offs')} value={days(r.weeklyOffs)} scope={r.weeklyOffsScope} testId="hr-rule-offs" />
                <Row label={t('shiftRules.rate')} value={r.offDayDutyRate ? erpText(r.offDayDutyRate) : '—'} scope={r.offDayDutyRateIsDefault ? 'default' : 'employee'} testId="hr-rule-rate" />
              </dl>
            )}
            <section aria-labelledby="hr-branch-rule" className="rounded-md border border-line px-3.5 py-2.5 text-sm">
              <h3 id="hr-branch-rule" className="mb-1 text-xs font-semibold text-fg-tertiary">{t('shiftRules.branchTitle')}</h3>
              {settings.isLoading ? (
                <p className="text-fg-tertiary">…</p>
              ) : settings.error ? (
                <ErrorBanner error={settings.error} onRetry={() => settings.refetch()} />
              ) : (
                <ul className="space-y-0.5 text-fg-secondary" data-testid="hr-branch-rule">
                  <li>{t('shiftRules.shift')}: {branchShift ? shiftText(branchShift) : t('shiftRules.erpDefault', { shift: shiftText(s?.defaults) })}</li>
                  <li>{t('shiftRules.offs')}: {branchOffs ? days(branchOffs.weekdays) : t('shiftRules.noBranchOffs')}</li>
                </ul>
              )}
            </section>
            <OwnerRules only={['offDayDuty', 'overtime', 'bigLate', 'smallLates']} />
          </>
        )}
      </HrState>
    </div>
  );
}

function Row({ label, value, scope, testId }: { label: string; value: string; scope: string; testId: string }) {
  const { t } = useTranslation('hr');
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-3.5 py-2.5" data-testid={testId} data-scope={scope}>
      <dt className="text-fg-secondary">{label}</dt>
      <dd className="flex flex-wrap items-center gap-2">
        <span className="tabular font-medium text-fg">{value}</span>
        <Badge tone={scope === 'employee' ? 'brand' : 'neutral'} icon={false}>{t(`scope.${scope}`, { defaultValue: scope })}</Badge>
      </dd>
    </div>
  );
}

function RulesForm({ userId, rules, onDone }: { userId: string; rules: HrRules; onDone: () => void }) {
  const { t } = useTranslation('hr');
  const { t: tc } = useTranslation();
  const names = t('weekdays', { returnObjects: true }) as string[];
  const [d, setD] = useState<RulesDraft>(() => rulesDraftFrom(rules));
  const [shown, setShown] = useState<ReturnType<typeof parseRulesDraft>['errors']>({});
  const save = useSetHrRules(userId);
  useEffect(() => setD(rulesDraftFrom(rules)), [rules]);
  const set = (p: Partial<RulesDraft>) => setD((x) => ({ ...x, ...p }));
  const err = (k: keyof typeof shown) => (shown[k] ? t(`shiftRules.${shown[k]}`) : undefined);
  const submit = async () => {
    const parsed = parseRulesDraft(d);
    setShown(parsed.errors);
    if (!parsed.body || save.isPending) return;
    try {
      await save.mutateAsync(parsed.body);
      toast.success(t('shiftRules.saved'));
      onDone();
    } catch {
      /* shown below */
    }
  };
  const rejected = erpRejected(save.error);
  return (
    <form
      className="space-y-4 rounded-md border border-line px-4 py-3.5 text-sm"
      data-testid="hr-rules-form"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <label className="flex min-h-11 items-center justify-between gap-3 sm:min-h-0">
        <span className="font-medium text-fg">{t('shiftRules.ownShift')}</span>
        <Switch checked={d.ownShift} onCheckedChange={(v) => set({ ownShift: v })} aria-label={t('shiftRules.ownShift')} />
      </label>
      {d.ownShift ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <Field label={t('shiftRules.start')} error={err('start')}>{(id, h) => <Input id={id} aria-describedby={h} type="time" value={d.start} onChange={(e) => set({ start: e.target.value })} />}</Field>
          <Field label={t('shiftRules.end')} error={err('end')}>{(id, h) => <Input id={id} aria-describedby={h} type="time" value={d.end} onChange={(e) => set({ end: e.target.value })} />}</Field>
          <Field label={t('shiftRules.graceLabel')} error={err('grace')}>{(id, h) => <Input id={id} aria-describedby={h} inputMode="numeric" value={d.grace} onChange={(e) => set({ grace: e.target.value })} />}</Field>
        </div>
      ) : (
        <p className="text-xs text-fg-tertiary">{t('shiftRules.branchApplies')}</p>
      )}
      <label className="flex min-h-11 items-center justify-between gap-3 sm:min-h-0">
        <span className="font-medium text-fg">{t('shiftRules.ownOffs')}</span>
        <Switch checked={d.ownOffs} onCheckedChange={(v) => set({ ownOffs: v })} aria-label={t('shiftRules.ownOffs')} />
      </label>
      {d.ownOffs ? (
        <fieldset>
          <legend className="sr-only">{t('shiftRules.offs')}</legend>
          <div className="flex flex-wrap gap-x-4 gap-y-2">
            {WEEK.map((w) => (
              <label key={w} className="inline-flex min-h-11 items-center gap-2 sm:min-h-0">
                <Checkbox checked={d.offs.includes(w)} onCheckedChange={(v) => set({ offs: v ? [...d.offs, w] : d.offs.filter((x) => x !== w) })} />
                {names[w]}
              </label>
            ))}
          </div>
          {err('offs') && <p className="mt-1 text-xs text-danger">{err('offs')}</p>}
        </fieldset>
      ) : (
        <p className="text-xs text-fg-tertiary">{t('shiftRules.branchApplies')}</p>
      )}
      <Field label={t('shiftRules.rateLabel')} help={t('shiftRules.rateHelp')} error={err('rate')}>
        {(id, h) => <Input id={id} aria-describedby={h} inputMode="decimal" value={d.rate} onChange={(e) => set({ rate: e.target.value })} className="sm:w-40" />}
      </Field>
      {rejected ? (
        <p role="alert" className="rounded-md border border-danger/30 bg-danger-bg px-3.5 py-2.5 text-danger">{t('erpRejected', { code: rejected.erpCode ?? '—', message: rejected.message ?? '' })}</p>
      ) : save.error ? (
        <ErrorBanner error={save.error} />
      ) : null}
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="secondary" onClick={onDone} disabled={save.isPending}>{tc('actions.cancel')}</Button>
        <Button variant="primary" type="submit" loading={save.isPending}>{t('shiftRules.save')}</Button>
      </div>
    </form>
  );
}
