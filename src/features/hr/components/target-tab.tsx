'use client';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pencil } from 'lucide-react';
import { cn } from '@/shared/lib/cn';
import { useGate } from '@/shared/feature/useGate';
import type { StaffTabProps } from '@/shared/feature/types';
import { formatMoney, formatMonth, formatNumber, formatPercent, pickText } from '@/shared/lib/format';
import { todayDhaka } from '@/shared/lib/time';
import { useUi } from '@/shared/lib/ui-store';
import { Button } from '@/shared/ui/button';
import { ErrorBanner } from '@/shared/ui/feedback';
import { Field, Input, Textarea } from '@/shared/ui/form';
import { MoneyText } from '@/shared/ui/money';
import { Dialog } from '@/shared/ui/overlay';
import { useHrPerformance, useSetHrTarget } from '../api/hr';
import { erpRejected, isNotLinked, monthOf, parseTargetDraft, pctRatio, type HrPerformance, type TargetDraft } from '../model/hr';
import { ErpSourceLine, HrState, MonthStepper, NotLinkedNote } from './hr-common';
import { OwnerRules } from './owner-rules';

export function Progress({ ratio, label }: { ratio: number; label: string }) {
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-hover" role="img" aria-label={label}>
      <div className={cn('h-full rounded-full', ratio >= 1 ? 'bg-success' : ratio >= 0.6 ? 'bg-primary' : 'bg-warning')} style={{ width: `${Math.min(100, ratio * 100)}%` }} />
    </div>
  );
}

/** "৳1,25,000 of ৳5,00,000 · 25%" with the ERP's percentage (FR-HR-005). */
export function Achievement({ label, done, target, pct, testId }: { label: string; done: number; target: number | null; pct: number | null; testId?: string }) {
  const { t } = useTranslation('hr');
  const r = pctRatio(pct);
  return (
    <div className="space-y-1.5" data-testid={testId}>
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-xs font-medium text-fg-tertiary">{label}</span>
        {r != null && <span className={cn('tabular text-sm font-semibold', r >= 1 ? 'text-success' : 'text-fg')}>{formatPercent(r, { decimals: Number.isInteger(pct) ? 0 : 1 })}</span>}
      </div>
      <MoneyText poisha={done} className="text-lg font-semibold" />
      {r != null && <Progress ratio={r} label={t('target.achieved', { pct: formatPercent(r) })} />}
      <p className="text-xs text-fg-tertiary">{target != null ? t('target.of', { target: formatMoney(target) }) : t('target.noTarget')}</p>
    </div>
  );
}

/** FR-W-081 tab "Target": one monthly sales and collection total per person (ERP), achievement and per-branch breakdown. */
export function HrTargetTab({ userId, name }: StaffTabProps) {
  const { t } = useTranslation('hr');
  const locale = useUi((s) => s.locale);
  const gate = useGate();
  const [month, setMonth] = useState(() => monthOf(todayDhaka()));
  const [editing, setEditing] = useState(false);
  const q = useHrPerformance(userId, month);
  const canSet = gate.can('target.manage') && month >= monthOf(todayDhaka());
  return (
    <div className="space-y-4" data-testid="hr-target">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <MonthStepper month={month} onChange={setMonth} allowNext />
        {canSet && q.data?.linked && (
          <Button variant="secondary" size="sm" onClick={() => setEditing(true)} className="max-sm:h-11">
            <Pencil className="size-3.5" aria-hidden />
            {t('target.set')}
          </Button>
        )}
      </div>
      <HrState q={q} userId={userId}>
        {(p) => !p.linked ? <NotLinkedNote userId={userId} /> : (
          <>
            <ErpSourceLine erpFetchedAt={p.erpFetchedAt} stale={p.stale} />
            <div className="grid gap-4 rounded-md border border-line px-4 py-3.5 sm:grid-cols-2">
              <Achievement label={t('target.sales')} done={p.salesPoisha} target={p.salesTargetPoisha} pct={p.salesAchievementPct} testId="hr-sales" />
              <Achievement label={t('target.collections')} done={p.collectionsPoisha} target={p.collectionTargetPoisha} pct={p.collectionAchievementPct} testId="hr-collections" />
            </div>
            {p.notes && <p className="text-sm text-fg-secondary">{t('target.notes', { notes: p.notes })}</p>}
            <section>
              <h3 className="mb-2 text-sm font-semibold text-fg-secondary">{t('target.byBranch')}</h3>
              {p.branches.length ? (
                <ul className="divide-y divide-line overflow-hidden rounded-md border border-line" data-testid="hr-branches">
                  {p.branches.map((b) => (
                    <li key={b.erpBranchId} className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1 px-3.5 py-2.5 text-sm">
                      <span className="min-w-0 font-medium text-fg" lang={b.name ? locale : undefined}>{b.name ? pickText(b.name, locale) : (b.erpBranchName ?? b.erpBranchId)}</span>
                      <span className="tabular flex flex-col items-end text-xs text-fg-secondary">
                        <span>{t('target.branchSales', { amount: formatMoney(b.salesPoisha), n: formatNumber(b.salesCount) })}</span>
                        <span>{t('target.branchCollections', { amount: formatMoney(b.collectionsPoisha) })}</span>
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-fg-tertiary">{t('target.noBranches')}</p>
              )}
              <p className="mt-2 text-xs text-fg-tertiary">{t('rules.target')}</p>
            </section>
            <OwnerRules only={['target']} />
          </>
        )}
      </HrState>
      {canSet && <TargetDialog open={editing} onOpenChange={setEditing} userId={userId} name={name} month={month} current={q.data} />}
    </div>
  );
}

const toTaka = (p: number | null | undefined) => (p == null ? '' : String(Math.round(p / 100)));

/**
 * Set the month's totals. Two steps: the form, then a confirmation that names the person, the month and both
 * amounts (CLAUDE.md §3: money confirms name the amount). Not optimistic.
 */
export function TargetDialog({ open, onOpenChange, userId, name, month, current }: { open: boolean; onOpenChange: (o: boolean) => void; userId: string; name: string; month: string; current?: Pick<HrPerformance, 'salesTargetPoisha' | 'collectionTargetPoisha'> & { notes?: string | null } }) {
  const { t } = useTranslation('hr');
  const { t: tc } = useTranslation();
  const [d, setD] = useState<TargetDraft>({ sales: '', collection: '', notes: '' });
  const [step, setStep] = useState<'form' | 'confirm'>('form');
  const [shown, setShown] = useState<Partial<Record<keyof TargetDraft, string>>>({});
  const save = useSetHrTarget(userId);
  useEffect(() => {
    if (open) {
      setD({ sales: toTaka(current?.salesTargetPoisha), collection: toTaka(current?.collectionTargetPoisha), notes: current?.notes ?? '' });
      setStep('form');
      setShown({});
      save.reset();
    }
    // reset only when the dialog opens
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  const parsed = parseTargetDraft(d, month);
  const busy = save.isPending;
  const err = (k: keyof TargetDraft) => (shown[k] ? t(`target.${shown[k]}`) : undefined);
  const next = () => {
    setShown(parsed.errors);
    if (parsed.body) setStep('confirm');
  };
  const submit = async () => {
    if (!parsed.body || busy) return;
    try {
      await save.mutateAsync(parsed.body);
      onOpenChange(false);
    } catch {
      /* shown below */
    }
  };
  const amount = (p: number | null) => (p == null ? t('target.none') : formatMoney(p));
  const rejected = erpRejected(save.error);
  return (
    <Dialog
      open={open}
      onOpenChange={(o) => !busy && onOpenChange(o)}
      title={t('target.dialogTitle', { name, month: formatMonth(month) })}
      description={t('target.dialogHelp')}
      footer={
        step === 'form' ? (
          <>
            <Button variant="secondary" onClick={() => onOpenChange(false)}>{tc('actions.cancel')}</Button>
            <Button variant="primary" onClick={next}>{t('target.review')}</Button>
          </>
        ) : (
          <>
            <Button variant="secondary" onClick={() => setStep('form')} disabled={busy}>{t('target.back')}</Button>
            <Button variant={parsed.removes ? 'destructive' : 'primary'} onClick={submit} loading={busy} data-testid="hr-target-confirm">
              {parsed.removes ? t('target.confirmRemove') : t('target.confirm', { sales: amount(parsed.body!.salesTargetPoisha), collection: amount(parsed.body!.collectionTargetPoisha) })}
            </Button>
          </>
        )
      }
    >
      {step === 'form' ? (
        <form
          className="space-y-4 py-1"
          onSubmit={(e) => {
            e.preventDefault();
            next();
          }}
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t('target.salesTaka')} error={err('sales')} help={t('target.emptyHelp')}>
              {(id, h) => <Input id={id} aria-describedby={h} aria-invalid={!!shown.sales} inputMode="numeric" value={d.sales} onChange={(e) => setD({ ...d, sales: e.target.value })} autoFocus />}
            </Field>
            <Field label={t('target.collectionTaka')} error={err('collection')} help={t('target.emptyHelp')}>
              {(id, h) => <Input id={id} aria-describedby={h} aria-invalid={!!shown.collection} inputMode="numeric" value={d.collection} onChange={(e) => setD({ ...d, collection: e.target.value })} />}
            </Field>
          </div>
          <Field label={t('target.notesLabel')} error={err('notes')}>
            {(id, h) => <Textarea id={id} aria-describedby={h} value={d.notes} onChange={(e) => setD({ ...d, notes: e.target.value })} />}
          </Field>
        </form>
      ) : (
        <div className="space-y-3 py-1 text-sm" data-testid="hr-target-review">
          <p className="text-fg">{parsed.removes ? t('target.reviewRemove', { name, month: formatMonth(month) }) : t('target.reviewSet', { name, month: formatMonth(month) })}</p>
          {!parsed.removes && (
            <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-md border border-line bg-line [&>*]:bg-surface">
              <div className="px-3.5 py-2.5"><dt className="text-xs text-fg-tertiary">{t('target.sales')}</dt><dd className="tabular font-semibold">{amount(parsed.body!.salesTargetPoisha)}</dd></div>
              <div className="px-3.5 py-2.5"><dt className="text-xs text-fg-tertiary">{t('target.collections')}</dt><dd className="tabular font-semibold">{amount(parsed.body!.collectionTargetPoisha)}</dd></div>
            </dl>
          )}
          {rejected ? (
            <p role="alert" className="rounded-md border border-danger/30 bg-danger-bg px-3.5 py-2.5 text-danger">{t('erpRejected', { code: rejected.erpCode ?? '—', message: rejected.message ?? '' })}</p>
          ) : isNotLinked(save.error) ? (
            <p role="alert" className="rounded-md border border-warning/40 bg-warning-bg px-3.5 py-2.5 text-fg">{t('notLinked.title')}</p>
          ) : save.error ? (
            <ErrorBanner error={save.error} />
          ) : null}
        </div>
      )}
    </Dialog>
  );
}
