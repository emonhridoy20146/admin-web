'use client';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Dialog } from '@/shared/ui/overlay';
import { Button } from '@/shared/ui/button';
import { Field, Select, Textarea } from '@/shared/ui/form';
import { ErrorBanner } from '@/shared/ui/feedback';
import { CustomerPicker } from '@/shared/ui/customer-picker';
import { useCreateVisit, type VisitOutcome } from '../api/visits';
import { OUTCOMES } from '../model/visit';

export function CreateVisitDialog({ open, onOpenChange, initialCustomer }: { open: boolean; onOpenChange: (o: boolean) => void; initialCustomer?: { id: string; name: string } }) {
  const { t } = useTranslation('visits');
  const { t: tc } = useTranslation();

  const create = useCreateVisit();
  const [customerId, setCustomerId] = useState(initialCustomer?.id ?? '');
  const [customerName, setCustomerName] = useState(initialCustomer?.name ?? '');
  const [outcome, setOutcome] = useState<VisitOutcome | ''>('');
  const [note, setNote] = useState('');
  const [clientId, setClientId] = useState(() => crypto.randomUUID());
  const [errors, setErrors] = useState<Record<string, string>>({});

  const reset = () => {
    setCustomerId(initialCustomer?.id ?? '');
    setCustomerName(initialCustomer?.name ?? '');
    setOutcome('');
    setNote('');
    setErrors({});
    setClientId(crypto.randomUUID());
    create.reset();
  };

  const validate = () => {
    const e: Record<string, string> = {};
    if (!customerId) e.customer = t('validation.customer');
    if (!outcome) e.outcome = t('validation.outcome');
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const submit = async () => {
    if (!validate()) return;
    try {
      await create.mutateAsync({ clientId, customerId, outcome: outcome as VisitOutcome, note: note.trim() || undefined });
    } catch {
      return; // the dialog stays open with the error and its requestId
    }
    toast.success(t('created'));
    reset();
    onOpenChange(false);
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o) reset();
        onOpenChange(o);
      }}
      title={t('createTitle')}
      description={t('createDesc')}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={() => { reset(); onOpenChange(false); }}>
            {tc('actions.cancel')}
          </Button>
          <Button variant="primary" loading={create.isPending} onClick={submit}>
            {t('create')}
          </Button>
        </div>
      }
    >
      <div className="space-y-4 px-5 pb-2">
        {create.error ? <ErrorBanner error={create.error} /> : null}
        <Field label={t('field.customer')} help={t('field.customerHelp')} error={errors.customer} required>
          {(id) => (
            <CustomerPicker
              id={id}
              value={customerId}
              displayName={customerName}
              onChange={(cId, name) => { setCustomerId(cId); setCustomerName(name); }}
            />
          )}
        </Field>

        <Field label={t('field.outcome')} error={errors.outcome} required>
          {(id, desc) => (
            <Select
              id={id}
              aria-describedby={desc}
              value={outcome}
              onChange={(e) => setOutcome(e.target.value as VisitOutcome)}
              aria-invalid={!!errors.outcome}
            >
              <option value="">{t('allOutcomes')}</option>
              {OUTCOMES.map((o) => (
                <option key={o} value={o}>{t(`outcome.${o}`)}</option>
              ))}
            </Select>
          )}
        </Field>

        {/* contract 1.84.0: the note is saved with the visit (it was thrown away before; the box was removed until then) */}
        <Field label={t('field.note')}>
          {(id) => <Textarea id={id} value={note} onChange={(e) => setNote(e.target.value)} rows={2} maxLength={500} />}
        </Field>
      </div>
    </Dialog>
  );
}
