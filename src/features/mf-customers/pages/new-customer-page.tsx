'use client';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, CircleDashed, FileCheck2, Landmark, Phone, RotateCcw, Save, ShieldCheck, UserRound, UsersRound } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { MfPage } from '@/features/mf-session';
import { useMfCan, useMfSession } from '@/shared/auth/mf-session';
import { isApiError } from '@/shared/api/problem';
import { formatMoney, formatNumber, getFormatPrefs, pickText, toBnDigits } from '@/shared/lib/format';

/** +88 follows the digit preference (English → +88, Bangla digits → +৮৮). */
const dialPrefix = () => (getFormatPrefs().bnDigits ? toBnDigits('+88') : '+88');
import { cn } from '@/shared/lib/cn';
import { todayDhaka, addDays } from '@/shared/lib/time';
import { Button } from '@/shared/ui/button';
import { Field, Input, Select } from '@/shared/ui/form';
import { ErrorBanner } from '@/shared/ui/feedback';
import { Dialog } from '@/shared/ui/overlay';
import { PageHeader } from '@/shared/ui/page';
import { useBranchSamities, useSamityRequired, samityLabel } from '../api/samity';
import { newIdempotencyKey, useCreateCustomer, useDuplicatesCheck, type MfCustomerCreate, type MfCustomerListItem } from '../api/hooks';
import { DateField } from '../components/date-field';
import { DupCard, DupHint, type DupState } from '../components/dup-card';
import { ReviewStep, SchedulePreview } from '../components/review-step';
import { SuccessPanel, type Created } from '../components/success-panel';
import { AffixInput, Combobox, FormCard, Notice, Stepper } from '../components/wizard-ui';
import {
  STEPS, STEP_FIELDS, buildSchedule, clearDraft, digitsOnly, loadDraft, saveDraft, stepErrors, takaToPoisha, toBody, validateNewCustomer,
  type Errors, type NewCustomerForm, type Step,
} from '../model/new-customer';

const EMPTY: NewCustomerForm = {
  branchId: '', samityId: '', nameBn: '', nameEn: '', fatherName: '', motherName: '', phone: '', line: '', nid: '',
  gName: '', gPhone: '', gRelation: '', gAddress: '', receivableTaka: '', takenOn: '', maturityDate: '', bookLoanNo: '', planOn: false, instalmentTaka: '', frequency: 'weekly',
};
const OPTIONAL = new Set<keyof NewCustomerForm>(['nameEn', 'fatherName', 'motherName', 'nid', 'line', 'gName', 'gPhone', 'gRelation', 'gAddress', 'bookLoanNo']);
const GUARANTOR = ['gName', 'gPhone', 'gRelation', 'gAddress'] as const;
const STEP_ICON = [UserRound, Phone, ShieldCheck, Landmark, FileCheck2];
const isMobile = (s: string) => /^(?:\+?88)?01[3-9]\d{8}$/.test(s);
const isNid = (s: string) => /^(\d{10}|\d{13}|\d{17})$/.test(s);

export function NewCustomerPage() {
  return <MfPage permission="mf.customer.create" flag="mf.module.customers"><Inner /></MfPage>;
}

/** One duplicate check per field (NID / member mobile / guarantor mobile), so each warning can say which field it is about. */
function useDup(value: string, valid: boolean, field: 'nid' | 'phone' | 'guarantorPhone') {
  const m = useDuplicatesCheck();
  const { mutate, reset } = m;
  useEffect(() => {
    if (!valid) { reset(); return; }
    const id = setTimeout(() => mutate({ [field]: value }), 450);
    return () => clearTimeout(id);
  }, [value, valid, field, mutate, reset]);
  const current = valid && m.variables?.[field] === value;
  const found = current && m.isSuccess && (m.data.nidTaken || m.data.phoneMatches.length > 0);
  const state: DupState = !valid ? 'idle' : found ? 'match' : current && m.isSuccess ? 'clear' : current && m.isError ? 'error' : 'checking';
  return { state, data: current && m.isSuccess ? m.data : undefined };
}

function Inner() {
  const { t } = useTranslation('mf-customers');
  const me = useMfSession((s) => s.me);
  const branches = useMemo(() => me?.branches ?? [], [me]);
  const [f, setF] = useState<NewCustomerForm>(EMPTY);
  const [stepIx, setStepIx] = useState(0);
  const [reached, setReached] = useState(0);
  const [errors, setErrors] = useState<Errors>({});
  const [ack, setAck] = useState<{ phone?: string; gPhone?: string }>({});
  const [showNid, setShowNid] = useState(true);
  const [confirm, setConfirm] = useState(false);
  const [created, setCreated] = useState<Created | null>(null);
  const [restored, setRestored] = useState(false);
  const [draftNote, setDraftNote] = useState<'saved' | 'failed' | null>(null);
  const [blocked, setBlocked] = useState<'phone' | 'gPhone' | null>(null);
  const hydrated = useRef(false);
  const attempted = useRef(false);
  const [key, setKey] = useState(() => newIdempotencyKey()); // one key per form opening; a retry with the same data reuses it, so a double click never makes two members
  const create = useCreateCustomer(key);
  const formRef = useRef<HTMLFormElement>(null);
  const headRef = useRef<HTMLHeadingElement>(null);
  const phoneCard = useRef<HTMLDivElement>(null);
  const gPhoneCard = useRef<HTMLDivElement>(null);
  const step = STEPS[stepIx]!;

  // draft: restore once on mount (sessionStorage is not there on the server render), then keep it in step with the form
  useEffect(() => {
    const d = loadDraft();
    if (d) {
      setF({ ...EMPTY, ...Object.fromEntries(Object.entries(d.form).filter(([k]) => k in EMPTY)) }); // an older draft may carry fields that no longer exist
      const ix = STEPS.indexOf(d.step);
      setStepIx(ix);
      setReached(ix);
      setRestored(true);
    }
    hydrated.current = true;
  }, []);
  // exactly one branch: it is chosen for you and shown as chosen; several: you must choose (never a silent default). A saved branch that is no longer yours is dropped.
  useEffect(() => {
    if (!branches.length) return;
    setF((c) => {
      if (c.branchId && branches.some((b) => b.id === c.branchId)) return c;
      return { ...c, branchId: branches.length === 1 ? branches[0]!.id : '' };
    });
  }, [branches]);
  useEffect(() => {
    if (!hydrated.current || created) return;
    if (JSON.stringify(f) === JSON.stringify({ ...EMPTY, branchId: f.branchId }) && !restored) return;
    const id = setTimeout(() => saveDraft(f, step), 400);
    return () => clearTimeout(id);
  }, [f, step, created, restored]);

  // samities of the chosen branch (active ones); required only when the server setting is on and the branch has at least one
  const canSamity = useMfCan('mf.samity.view');
  const canManageSamity = useMfCan('mf.samity.manage');
  const samities = useBranchSamities(f.branchId, !!f.branchId);
  const samityList = useMemo(() => samities.data ?? [], [samities.data]);
  const samitySetting = useSamityRequired();
  const samityRequired = samitySetting && samityList.length > 0;
  const samityLoaded = !!f.branchId && samities.isSuccess;
  const all = useMemo(() => validateNewCustomer(f, undefined, { samityRequired }), [f, samityRequired]);
  const phoneD = latinPhone(f.phone);
  const gPhoneD = latinPhone(f.gPhone);
  const nidD = digitsOnly(f.nid);
  const dNid = useDup(nidD, isNid(nidD), 'nid');
  const dPhone = useDup(phoneD, isMobile(phoneD), 'phone');
  const dG = useDup(gPhoneD, isMobile(gPhoneD) && !all.gPhone, 'guarantorPhone');
  const nidTaken = !!dNid.data?.nidTaken;
  const phoneMatches: MfCustomerListItem[] = dPhone.data?.phoneMatches ?? [];
  const gMatches: MfCustomerListItem[] = dG.data?.phoneMatches ?? [];
  const phoneAcked = ack.phone === phoneD;
  const gAcked = ack.gPhone === gPhoneD;

  // a samity that is gone or not active any more (an old draft) is dropped once the list is known
  useEffect(() => {
    if (samityLoaded && f.samityId && !samityList.some((s) => s.id === f.samityId)) setF((c) => ({ ...c, samityId: '' }));
  }, [samityLoaded, samityList, f.samityId]);

  const errCode = (k: string): string | undefined => errors[k] ?? (k === 'nid' && nidTaken ? 'dupNid' : undefined);
  const errText = (k: string) => { const c = errCode(k); return c ? t(`errors.${c}`) : undefined; };

  const change = <K extends keyof NewCustomerForm>(k: K, v: NewCustomerForm[K]) => {
    setF((c) => ({ ...c, [k]: v }));
    setErrors((e) => { if (!(k in e)) return e; const n = { ...e }; delete n[k as string]; return n; });
    if (attempted.current) { attempted.current = false; setKey(newIdempotencyKey()); create.reset(); } // the data changed after a failed save: it is a new request
  };
  const onInput = (k: keyof NewCustomerForm, fn?: (v: string) => string) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => change(k, (fn ? fn(e.target.value) : e.target.value) as never);
  const blur = (k: keyof NewCustomerForm) => () => setErrors((e) => { const c = all[k]; if (c) return { ...e, [k]: c }; if (!(k in e)) return e; const n = { ...e }; delete n[k]; return n; });

  const focusField = (k: string) => requestAnimationFrame(() => (formRef.current?.querySelector<HTMLElement>(`[name="${k}"]`))?.focus());
  const go = useCallback((ix: number) => {
    setStepIx(ix);
    setReached((r) => Math.max(r, ix));
    setBlocked(null);
    requestAnimationFrame(() => { window.scrollTo({ top: 0 }); headRef.current?.focus({ preventScroll: true }); });
  }, []);

  const issues = (s: Step): { errs: Errors; block: 'phone' | 'gPhone' | null } => {
    const errs = stepErrors(all, s);
    if (s === 'contact' && nidTaken && !errs.nid) errs.nid = 'dupNid';
    const block = s === 'contact' && !errs.phone && phoneMatches.length && !phoneAcked ? 'phone' : s === 'guarantor' && !errs.gPhone && gMatches.length && !gAcked ? 'gPhone' : null;
    return { errs, block };
  };
  const next = () => {
    if (step === 'review') return;
    const { errs, block } = issues(step);
    setErrors((e) => { const n = { ...e }; STEP_FIELDS[step].forEach((k) => delete n[k]); return { ...n, ...errs }; });
    const first = STEP_FIELDS[step].find((k) => errs[k]);
    if (first) { setBlocked(null); focusField(first); return; }
    if (block) { setBlocked(block); requestAnimationFrame(() => (block === 'phone' ? phoneCard : gPhoneCard).current?.focus()); return; }
    go(stepIx + 1);
  };

  const body = useMemo<MfCustomerCreate | null>(() => (Object.keys(all).length ? null : toBody(f)), [all, f]);
  const branch = branches.find((b) => b.id === f.branchId);
  const branchName = branch ? pickText(branch.name) : '';
  const samityText = samityLabel(samityList.find((x) => x.id === f.samityId));
  const schedule = useMemo(() => buildSchedule(f), [f]);
  const reviewErrors = step === 'review' ? all : {};
  const save = async () => {
    if (!body) return;
    attempted.current = true;
    try {
      const c = await create.mutateAsync(body);
      clearDraft();
      setCreated({ c: c as Created['c'], f, branchName, samityText });
      setConfirm(false);
      requestAnimationFrame(() => { window.scrollTo({ top: 0 }); document.getElementById('new-customer-done')?.focus({ preventScroll: true }); });
    } catch { setConfirm(false); } // the banner on the review step shows it; the form stays as it is
  };
  const another = () => {
    clearDraft();
    setF({ ...EMPTY, branchId: branches.length === 1 ? branches[0]!.id : '' });
    setCreated(null); setStepIx(0); setReached(0); setErrors({}); setAck({}); setRestored(false); setBlocked(null); attempted.current = false;
    setKey(newIdempotencyKey()); create.reset();
    requestAnimationFrame(() => window.scrollTo({ top: 0 }));
  };
  const discard = () => { clearDraft(); another(); };
  const manualDraft = () => { setDraftNote(saveDraft(f, step) ? 'saved' : 'failed'); setTimeout(() => setDraftNote(null), 3000); };

  const crumbs = [{ label: t('title'), href: '/mf/customers/' }, { label: t('new') }];
  if (created) return (<><PageHeader title={t('newTitle')} crumbs={crumbs} /><SuccessPanel done={created} onAnother={another} /></>);

  // ---- field helpers --------------------------------------------------------------------------------------------
  const text = (k: keyof NewCustomerForm, label: string, o: { help?: string; max?: number; ph?: string; wide?: boolean; input?: React.InputHTMLAttributes<HTMLInputElement>; fn?: (v: string) => string; affix?: { prefix?: string; suffix?: string }; extra?: React.ReactNode } = {}) => {
    const v = String(f[k]);
    const opt = OPTIONAL.has(k);
    return (
      <div className={cn(o.wide && 'sm:col-span-2')}>
        <Field label={opt ? `${t(`f.${label}`)} (${t('wiz.optional')})` : t(`f.${label}`)} help={o.help} error={errText(k)} required={!opt} counter={o.max ? t('wiz.count', { n: formatNumber(v.length), max: formatNumber(o.max) }) : undefined}>
          {(id, d) => <AffixInput id={id} name={k} value={v} onChange={onInput(k, o.fn)} onBlur={blur(k)} placeholder={o.ph} maxLength={o.max} aria-invalid={!!errCode(k)} aria-describedby={d} aria-required={!opt} autoComplete="off" {...o.affix} {...o.input} />}
        </Field>
        {o.extra}
      </div>
    );
  };
  const money = (k: 'receivableTaka' | 'instalmentTaka', label: string, help: string) => text(k, label, { help, ph: t('wiz.ph.money'), affix: { prefix: '৳' }, input: { inputMode: 'decimal' } });
  const date = (k: 'takenOn' | 'maturityDate', label: string, help: string, lim: { min?: string; max?: string } = {}) => (
    <Field label={t(`f.${label}`)} help={help} error={errText(k)} required>{(id, d) => <DateField id={id} name={k} label={t(`f.${label}`)} value={f[k]} onChange={(v) => change(k, v)} onBlur={blur(k)} placeholder={t('wiz.date.placeholder')} invalid={!!errCode(k)} describedBy={d} required {...lim} />}</Field>
  );

  const reachedValid = (i: number) => i <= reached && i !== stepIx && i < 4 && Object.keys(stepErrors(all, STEPS[i]!)).length === 0;
  const stepList = STEPS.map((s, i) => ({ key: s, label: t(`wiz.steps.${s}`), done: reachedValid(i) }));
  const noBranch = branches.length === 0;
  const last = stepIx === STEPS.length - 1;
  const failed = create.isError ? create.error : null;
  const nidDupFail = isApiError(failed) && failed.code === 'NID_DUPLICATE';

  return (
    <>
      <PageHeader title={t('newTitle')} crumbs={crumbs} />
      {noBranch ? (
        <div role="alert" className="mb-4 rounded-md border border-warning/30 bg-warning-bg px-4 py-3 text-sm text-warning">
          <p className="font-medium">{t('noBranches.title')}</p>
          <p className="mt-0.5">{t('noBranches.body')} <Link href="/mf/admin/branches/" className="font-medium underline">{t('noBranches.link')}</Link></p>
        </div>
      ) : null}
      {restored ? (
        <Notice tone="info" role="status" className="mb-4" title={t('wiz.draft.restored')} actions={<Button variant="secondary" onClick={discard}><RotateCcw className="size-4" aria-hidden />{t('wiz.draft.discard')}</Button>}>{t('wiz.draft.note')}</Notice>
      ) : null}
      <Stepper steps={stepList} current={stepIx} reached={reached} label={t('wiz.stepsLabel')} onGo={go} stepWord={t('wiz.stepOf', { n: stepIx + 1, total: STEPS.length })} />

      <form ref={formRef} noValidate onSubmit={(e) => { e.preventDefault(); next(); }} className="mt-5">
        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
          <div className="min-w-0 space-y-4">
            <h2 ref={headRef} tabIndex={-1} className="sr-only">{t('wiz.stepOf', { n: stepIx + 1, total: STEPS.length })} · {t(`wiz.steps.${step}`)}</h2>
            {step !== 'review' && Object.keys(stepErrors(errors, step)).length ? (
              <Notice tone="danger" role="alert" title={t('wiz.errorsOn', { n: formatNumber(Object.keys(stepErrors(errors, step)).length) })} />
            ) : null}

            {step === 'member' ? (
              <>
                <FormCard icon={Landmark} title={t('wiz.cards.branch.title')} hint={t('wiz.cards.branch.hint')}>
                  <div className="sm:col-span-2">
                    <Field label={t('wiz.branchLabel')} help={branches.length === 1 ? t('wiz.branchOne') : t('wiz.branchHelp')} error={errText('branchId')} required>
                      {(id, d) => (
                        <Combobox id={id} name="branchId" value={f.branchId} placeholder={t('f.branchPlaceholder')} listLabel={t('wiz.branchList')} invalid={!!errCode('branchId')} describedBy={d}
                          options={branches.map((b) => ({ value: b.id, label: pickText(b.name), hint: b.code }))} onChange={(v) => { change('branchId', v); change('samityId', ''); }} />
                      )}
                    </Field>
                  </div>
                  {f.branchId && canSamity ? (
                    <div className="sm:col-span-2" data-testid="samity-field">
                      <Field label={samityRequired ? t('samity.pick') : `${t('samity.pick')} (${t('wiz.optional')})`} help={samityList.length ? t('samity.help') : undefined} error={errText('samityId')} required={samityRequired}>
                        {(id, d) => (
                          <Combobox id={id} name="samityId" value={f.samityId} placeholder={t('samity.none')} listLabel={t('samity.list')} invalid={!!errCode('samityId')} describedBy={d}
                            options={[{ value: '', label: samityRequired ? t('samity.choose') : t('samity.none') }, ...samityList.map((s) => ({ value: s.id, label: pickText(s.name), hint: s.code }))]} onChange={(v) => change('samityId', v)} />
                        )}
                      </Field>
                      {samityLoaded && !samityList.length ? (
                        <p className="mt-1.5 text-sm text-fg-secondary" data-testid="samity-empty">
                          {t('samity.noneInBranch')}{' '}
                          {canManageSamity ? <Link href="/mf/samities/" className="font-medium text-primary underline">{t('samity.create')}</Link> : null}
                        </p>
                      ) : null}
                    </div>
                  ) : null}
                </FormCard>
                <FormCard icon={UserRound} title={t('wiz.cards.member.title')} hint={t('wiz.cards.member.hint')}>
                  {text('nameBn', 'nameBn', { help: t('wiz.help.nameBn'), ph: t('wiz.ph.nameBn'), max: 80 })}
                  {text('nameEn', 'nameEn', { help: t('wiz.help.nameEn'), ph: t('wiz.ph.nameEn'), max: 80 })}
                  {text('fatherName', 'father', { max: 80 })}
                  {text('motherName', 'mother', { max: 80 })}
                </FormCard>
              </>
            ) : null}

            {step === 'contact' ? (
              <>
                <FormCard icon={Phone} title={t('wiz.cards.contact.title')} hint={t('wiz.cards.contact.hint')}>
                  {text('phone', 'phone', { help: t('wiz.help.phone'), ph: t('wiz.ph.phone'), affix: { prefix: dialPrefix() }, fn: (v) => digitsOnly(v, 13), input: { inputMode: 'tel', maxLength: 13 }, extra: !errCode('phone') ? <div className="mt-1.5"><DupHint state={dPhone.state} /></div> : null })}
                  <div>
                    <Field label={t('f.nid')} help={`${t('wiz.help.nid')}`} error={errText('nid')} required counter={t('wiz.count', { n: formatNumber(nidD.length), max: formatNumber(17) })}>
                      {(id, d) => (
                        <span className="relative block">
                          <Input id={id} name="nid" value={f.nid} onChange={onInput('nid', (v) => digitsOnly(v))} onBlur={blur('nid')} placeholder={t('wiz.ph.nid')} inputMode="numeric" autoComplete="off" aria-invalid={!!errCode('nid')} aria-describedby={d} aria-required className={cn('tabular pe-12 tracking-wider', !showNid && '[-webkit-text-security:disc]')} />
                          <button type="button" onClick={() => setShowNid((s) => !s)} aria-pressed={!showNid} aria-label={showNid ? t('wiz.help.nidHide') : t('wiz.help.nidShow')} className="absolute inset-y-0 end-0 grid w-11 place-items-center text-fg-tertiary hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40">{showNid ? <EyeOff /> : <Eye />}</button>
                        </span>
                      )}
                    </Field>
                    {!errCode('nid') ? <div className="mt-1.5"><DupHint state={dNid.state} /></div> : null}
                  </div>
                  {text('line', 'addressLine', { ph: t('wiz.ph.line'), max: 120, wide: true })}
                  {nidTaken ? <div className="sm:col-span-2"><DupCard kind="nid" matches={[]} /></div> : null}
                  {phoneMatches.length ? <div className="sm:col-span-2"><DupCard ref={phoneCard} kind="phone" matches={phoneMatches} acked={phoneAcked} onAck={() => { setAck((a) => ({ ...a, phone: phoneD })); setBlocked(null); }} onUndo={() => setAck((a) => ({ ...a, phone: undefined }))} />{blocked === 'phone' ? <p role="alert" className="mt-1.5 text-sm text-danger">{t('wiz.dup.phoneBody')}</p> : null}</div> : null}
                </FormCard>
              </>
            ) : null}

            {step === 'guarantor' ? (
              <FormCard icon={ShieldCheck} title={t('wiz.cards.guarantor.title')} hint={t('wiz.cards.guarantor.hint')}>
                {text('gName', 'gName', { max: 80 })}
                {text('gRelation', 'relation', { max: 40, ph: t('wiz.ph.relation') })}
                {text('gPhone', 'gPhone', { help: t('wiz.help.gPhone'), ph: t('wiz.ph.phone'), affix: { prefix: dialPrefix() }, fn: (v) => digitsOnly(v, 13), input: { inputMode: 'tel', maxLength: 13 }, extra: !errCode('gPhone') ? <div className="mt-1.5"><DupHint state={dG.state} /></div> : null })}
                {text('gAddress', 'gAddress', { ph: t('wiz.ph.gAddress'), max: 120, wide: true })}
                {gMatches.length ? <div className="sm:col-span-2"><DupCard ref={gPhoneCard} kind="gPhone" matches={gMatches} acked={gAcked} onAck={() => { setAck((a) => ({ ...a, gPhone: gPhoneD })); setBlocked(null); }} onUndo={() => setAck((a) => ({ ...a, gPhone: undefined }))} />{blocked === 'gPhone' ? <p role="alert" className="mt-1.5 text-sm text-danger">{t('wiz.dup.phoneBody')}</p> : null}</div> : null}
              </FormCard>
            ) : null}

            {step === 'loan' ? (
              <>
                <FormCard icon={Landmark} title={t('wiz.cards.loan.title')} hint={t('wiz.cards.loan.hint')}>
                  <div className="sm:col-span-2">{money('receivableTaka', 'receivable', t('wiz.help.receivable'))}</div>
                  {date('takenOn', 'takenOn', t('wiz.help.takenOn'), { max: todayDhaka() })}
                  {date('maturityDate', 'maturity', t('wiz.help.maturity'), { min: f.takenOn ? addDay(f.takenOn) : undefined })}
                  {text('bookLoanNo', 'bookNo', { help: t('wiz.help.bookNo'), max: 20, ph: t('wiz.ph.bookNo') })}
                </FormCard>
                <FormCard icon={CircleDashed} title={t('wiz.cards.plan.title')} hint={t('wiz.cards.plan.hint')}>
                  <label className={cn('flex min-h-12 cursor-pointer items-center gap-3 rounded-md border px-3 sm:col-span-2', f.planOn ? 'border-primary bg-primary-subtle text-primary-subtle-fg' : 'border-line-strong bg-surface')}>
                    <input type="checkbox" name="planOn" checked={f.planOn} onChange={(e) => change('planOn', e.target.checked)} className="size-5 accent-[var(--primary)]" />
                    <span className="font-medium">{t('f.planOn')}</span>
                  </label>
                  {f.planOn ? (
                    <>
                      {money('instalmentTaka', 'instalment', t('wiz.help.instalment'))}
                      <Field label={t('f.frequency')} required>{(id, d) => <Select id={id} name="frequency" value={f.frequency} onChange={onInput('frequency')} aria-describedby={d}>{['daily', 'weekly', 'monthly'].map((x) => <option key={x} value={x}>{t(`freq.${x}`)}</option>)}</Select>}</Field>
                      <div className="sm:col-span-2"><SchedulePreview f={f} schedule={schedule} compact /></div>
                    </>
                  ) : null}
                </FormCard>
              </>
            ) : null}

            {step === 'review' ? (
              <>
                <ReviewStep f={f} samity={samityText} branchLabel={branch ? `${branch.code} · ${branchName}` : ''} errors={reviewErrors} onEdit={(s) => go(STEPS.indexOf(s))} />
                {failed ? (
                  <div className="space-y-2" id="new-customer-fail">
                    <p className="text-sm font-semibold text-danger">{t('wiz.fail.title')}</p>
                    <ErrorBanner error={failed} message={nidDupFail ? t('wiz.fail.nidTaken') : undefined} onRetry={nidDupFail ? undefined : () => void save()} />
                    {nidDupFail ? <Button variant="secondary" onClick={() => { go(1); focusField('nid'); }}>{t('wiz.fail.fixNid')}</Button> : <p className="text-sm text-fg-tertiary">{t('wiz.fail.retryNote')}</p>}
                  </div>
                ) : null}
              </>
            ) : null}
          </div>

          <aside aria-label={t('wiz.summary.title')} className="hidden lg:sticky lg:top-20 lg:block lg:max-h-[calc(100dvh-10.5rem)] lg:overflow-y-auto">
            <SummaryCard f={f} branchName={branchName} stepIx={stepIx} reached={reached} valid={(i) => reachedValid(i)} onGo={go} />
          </aside>
        </div>

        <div className="sticky bottom-0 z-20 -mx-4 mt-6 border-t border-line bg-surface/95 px-4 py-3 backdrop-blur lg:-mx-6 lg:px-6">
          <div className="mx-auto flex max-w-[1600px] items-center gap-2">
            {stepIx === 0 ? (
              <Link href="/mf/customers/" className="inline-flex h-10 min-h-11 items-center rounded-sm px-3 text-base font-medium text-fg-secondary hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40">{t('wiz.nav.cancel')}</Link>
            ) : (
              <Button variant="secondary" size="lg" className="max-sm:px-3" onClick={() => go(stepIx - 1)}><ArrowLeft className="size-4 rtl:rotate-180" aria-hidden />{t('wiz.nav.back')}</Button>
            )}
            <Button variant="ghost" size="lg" onClick={manualDraft} aria-label={t('wiz.draft.save')} className="max-sm:px-3"><Save className="size-4" aria-hidden /><span className="max-sm:hidden">{t('wiz.draft.save')}</span></Button>
            <span role="status" className="hidden text-sm text-fg-tertiary sm:inline">{draftNote === 'saved' ? <span className="inline-flex items-center gap-1 text-success"><Check className="size-4" aria-hidden />{t('wiz.draft.saved')}</span> : draftNote === 'failed' ? t('wiz.draft.failed') : null}</span>
            <span className="ms-auto" />
            {last ? (
              <Button variant="primary" size="lg" disabled={!body || noBranch} onClick={() => setConfirm(true)}><Check className="size-4" aria-hidden />{t('wiz.review.save')}</Button>
            ) : (
              <Button variant="primary" size="lg" type="submit" disabled={noBranch} className="max-sm:px-4">{step === 'guarantor' && !GUARANTOR.some((k) => f[k].trim()) ? t('wiz.nav.skip') : stepIx === STEPS.length - 2 ? t('wiz.nav.toReview') : t('wiz.nav.next')}<ArrowRight className="size-4 rtl:rotate-180" aria-hidden /></Button>
            )}
          </div>
        </div>
      </form>

      <Dialog
        open={confirm}
        onOpenChange={(o) => { if (!create.isPending) setConfirm(o); }}
        title={t('wiz.confirm.title')}
        description={t('wiz.confirm.body', { name: f.nameBn, branch: branchName, amount: formatMoney(takaToPoisha(f.receivableTaka) ?? 0) })}
        footer={<><Button variant="secondary" size="lg" disabled={create.isPending} onClick={() => setConfirm(false)}>{t('wiz.confirm.no')}</Button><Button variant="primary" size="lg" loading={create.isPending} onClick={() => void save()}>{create.isPending ? t('wiz.review.saving') : t('wiz.confirm.yes')}</Button></>}
      >
        <p className="text-sm text-fg-tertiary">{t('wiz.fail.retryNote')}</p>
      </Dialog>
    </>
  );
}

const addDay = (d: string) => addDays(d, 1);
const latinPhone = (s: string) => digitsOnly(s, 13);

/** Sticky card on desktop: what has been entered so far and where each step stands. */
function SummaryCard({ f, branchName, stepIx, reached, valid, onGo }: { f: NewCustomerForm; branchName: string; stepIx: number; reached: number; valid: (i: number) => boolean; onGo: (i: number) => void }) {
  const { t } = useTranslation('mf-customers');
  const none = <span className="text-fg-tertiary">{t('wiz.summary.empty')}</span>;
  const rec = takaToPoisha(f.receivableTaka);
  const rows: [string, React.ReactNode][] = [
    [t('wiz.summary.member'), f.nameBn || none],
    [t('wiz.summary.branch'), branchName || none],
    [t('wiz.summary.phone'), f.phone ? <span className="tabular font-mono">{f.phone}</span> : none],
    [t('wiz.summary.guarantor'), f.gName || none],
    [t('wiz.summary.receivable'), rec ? <span className="font-semibold tabular">{formatMoney(rec)}</span> : none],
  ];
  return (
    <div className="rounded-md border border-line bg-surface shadow-e1">
      <h2 className="flex items-center gap-2 border-b border-line px-4 py-3 text-md font-semibold text-fg"><UsersRound className="size-4 text-primary" aria-hidden />{t('wiz.summary.title')}</h2>
      <dl className="space-y-2.5 px-4 py-3 text-sm">
        {rows.map(([k, v]) => <div key={k}><dt className="text-fg-tertiary">{k}</dt><dd className="mt-0.5 break-words text-base text-fg">{v}</dd></div>)}
      </dl>
      <div className="border-t border-line px-4 py-3">
        <p className="mb-2 text-sm font-medium text-fg-secondary">{t('wiz.summary.progress')}</p>
        <ol className="space-y-1">
          {STEPS.map((s, i) => {
            const Icon = STEP_ICON[i]!;
            const cur = i === stepIx;
            const done = valid(i);
            return (
              <li key={s}>
                <button type="button" disabled={i > reached || cur} onClick={() => onGo(i)} aria-current={cur ? 'step' : undefined} className={cn('flex min-h-9 w-full items-center gap-2 rounded-sm px-2 text-start text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40', cur ? 'bg-primary-subtle font-semibold text-primary-subtle-fg' : done ? 'text-fg hover:bg-surface-hover' : 'text-fg-tertiary')}>
                  {done ? <Check className="size-4 text-success" aria-hidden strokeWidth={3} /> : <Icon className="size-4" aria-hidden />}
                  <span className="flex-1">{t(`wiz.steps.${s}`)}</span>
                  <span className="text-xs">{cur ? t('wiz.summary.current') : done ? t('wiz.summary.done') : ''}</span>
                </button>
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}

function Eye() { return <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" /><circle cx="12" cy="12" r="3" /></svg>; }
function EyeOff() { return <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M9.9 5.1A10 10 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-3.2 4.2M6.6 6.6A17 17 0 0 0 2 12s3.5 7 10 7a9.7 9.7 0 0 0 4.4-1" /><path d="m2 2 20 20" /><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" /></svg>; }
