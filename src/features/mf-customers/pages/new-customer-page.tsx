'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { MfPage } from '@/features/mf-session';
import { useMfSession } from '@/shared/auth/mf-session';
import { PageHeader, Section } from '@/shared/ui/page';
import { Button } from '@/shared/ui/button';
import { Field, Input, Select } from '@/shared/ui/form';
import { ErrorBanner } from '@/shared/ui/feedback';
import { Dialog } from '@/shared/ui/overlay';
import { formatMoney, pickText } from '@/shared/lib/format';
import { newIdempotencyKey, useCreateCustomer, useDuplicatesCheck, type MfCustomerCreate } from '../api/hooks';
import { PayBadge } from '../components/pay-badge';
import { takaToPoisha, validateNewCustomer, type NewCustomerForm, type Errors } from '../model/new-customer';

const EMPTY: NewCustomerForm = {
  branchId: '', nameBn: '', nameEn: '', fatherName: '', motherName: '', phone: '', village: '', line: '', union: '', upazila: '', district: '', nid: '',
  gName: '', gPhone: '', gAddress: '', receivableTaka: '', takenOn: '', maturityDate: '', planOn: false, instalmentTaka: '', frequency: 'weekly', firstDueDate: '',
};

export function NewCustomerPage() {
  return <MfPage permission="mf.customer.create" flag="mf.module.customers"><Inner /></MfPage>;
}

function Inner() {
  const { t } = useTranslation('mf-customers');
  const router = useRouter();
  const me = useMfSession((s) => s.me);
  const branches = useMemo(() => me?.branches ?? [], [me]);
  const [f, setF] = useState<NewCustomerForm>({ ...EMPTY, branchId: branches[0]?.id ?? '' });
  // The branch list can arrive after the form opens: take the first one then, so the select is never empty on screen but blank in the form.
  useEffect(() => { if (!f.branchId && branches[0]) setF((c) => ({ ...c, branchId: branches[0]!.id })); }, [branches, f.branchId]);
  const [errors, setErrors] = useState<Errors>({});
  const [review, setReview] = useState(false);
  const [key] = useState(() => newIdempotencyKey()); // one key per opening of the form: a retry never makes a second customer
  const create = useCreateCustomer(key);
  const dup = useDuplicatesCheck();
  const set = (k: keyof NewCustomerForm) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF((c) => ({ ...c, [k]: e.target.type === 'checkbox' ? (e.target as HTMLInputElement).checked : e.target.value }));
  // live duplicate check once the NID or mobile looks complete (FR-MF-041)
  useEffect(() => {
    const id = setTimeout(() => { if (f.nid.replace(/\D/g, '').length >= 10 || f.phone.replace(/\D/g, '').length >= 11) dup.mutate({ nid: f.nid || undefined, phone: f.phone || undefined, guarantorPhone: f.gPhone || undefined }); }, 500);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [f.nid, f.phone, f.gPhone]);
  const body = useMemo<MfCustomerCreate | null>(() => (Object.keys(validateNewCustomer(f)).length ? null : toBody(f)), [f]);
  const next = () => {
    const e = validateNewCustomer(f);
    setErrors(e);
    if (!Object.keys(e).length) setReview(true);
  };
  const e = (k: string) => (errors[k] ? t(`errors.${errors[k]}`) : undefined);
  const text = (k: keyof NewCustomerForm, label: string, extra: Partial<React.InputHTMLAttributes<HTMLInputElement>> = {}) => (
    <Field label={t(`f.${label}`)} error={e(k)} required={!['nameEn', 'village', 'union', 'upazila', 'district', 'nid'].includes(k)}>{(id) => <Input id={id} value={String(f[k])} onChange={set(k)} {...extra} />}</Field>
  );
  return (
    <>
      <PageHeader title={t('newTitle')} crumbs={[{ label: t('title'), href: '/mf/customers/' }, { label: t('new') }]} />
      {branches.length === 0 ? (
        <div role="alert" className="mb-4 rounded-md border border-warning/30 bg-warning-bg px-4 py-3 text-sm text-warning">
          <p className="font-medium">{t('noBranches.title')}</p>
          <p className="mt-0.5">{t('noBranches.body')} <Link href="/mf/admin/branches/" className="font-medium underline">{t('noBranches.link')}</Link></p>
        </div>
      ) : null}
      {dup.data?.nidTaken ? <p role="alert" className="mb-3 rounded-md border border-danger/30 bg-danger-bg px-3 py-2 text-sm text-danger">{t('dup.nid')}</p> : null}
      {dup.data?.phoneMatches?.length ? <p role="status" className="mb-3 rounded-md border border-warning/30 bg-warning-bg px-3 py-2 text-sm text-warning">{t('dup.phone', { names: dup.data.phoneMatches.map((c) => pickText(c.name)).join(', ') })}</p> : null}
      <div className="grid gap-6 lg:grid-cols-2">
        <Section title={t('sections.customer')}>
          <div className="space-y-3">
            <Field label={t('f.branch')} required>{(id) => <Select id={id} value={f.branchId} onChange={set('branchId')}><option value="" disabled>{t('f.branchPlaceholder')}</option>{branches.map((b) => <option key={b.id} value={b.id}>{b.code} · {pickText(b.name)}</option>)}</Select>}</Field>
            {text('nameBn', 'nameBn')}{text('nameEn', 'nameEn')}{text('fatherName', 'father')}{text('motherName', 'mother')}
            {text('phone', 'phone', { inputMode: 'tel' })}{text('nid', 'nid', { inputMode: 'numeric' })}
            {text('line', 'addressLine')}{text('village', 'village')}{text('union', 'union')}{text('upazila', 'upazila')}{text('district', 'district')}
          </div>
        </Section>
        <div className="space-y-6">
          <Section title={t('sections.guarantor')}><div className="space-y-3">{text('gName', 'gName')}{text('gPhone', 'gPhone', { inputMode: 'tel' })}{text('gAddress', 'gAddress')}</div></Section>
          <Section title={t('sections.loan')}>
            <div className="space-y-3">
              {text('receivableTaka', 'receivable', { inputMode: 'decimal' })}
              <Field label={t('f.takenOn')} error={e('takenOn')} required>{(id) => <Input id={id} type="date" value={f.takenOn} onChange={set('takenOn')} />}</Field>
              <Field label={t('f.maturity')} error={e('maturityDate')} required>{(id) => <Input id={id} type="date" value={f.maturityDate} onChange={set('maturityDate')} />}</Field>
              <label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" checked={f.planOn} onChange={set('planOn')} />{t('f.planOn')}</label>
              {f.planOn ? (
                <>
                  {text('instalmentTaka', 'instalment', { inputMode: 'decimal' })}
                  <Field label={t('f.frequency')}>{(id) => <Select id={id} value={f.frequency} onChange={set('frequency')}>{['daily', 'weekly', 'monthly'].map((x) => <option key={x} value={x}>{t(`freq.${x}`)}</option>)}</Select>}</Field>
                  <Field label={t('f.firstDue')} error={e('firstDueDate')} required>{(id) => <Input id={id} type="date" value={f.firstDueDate} onChange={set('firstDueDate')} />}</Field>
                </>
              ) : null}
            </div>
          </Section>
        </div>
      </div>
      <div className="mt-6 flex gap-2"><Button onClick={next} disabled={branches.length === 0}>{t('reviewBtn')}</Button></div>
      <Dialog
        open={review && !!body}
        onOpenChange={setReview}
        title={t('review.title')}
        description={t('review.body')}
        footer={<><Button variant="secondary" onClick={() => setReview(false)}>{t('back')}</Button><Button loading={create.isPending} onClick={() => body && create.mutateAsync(body).then((c) => router.replace(`/mf/customers/view/?id=${c.id}`), () => undefined)}>{t('review.save', { name: f.nameBn, amount: formatMoney(takaToPoisha(f.receivableTaka) ?? 0) })}</Button></>}
      >
        <div className="space-y-2 text-sm">
          {create.error ? <ErrorBanner error={create.error} /> : null}
          <p><strong>{f.nameBn}</strong> · {f.fatherName}</p>
          <p className="font-mono">{f.phone}</p>
          <p>{t('f.receivable')}: <strong>{formatMoney(takaToPoisha(f.receivableTaka) ?? 0)}</strong></p>
          <p>{t('f.takenOn')}: {f.takenOn} · {t('f.maturity')}: {f.maturityDate}</p>
          <PayBadge state="onTrack" />
        </div>
      </Dialog>
    </>
  );
}

function toBody(f: NewCustomerForm): MfCustomerCreate {
  const poisha = takaToPoisha(f.receivableTaka) as number;
  return {
    branchId: f.branchId, name: { bn: f.nameBn.trim(), ...(f.nameEn.trim() ? { en: f.nameEn.trim() } : {}) }, fatherName: f.fatherName.trim(), motherName: f.motherName.trim(), phone: f.phone.trim(),
    address: { line: f.line.trim(), ...(f.village ? { village: f.village } : {}), ...(f.union ? { union: f.union } : {}), ...(f.upazila ? { upazila: f.upazila } : {}), ...(f.district ? { district: f.district } : {}) },
    ...(f.nid.trim() ? { nid: f.nid.trim() } : {}), guarantor: { name: f.gName.trim(), phone: f.gPhone.trim(), address: f.gAddress.trim() },
    loan: { openingReceivablePoisha: poisha, takenOn: f.takenOn, maturityDate: f.maturityDate, ...(f.planOn ? { plan: { instalmentAmountPoisha: takaToPoisha(f.instalmentTaka) as number, frequency: f.frequency, firstDueDate: f.firstDueDate } } : {}) },
  };
}
