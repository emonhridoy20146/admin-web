'use client';
import { useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { formatMoney } from '@/shared/lib/format';
import { Dialog } from '@/shared/ui/overlay';
import { Button } from '@/shared/ui/button';
import { ErrorBanner } from '@/shared/ui/feedback';
import { Field, Input, Select, Textarea } from '@/shared/ui/form';
import { CustomerPicker } from '@/shared/ui/customer-picker';
import { useCreateCollection } from '../api/collections';
import { attemptFor, type CollectAttempt } from '../model/collect-attempt';
import type { components } from '@/shared/api/schema';

const METHODS: components['schemas']['PaymentMethod'][] = ['cash', 'bkash', 'nagad', 'rocket', 'bank_transfer', 'other_mobile'];

export function CollectDialog({ open, onOpenChange, initialCustomer }: { open: boolean; onOpenChange: (o: boolean) => void; initialCustomer?: { id: string; name: string } }) {
  const { t } = useTranslation('collections');
  const { t: tc } = useTranslation();
  const create = useCreateCollection();

  const [customerId, setCustomerId] = useState(initialCustomer?.id ?? '');
  const [customerName, setCustomerName] = useState(initialCustomer?.name ?? '');
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<components['schemas']['PaymentMethod']>('cash');
  const [receipt, setReceipt] = useState('');
  const [txnRef, setTxnRef] = useState('');
  const [plan, setPlan] = useState('');
  const [note, setNote] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});

  // one Idempotency-Key per payment: kept for a retry of the same payment, new for the next one
  const attempt = useRef<CollectAttempt | null>(null);

  const reset = () => {
    setCustomerId(initialCustomer?.id ?? '');
    setCustomerName(initialCustomer?.name ?? '');
    setAmount('');
    setMethod('cash');
    setReceipt('');
    setTxnRef('');
    setPlan('');
    setNote('');
    setErrors({});
    setConfirming(false);
    attempt.current = null;
    create.reset();
  };

  const validate = () => {
    const e: Record<string, string> = {};
    if (!customerId) e.customer = t('collectValidation.customer');
    if (!amount || Number(amount) <= 0) e.amount = t('collectValidation.amount');
    if (!method) e.method = t('collectValidation.method');
    if (!receipt.trim()) e.receipt = t('collectValidation.receipt');
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  // money action (CLAUDE.md §3): a second step names the amount, the customer, the method and the receipt before saving
  const [confirming, setConfirming] = useState(false);
  const review = () => {
    if (validate()) setConfirming(true);
  };

  const submit = async () => {
    if (!validate()) return setConfirming(false);
    const body = {
      customerId,
      amountPoisha: Math.round(Number(amount) * 100),
      method,
      receiptNo: receipt.trim(),
      transactionRef: txnRef.trim() || undefined,
      erpPlanId: plan.trim() || undefined,
      note: note.trim() || undefined,
    };
    const a = (attempt.current = attemptFor(attempt.current, body));
    try {
      await create.mutateAsync({ key: a.key, clientId: a.clientId, recordedAt: a.recordedAt, body });
    } catch {
      return; // the dialog stays open with the error and its requestId; nothing was recorded as far as the panel knows
    }
    toast.success(t('collected'));
    reset();
    onOpenChange(false);
  };

  const confirmLabel = useMemo(() => {
    if (!amount || Number(amount) <= 0) return t('collect');
    return `${t('collect')} · ${formatMoney(Math.round(Number(amount) * 100))}`;
  }, [amount, t]);

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o) reset();
        onOpenChange(o);
      }}
      title={t('collectTitle')}
      description={t('collectDesc')}
      wide
      footer={
        <div className="flex justify-end gap-2">
          {confirming ? (
            <Button variant="secondary" onClick={() => setConfirming(false)} disabled={create.isPending}>
              {tc('actions.back')}
            </Button>
          ) : (
            <Button variant="secondary" onClick={() => { reset(); onOpenChange(false); }}>
              {tc('actions.cancel')}
            </Button>
          )}
          {confirming ? (
            <Button variant="primary" loading={create.isPending} onClick={submit} data-testid="collect-confirm">
              {t('collectConfirm.confirm', { amount: formatMoney(Math.round(Number(amount) * 100)) })}
            </Button>
          ) : (
            <Button variant="primary" onClick={review}>
              {confirmLabel}
            </Button>
          )}
        </div>
      }
    >
      <div className="space-y-4 px-5 pb-2">
        {create.error ? <ErrorBanner error={create.error} /> : null}
        {confirming ? (
          <div className="space-y-3" data-testid="collect-review">
            <p className="text-base text-fg">{t('collectConfirm.question', { amount: formatMoney(Math.round(Number(amount) * 100)), name: customerName })}</p>
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 rounded-md border border-line bg-surface-subtle px-4 py-3 text-sm">
              <dt className="text-fg-tertiary">{t('collectField.customer')}</dt>
              <dd className="font-medium text-fg">{customerName}</dd>
              <dt className="text-fg-tertiary">{t('collectField.amount')}</dt>
              <dd className="tabular font-semibold text-fg">{formatMoney(Math.round(Number(amount) * 100))}</dd>
              <dt className="text-fg-tertiary">{t('collectField.method')}</dt>
              <dd className="text-fg">{tc(`method.${method}`)}</dd>
              <dt className="text-fg-tertiary">{t('collectField.receipt')}</dt>
              <dd className="font-mono text-fg">{receipt.trim()}</dd>
              {txnRef.trim() ? (<><dt className="text-fg-tertiary">{t('collectField.txnRef')}</dt><dd className="font-mono text-fg">{txnRef.trim()}</dd></>) : null}
            </dl>
            <p className="text-sm text-fg-tertiary">{t('collectConfirm.note')}</p>
          </div>
        ) : (
        <>
        <Field label={t('collectField.customer')} help={t('collectField.customerHelp')} error={errors.customer} required>
          {(id) => (
            <CustomerPicker
              id={id}
              value={customerId}
              displayName={customerName}
              onChange={(cId, name) => { setCustomerId(cId); setCustomerName(name); }}
            />
          )}
        </Field>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t('collectField.amount')} error={errors.amount} required>
            {(id, desc) => (
              <Input
                id={id}
                aria-describedby={desc}
                type="number"
                min={1}
                step="0.01"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                aria-invalid={!!errors.amount}
              />
            )}
          </Field>

          <Field label={t('collectField.method')} error={errors.method} required>
            {(id, desc) => (
              <Select
                id={id}
                aria-describedby={desc}
                value={method}
                onChange={(e) => setMethod(e.target.value as components['schemas']['PaymentMethod'])}
                aria-invalid={!!errors.method}
              >
                {METHODS.map((m) => (
                  <option key={m} value={m}>{tc(`method.${m}`)}</option>
                ))}
              </Select>
            )}
          </Field>
        </div>

        <Field label={t('collectField.receipt')} error={errors.receipt} required>
          {(id, desc) => (
            <Input
              id={id}
              aria-describedby={desc}
              value={receipt}
              onChange={(e) => setReceipt(e.target.value)}
              aria-invalid={!!errors.receipt}
            />
          )}
        </Field>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t('collectField.txnRef')}>
            {(id) => <Input id={id} value={txnRef} onChange={(e) => setTxnRef(e.target.value)} />}
          </Field>

          <Field label={t('collectField.plan')}>
            {(id) => <Input id={id} value={plan} onChange={(e) => setPlan(e.target.value)} />}
          </Field>
        </div>

        <Field label={t('collectField.note')}>
          {(id) => <Textarea id={id} value={note} onChange={(e) => setNote(e.target.value)} rows={2} />}
        </Field>
        </>
        )}
      </div>
    </Dialog>
  );
}
