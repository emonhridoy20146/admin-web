'use client';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/shared/ui/button';
import { Field, Input, Select } from '@/shared/ui/form';
import { ErrorBanner } from '@/shared/ui/feedback';
import { Dialog } from '@/shared/ui/overlay';
import { newIdempotencyKey, useCreateLoan } from '../api/hooks';
import { takaToPoisha } from '../model/new-customer';

/** A new loan for an existing member (FR-MF-040). The amount is what the member still owes in total. */
export function NewLoanDialog({ customerId, open, onOpenChange }: { customerId: string; open: boolean; onOpenChange: (o: boolean) => void }) {
  const { t } = useTranslation('mf-customers');
  const [key] = useState(() => newIdempotencyKey());
  const create = useCreateLoan(key);
  const [f, setF] = useState({ taka: '', takenOn: '', maturityDate: '', planOn: false, instalment: '', frequency: 'weekly', firstDue: '' });
  const set = (k: keyof typeof f) => (e: { target: { value: string; checked?: boolean; type?: string } }) => setF((x) => ({ ...x, [k]: e.target.type === 'checkbox' ? !!e.target.checked : e.target.value }));
  const poisha = takaToPoisha(f.taka);
  const inst = takaToPoisha(f.instalment);
  const ok = poisha !== null && !!f.takenOn && !!f.maturityDate && (!f.planOn || (inst !== null && !!f.firstDue));
  const submit = () => {
    if (!ok || poisha === null) return;
    void create.mutateAsync({
      customerId, openingReceivablePoisha: poisha, takenOn: f.takenOn, maturityDate: f.maturityDate,
      ...(f.planOn && inst !== null ? { plan: { instalmentAmountPoisha: inst, frequency: f.frequency as 'daily' | 'weekly' | 'monthly', firstDueDate: f.firstDue } } : {}),
    }).then(() => onOpenChange(false));
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange} title={t('newLoan')} description={t('newLoanHint')}
      footer={<><Button variant="secondary" onClick={() => onOpenChange(false)}>{t('back')}</Button><Button disabled={!ok} loading={create.isPending} onClick={submit}>{t('newLoanSave')}</Button></>}>
      <div className="space-y-3">
        {create.error ? <ErrorBanner error={create.error} /> : null}
        <Field label={t('f.receivable')} required>{(id) => <Input id={id} inputMode="decimal" value={f.taka} onChange={set('taka')} />}</Field>
        <Field label={t('f.takenOn')} required>{(id) => <Input id={id} type="date" value={f.takenOn} onChange={set('takenOn')} />}</Field>
        <Field label={t('f.maturity')} required>{(id) => <Input id={id} type="date" value={f.maturityDate} onChange={set('maturityDate')} />}</Field>
        <label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" checked={f.planOn} onChange={set('planOn')} />{t('f.planOn')}</label>
        {f.planOn ? (
          <>
            <Field label={t('f.instalment')} required>{(id) => <Input id={id} inputMode="decimal" value={f.instalment} onChange={set('instalment')} />}</Field>
            <Field label={t('f.frequency')}>{(id) => <Select id={id} value={f.frequency} onChange={set('frequency')}>{['daily', 'weekly', 'monthly'].map((x) => <option key={x} value={x}>{t(`freq.${x}`)}</option>)}</Select>}</Field>
            <Field label={t('f.firstDue')} required>{(id) => <Input id={id} type="date" value={f.firstDue} onChange={set('firstDue')} />}</Field>
          </>
        ) : null}
      </div>
    </Dialog>
  );
}
