'use client';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { pickText } from '@/shared/lib/format';
import { useUi } from '@/shared/lib/ui-store';
import { Button } from '@/shared/ui/button';
import { ErrorBanner } from '@/shared/ui/feedback';
import { Field, Input, Select, Textarea } from '@/shared/ui/form';
import { Dialog } from '@/shared/ui/overlay';
import { useCustomerMutations, type MfCustomer } from '../api/hooks';
import { useMemberMutations, useStaffOptions } from '../api/detail-hooks';

const BD_MOBILE = /^(?:\+?88)?01[3-9]\d{8}$/;
export const isBdMobile = (s: string) => BD_MOBILE.test(s.replace(/[\s-]/g, ''));

/** Assign the member to a field officer (or to nobody). */
export function AssignDialog({ c, onClose }: { c: MfCustomer; onClose: () => void }) {
  const { t } = useTranslation('mf-customers');
  const staff = useStaffOptions(true);
  const m = useMemberMutations(c.id);
  const [to, setTo] = useState(c.assignee?.id ?? '');
  const [error, setError] = useState<unknown>(null);
  const locale = useUi((s) => s.locale);
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()} title={t('d.assignTitle')} description={`${pickText(c.name)} · ${c.code}`}
      footer={<><Button variant="secondary" onClick={onClose}>{t('cancel')}</Button><Button variant="primary" loading={m.assign.isPending} onClick={() => m.assign.mutateAsync(to || null).then(onClose, setError)}>{t('d.save')}</Button></>}>
      <div className="space-y-3">
        {error ? <ErrorBanner error={error} /> : null}
        {staff.error ? <ErrorBanner error={staff.error} /> : null}
        <Field label={t('assignee')}>
          {(id) => (
            <Select id={id} value={to} onChange={(e) => setTo(e.target.value)}>
              <option value="">{t('unassign')}</option>
              {(staff.data?.items ?? []).filter((u) => u.active !== false || u.id === to).map((u) => <option key={u.id} value={u.id}>{pickText(u.name, locale)}{u.employeeCode ? ` · ${u.employeeCode}` : ''}</option>)}
            </Select>
          )}
        </Field>
      </div>
    </Dialog>
  );
}

/** Edit what the member's file says (FR-MF-043). A change of name or father's name needs a reason (the server asks for it). */
export function EditDialog({ c, onClose }: { c: MfCustomer; onClose: () => void }) {
  const { t } = useTranslation('mf-customers');
  const m = useCustomerMutations();
  const [f, setF] = useState({
    nameBn: c.name.bn ?? '', nameEn: c.name.en ?? '', father: c.fatherName ?? '', mother: c.motherName ?? '', line: c.address?.line ?? '', village: c.address?.village ?? '', note: c.note ?? '',
    gName: c.guarantor?.name ?? '', gAddress: c.guarantor?.address ?? '', gRelation: c.guarantor?.relation ?? '', reason: '',
  });
  const [error, setError] = useState<unknown>(null);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF((s) => ({ ...s, [k]: e.target.value }));
  const idChange = f.nameBn.trim() !== (c.name.bn ?? '') || f.nameEn.trim() !== (c.name.en ?? '') || f.father.trim() !== (c.fatherName ?? '');
  // only the Bangla name is required: father, mother, address and guarantor may be left empty (owner 2026-12-05)
  const ok = f.nameBn.trim() && (!idChange || f.reason.trim().length >= 5);
  const save = () =>
    m.patch.mutateAsync({
      id: c.id, version: c.version,
      body: {
        name: { bn: f.nameBn.trim(), ...(f.nameEn.trim() ? { en: f.nameEn.trim() } : {}) }, fatherName: f.father.trim(), motherName: f.mother.trim(),
        address: { ...c.address, line: f.line.trim(), ...(f.village.trim() ? { village: f.village.trim() } : {}) },
        guarantor: { ...c.guarantor, name: f.gName.trim(), address: f.gAddress.trim(), ...(f.gRelation.trim() ? { relation: f.gRelation.trim() } : {}) },
        ...(f.note.trim() ? { note: f.note.trim() } : {}), ...(idChange ? { reason: f.reason.trim() } : {}),
      },
    }).then(onClose, setError);
  const text = (k: keyof typeof f, label: string, required = true) => <Field label={label} required={required}>{(id) => <Input id={id} value={f[k]} onChange={set(k)} />}</Field>;
  return (
    <Dialog open wide onOpenChange={(o) => !o && onClose()} title={t('d.editTitle')} description={`${pickText(c.name)} · ${c.code}`}
      footer={<><Button variant="secondary" onClick={onClose}>{t('cancel')}</Button><Button variant="primary" disabled={!ok} loading={m.patch.isPending} onClick={save}>{t('d.save')}</Button></>}>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {error ? <div className="sm:col-span-2"><ErrorBanner error={error} /></div> : null}
        {text('nameBn', t('f.nameBn'))}{text('nameEn', t('f.nameEn'), false)}
        {text('father', t('f.father'))}{text('mother', t('f.mother'))}
        {text('line', t('f.addressLine'))}{text('village', t('f.village'), false)}
        {text('gName', t('f.gName'))}{text('gRelation', t('d.relation'), false)}
        <div className="sm:col-span-2">{text('gAddress', t('f.gAddress'), false)}</div>
        <div className="sm:col-span-2"><Field label={t('d.note')}>{(id) => <Textarea id={id} rows={2} maxLength={500} value={f.note} onChange={set('note')} />}</Field></div>
        {idChange ? <div className="sm:col-span-2"><Field label={t('reason')} required>{(id) => <Input id={id} value={f.reason} onChange={set('reason')} />}</Field></div> : null}
      </div>
    </Dialog>
  );
}

/** Add one more number (customer's or guarantor's). Numbers are checked as Bangladesh mobiles; the server checks again. */
export function PhoneAddDialog({ c, onClose }: { c: MfCustomer; onClose: () => void }) {
  const { t } = useTranslation('mf-customers');
  const m = useMemberMutations(c.id);
  const [number, setNumber] = useState('');
  const [label, setLabel] = useState('other');
  const [of, setOf] = useState('customer');
  const [error, setError] = useState<unknown>(null);
  const bad = number.length > 0 && !isBdMobile(number);
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()} title={t('d.phoneAddTitle')} description={`${pickText(c.name)} · ${c.code}`}
      footer={<><Button variant="secondary" onClick={onClose}>{t('cancel')}</Button><Button variant="primary" disabled={!number || bad} loading={m.addPhones.isPending} onClick={() => m.addPhones.mutateAsync([{ number: number.replace(/[\s-]/g, ''), label, of }]).then(onClose, setError)}>{t('d.phoneAdd')}</Button></>}>
      <div className="space-y-3">
        {error ? <ErrorBanner error={error} /> : null}
        <Field label={t('f.phone')} required error={bad ? t('errors.mobile') : undefined}>{(id, d) => <Input id={id} aria-describedby={d} aria-invalid={bad} inputMode="tel" autoComplete="off" dir="ltr" value={number} onChange={(e) => setNumber(e.target.value)} placeholder="01XXXXXXXXX" />}</Field>
        <Field label={t('d.phoneOf')}>{(id) => <Select id={id} value={of} onChange={(e) => setOf(e.target.value)}><option value="customer">{t('d.of.customer')}</option><option value="guarantor">{t('d.of.guarantor')}</option></Select>}</Field>
        <Field label={t('d.phoneLabel')}>{(id) => <Select id={id} value={label} onChange={(e) => setLabel(e.target.value)}>{['spouse', 'child', 'parent', 'shop', 'other'].map((l) => <option key={l} value={l}>{t(`d.label.${l}`)}</option>)}</Select>}</Field>
      </div>
    </Dialog>
  );
}

export function PhoneRemoveDialog({ c, number, masked, onClose }: { c: MfCustomer; number: string; masked: string; onClose: () => void }) {
  const { t } = useTranslation('mf-customers');
  const m = useMemberMutations(c.id);
  const [error, setError] = useState<unknown>(null);
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()} title={t('d.phoneRemoveTitle')} description={t('d.phoneRemoveBody', { number: masked })}
      footer={<><Button variant="secondary" onClick={onClose}>{t('cancel')}</Button><Button variant="destructive" loading={m.removePhone.isPending} onClick={() => m.removePhone.mutateAsync(number).then(onClose, setError)}>{t('d.phoneRemove')}</Button></>}>
      {error ? <ErrorBanner error={error} /> : null}
    </Dialog>
  );
}
