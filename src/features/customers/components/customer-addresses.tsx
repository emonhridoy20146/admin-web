'use client';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { History, MessageSquarePlus, Pencil, Plus, Trash2, TriangleAlert } from 'lucide-react';
import { useGate } from '@/shared/feature/useGate';
import { useSession } from '@/shared/auth/session';
import { newIdempotencyKey } from '@/shared/api/client';
import { formatDateTime, formatNumber, formatRelative, pickText } from '@/shared/lib/format';
import { useUi } from '@/shared/lib/ui-store';
import { cn } from '@/shared/lib/cn';
import { Badge, StatusBadge } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';
import { EmptyState, ErrorBanner, Skeleton } from '@/shared/ui/feedback';
import { Field, Textarea } from '@/shared/ui/form';
import { Dialog } from '@/shared/ui/overlay';
import { ReasonDialog } from '@/shared/ui/reason-dialog';
import type { CustomerDetail, CustomerListItem } from '../api/customers';
import { useAddSecondaryAddress, useRemoveSecondaryAddress, useRequestSecondaryAddressChange, useSecondaryAddressHistory, useSetSecondaryAddress } from '../api/secondary-address';
import {
  ADDRESS_MAX, REASON_MIN, addressActions, addressAuthor, addressErrorOf, addressTextProblem, changeStatusKey, normalizeAddress, outcomeMessage, personLine, secondaryOf, textLangOf,
  type SecondaryAddressPending, type SecondaryAddressResult,
} from '../model/secondary-address';

type Cust = Pick<CustomerListItem, 'id' | 'name' | 'address' | 'secondaryAddress' | 'secondaryAddressPending'> & { detailedAddress?: CustomerDetail['detailedAddress'] };

/** Words for the errors of these routes (409 ADDRESS_REQUEST_PENDING, 422 REASON_REQUIRED, 403, 404…), else the shared message. */
export function useAddressErrorText() {
  const { t } = useTranslation('customers');
  return (e: unknown) => {
    const k = addressErrorOf(e);
    return k ? t(`addr.err.${k}`) : null;
  };
}

/**
 * FR-W-085 (contract 1.65.0, FR-CUS-025): the customer's two addresses on the page and drawer. The ERP address is
 * labelled "ERP"; the one secondary address kept in FOS is labelled "Second address" with who added or last changed it
 * (name · branch) and when; a waiting staff request shows "Pending approval" with the change asked for. Buttons by
 * permission; nothing is optimistic.
 */
export function CustomerAddresses({ c }: { c: CustomerDetail }) {
  const { t } = useTranslation('customers');
  const locale = useUi((s) => s.locale);
  useUi((s) => s.bnDigits);
  const gate = useGate();
  const myId = useSession((s) => s.user?.id ?? null);
  const sec = secondaryOf(c);
  const acts = addressActions(sec, gate.can, myId);
  const [open, setOpen] = useState<'add' | 'edit' | 'remove' | 'request' | 'history' | null>(null);
  const name = pickText(c.name, locale);
  const author = sec.current ? addressAuthor(sec.current) : null;

  return (
    <div className="space-y-3" data-testid="customer-addresses">
      <div>
        <Badge tone="brand" icon={false}>{t('addr.erp')}</Badge>
        {c.address ? (
          <span className="mt-1 block" lang={textLangOf(c.address)} data-testid="erp-address">{c.address}</span>
        ) : (
          <span className="mt-1 block text-fg-tertiary">{t('addr.noErp')}</span>
        )}
        {c.detailedAddress && c.detailedAddress !== c.address && <span className="block text-sm text-fg-secondary" lang={textLangOf(c.detailedAddress)}>{c.detailedAddress}</span>}
      </div>

      <div data-testid="second-address">
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge tone="info" icon={false}>{t('addr.second')}</Badge>
          {sec.current?.source === 'office' && <Badge tone="neutral" icon={false}>{t('addr.office')}</Badge>}
          {sec.pending && <StatusBadge status="addr_pending" testId="address-pending" />}
        </div>
        {sec.current ? (
          <>
            <span className="mt-1 block" lang={textLangOf(sec.current.text)}>{sec.current.text}</span>
            {author && (
              <span className="block text-xs text-fg-tertiary">
                {t(author.changed ? 'addr.changedBy' : 'addr.addedBy', { who: personLine(author.by), when: formatDateTime(author.at) })}
              </span>
            )}
          </>
        ) : (
          <span className="mt-1 block text-sm text-fg-tertiary">{t('addr.none')}</span>
        )}
        {sec.pending && <PendingChange p={sec.pending} />}
      </div>

      <div className="flex flex-wrap items-center gap-x-4">
        {acts.add && (
          <ActionLink icon={Plus} onClick={() => setOpen('add')}>{t('addr.add')}</ActionLink>
        )}
        {acts.edit && <ActionLink icon={Pencil} onClick={() => setOpen('edit')}>{t('addr.edit')}</ActionLink>}
        {acts.remove && <ActionLink icon={Trash2} danger onClick={() => setOpen('remove')}>{t('addr.remove')}</ActionLink>}
        {acts.requestChange && <ActionLink icon={MessageSquarePlus} onClick={() => setOpen('request')}>{t('addr.request')}</ActionLink>}
        <ActionLink icon={History} onClick={() => setOpen('history')}>{t('addr.history')}</ActionLink>
      </div>
      {acts.requestChange && acts.blockedBy && <p className="text-xs text-warning">{t('addr.blocked', { who: personLine(acts.blockedBy) })}</p>}

      {acts.add && <AddAddressDialog open={open === 'add'} onClose={() => setOpen(null)} customerId={c.id!} mode={acts.add} />}
      {acts.edit && sec.current && <EditAddressDialog open={open === 'edit'} onClose={() => setOpen(null)} customerId={c.id!} current={sec.current.text} pending={sec.pending} />}
      {acts.remove && sec.current && <RemoveAddressDialog open={open === 'remove'} onClose={() => setOpen(null)} customerId={c.id!} name={name} current={sec.current.text} pending={sec.pending} />}
      {acts.requestChange && sec.current && <RequestChangeDialog open={open === 'request'} onClose={() => setOpen(null)} customerId={c.id!} current={sec.current.text} />}
      <AddressHistoryDialog open={open === 'history'} onClose={() => setOpen(null)} customerId={c.id!} name={name} />
    </div>
  );
}

function ActionLink({ icon: Icon, danger, onClick, children }: { icon: typeof Plus; danger?: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick} className={cn('inline-flex min-h-11 items-center gap-1.5 rounded-sm text-sm font-medium hover:underline sm:min-h-8', danger ? 'text-danger' : 'text-primary')}>
      <Icon className="size-4" aria-hidden />
      {children}
    </button>
  );
}

/** The waiting request: what was asked, by whom and when, and why. */
export function PendingChange({ p, className }: { p: SecondaryAddressPending; className?: string }) {
  const { t } = useTranslation('customers');
  return (
    <div className={cn('mt-1.5 rounded-sm border border-dashed border-line-strong bg-st-pending-bg px-3 py-2 text-sm', className)} data-testid="address-pending-change">
      {p.kind === 'remove' ? (
        <p className="font-medium text-fg">{t('addr.pendingRemove')}</p>
      ) : (
        <p className="text-fg">
          <span className="text-fg-secondary">{t('addr.pendingEdit')}</span>{' '}
          <span className="font-medium" lang={textLangOf(p.text)}>{p.text}</span>
        </p>
      )}
      <p className="text-xs text-fg-secondary">{t('addr.pendingBy', { who: personLine(p.requestedBy), when: formatRelative(p.requestedAt) })}</p>
      <p className="text-xs text-fg-secondary" lang={textLangOf(p.reason)}>{t('addr.reason', { reason: p.reason })}</p>
      {p.offlineConflict && (
        <Badge tone="warning" icon={TriangleAlert} className="mt-1">{t('addr.offlineConflict')}</Badge>
      )}
    </div>
  );
}

/**
 * Compact two lines for the page header and other one-glance places: "ERP · <address>" and "Second address · <text>"
 * with the pending badge. Nothing for the second line when there is none and nothing waits.
 */
export function CustomerAddressLines({ c, className }: { c: Cust; className?: string }) {
  const { t } = useTranslation('customers');
  const sec = secondaryOf(c);
  if (!c.address && !sec.current && !sec.pending) return null;
  return (
    <div className={cn('space-y-0.5 text-sm text-fg-secondary', className)} data-testid="address-lines">
      {c.address && (
        <p className="flex min-w-0 items-baseline gap-1.5">
          <span className="shrink-0 text-xs font-medium text-fg-tertiary">{t('addr.erp')}</span>
          <span className="min-w-0" lang={textLangOf(c.address)}>{c.address}</span>
        </p>
      )}
      {(sec.current || sec.pending) && (
        <p className="flex min-w-0 flex-wrap items-baseline gap-x-1.5">
          <span className="shrink-0 text-xs font-medium text-fg-tertiary">{t('addr.second')}</span>
          {sec.current ? <span className="min-w-0 text-fg" lang={textLangOf(sec.current.text)}>{sec.current.text}</span> : <span className="text-fg-tertiary">—</span>}
          {sec.pending && <StatusBadge status="addr_pending" className="self-center" />}
        </p>
      )}
    </div>
  );
}

function useOutcomeToast() {
  const { t } = useTranslation('customers');
  return (r: SecondaryAddressResult) => {
    const m = outcomeMessage(r);
    if (m === 'unchanged') toast.info(t('addr.done.unchanged'));
    else if (m === 'conflict') toast.warning(t('addr.done.conflict'));
    else toast.success(t(`addr.done.${m}`));
  };
}

function AddressField({ value, onChange, current, touched, autoFocus }: { value: string; onChange: (v: string) => void; current?: string | null; touched: boolean; autoFocus?: boolean }) {
  const { t } = useTranslation('customers');
  const problem = addressTextProblem(value, current);
  const shown = touched || value.length > ADDRESS_MAX ? problem : null;
  return (
    <Field
      label={t('addr.text')}
      required
      help={t('addr.textHelp', { n: formatNumber(ADDRESS_MAX) })}
      counter={`${formatNumber(normalizeAddress(value).length)} / ${formatNumber(ADDRESS_MAX)}`}
      error={shown ? t(`addr.textErr.${shown}`, { n: formatNumber(ADDRESS_MAX) }) : undefined}
    >
      {(id, d) => <Textarea id={id} aria-describedby={d} aria-invalid={!!shown} value={value} onChange={(e) => onChange(e.target.value)} className="min-h-20" lang={textLangOf(value)} autoFocus={autoFocus} />}
    </Field>
  );
}

/** First add: office (`manage`, PUT) or staff (`request`, POST with a clientId made once per opening). */
function AddAddressDialog({ open, onClose, customerId, mode }: { open: boolean; onClose: () => void; customerId: string; mode: 'manage' | 'request' }) {
  const { t } = useTranslation('customers');
  const { t: tc } = useTranslation();
  const errorText = useAddressErrorText();
  const outcome = useOutcomeToast();
  const add = useAddSecondaryAddress(customerId);
  const set = useSetSecondaryAddress(customerId);
  const m = mode === 'manage' ? set : add;
  const [text, setText] = useState('');
  const [touched, setTouched] = useState(false);
  const clientId = useRef('');

  useEffect(() => {
    if (!open) return;
    clientId.current = newIdempotencyKey();
    setText('');
    setTouched(false);
    add.reset();
    set.reset();
    // a fresh form (and a fresh clientId) each time the dialog opens; a retry inside one opening reuses it
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const submit = async () => {
    setTouched(true);
    if (addressTextProblem(text) || m.isPending) return;
    try {
      const v = normalizeAddress(text);
      const r = mode === 'manage' ? await set.mutateAsync({ text: v }) : await add.mutateAsync({ clientId: clientId.current, text: v });
      outcome(r);
      onClose();
    } catch {
      // said in the banner; the text stays
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => !o && !m.isPending && onClose()}
      title={t('addr.addTitle')}
      description={t('addr.addDesc')}
      footer={
        <>
          <Button onClick={onClose} disabled={m.isPending}>{tc('actions.cancel')}</Button>
          <Button variant="primary" loading={m.isPending} onClick={() => void submit()}>{t('addr.save')}</Button>
        </>
      }
    >
      <form className="space-y-3 pb-2" onSubmit={(e) => (e.preventDefault(), void submit())}>
        <AddressField value={text} onChange={setText} touched={touched} autoFocus />
        {mode === 'request' && <p className="rounded-md border border-line bg-surface-subtle px-3 py-2 text-sm text-fg-secondary">{t('addr.addOnce')}</p>}
        {m.isError && <ErrorBanner error={m.error} message={errorText(m.error) ?? undefined} />}
      </form>
    </Dialog>
  );
}

/** Office change at once; a reason is required because an address exists (422 REASON_REQUIRED otherwise). */
function EditAddressDialog({ open, onClose, customerId, current, pending }: { open: boolean; onClose: () => void; customerId: string; current: string; pending: SecondaryAddressPending | null }) {
  const { t } = useTranslation('customers');
  const errorText = useAddressErrorText();
  const outcome = useOutcomeToast();
  const set = useSetSecondaryAddress(customerId);
  const [text, setText] = useState(current);
  const [touched, setTouched] = useState(false);
  useEffect(() => {
    if (!open) return;
    setText(current);
    setTouched(false);
  }, [open, current]);
  return (
    <ReasonDialog
      open={open}
      onOpenChange={(o) => !o && onClose()}
      title={t('addr.editTitle')}
      description={<span lang={textLangOf(current)}>{t('addr.now', { text: current })}</span>}
      minLength={REASON_MIN}
      confirmLabel={t('addr.editConfirm')}
      invalid={!!addressTextProblem(text, current)}
      onInvalidSubmit={() => setTouched(true)}
      errorText={errorText}
      onSubmit={async ({ reason }) => outcome(await set.mutateAsync({ text: normalizeAddress(text), reason }))}
    >
      <AddressField value={text} onChange={setText} current={current} touched={touched} />
      {pending && <Supersedes p={pending} />}
    </ReasonDialog>
  );
}

function Supersedes({ p }: { p: SecondaryAddressPending }) {
  const { t } = useTranslation('customers');
  return <p className="rounded-md border border-line bg-warning-bg px-3 py-2 text-sm text-warning">{t('addr.supersede', { who: personLine(p.requestedBy) })}</p>;
}

function RemoveAddressDialog({ open, onClose, customerId, name, current, pending }: { open: boolean; onClose: () => void; customerId: string; name: string; current: string; pending: SecondaryAddressPending | null }) {
  const { t } = useTranslation('customers');
  const errorText = useAddressErrorText();
  const outcome = useOutcomeToast();
  const del = useRemoveSecondaryAddress(customerId);
  return (
    <ReasonDialog
      open={open}
      onOpenChange={(o) => !o && onClose()}
      title={t('addr.removeTitle')}
      description={t('addr.removeDesc', { name, text: current })}
      minLength={REASON_MIN}
      destructive
      confirmLabel={t('addr.removeConfirm')}
      errorText={errorText}
      onSubmit={async ({ reason }) => outcome(await del.mutateAsync(reason))}
    >
      {pending && <Supersedes p={pending} />}
    </ReasonDialog>
  );
}

/** Staff without `manage` ask a manager; the dialog's idempotency key is the request's clientId. */
function RequestChangeDialog({ open, onClose, customerId, current }: { open: boolean; onClose: () => void; customerId: string; current: string }) {
  const { t } = useTranslation('customers');
  const errorText = useAddressErrorText();
  const outcome = useOutcomeToast();
  const req = useRequestSecondaryAddressChange(customerId);
  const [kind, setKind] = useState<'edit' | 'remove'>('edit');
  const [text, setText] = useState(current);
  const [touched, setTouched] = useState(false);
  useEffect(() => {
    if (!open) return;
    setKind('edit');
    setText(current);
    setTouched(false);
  }, [open, current]);
  return (
    <ReasonDialog
      open={open}
      onOpenChange={(o) => !o && onClose()}
      title={t('addr.reqTitle')}
      description={<span lang={textLangOf(current)}>{t('addr.now', { text: current })}</span>}
      codes={[['edit', t('addr.kind.edit')], ['remove', t('addr.kind.remove')]]}
      codeLabel={t('addr.reqKind')}
      afterCodes={(code) => (
        <>
          <KindSync code={code} onKind={setKind} />
          {code === 'remove' ? null : <AddressField value={text} onChange={setText} current={current} touched={touched} />}
        </>
      )}
      minLength={REASON_MIN}
      confirmLabel={t('addr.reqConfirm')}
      invalid={kind === 'edit' && !!addressTextProblem(text, current)}
      onInvalidSubmit={() => setTouched(true)}
      errorText={errorText}
      onSubmit={async ({ reasonCode, reason, idempotencyKey }) =>
        outcome(await req.mutateAsync(reasonCode === 'remove' ? { clientId: idempotencyKey, kind: 'remove', reason } : { clientId: idempotencyKey, kind: 'edit', text: normalizeAddress(text), reason }))
      }
    >
      <p className="rounded-md border border-line bg-surface-subtle px-3 py-2 text-sm text-fg-secondary">{t('addr.reqNote')}</p>
    </ReasonDialog>
  );
}

/** Tells the request dialog which kind the ReasonDialog's select holds (it keeps the code itself). */
function KindSync({ code, onKind }: { code: string; onKind: (k: 'edit' | 'remove') => void }) {
  useEffect(() => onKind(code === 'remove' ? 'remove' : 'edit'), [code, onKind]);
  return null;
}

/** Every change: kind, mode, text, previous, reason, who, when and the decision. */
function AddressHistoryDialog({ open, onClose, customerId, name }: { open: boolean; onClose: () => void; customerId: string; name: string }) {
  const { t } = useTranslation('customers');
  const errorText = useAddressErrorText();
  const q = useSecondaryAddressHistory(customerId, open);
  const items = q.data ?? [];
  return (
    <Dialog
      open={open}
      onOpenChange={(o) => !o && onClose()}
      title={t('addr.hist.title')}
      description={name}
      wide
      footer={<Button onClick={onClose}>{t('addr.hist.close')}</Button>}
    >
      <div className="pb-2">
        {q.error ? <ErrorBanner error={q.error} message={errorText(q.error) ?? undefined} onRetry={() => q.refetch()} /> : null}
        {q.isLoading ? (
          <div className="space-y-2">{[0, 1].map((i) => <Skeleton key={i} className="h-16" />)}</div>
        ) : !q.error && !items.length ? (
          <EmptyState icon={History} title={t('addr.hist.empty')} />
        ) : (
          <ol className="relative space-y-3 border-s border-line ps-4" data-testid="address-history">
            {items.map((h) => (
              <li key={h.id} className="relative">
                <span className="absolute -start-[21px] top-1.5 size-2.5 rounded-full border-2 border-surface-raised bg-fg-tertiary" aria-hidden />
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-sm font-semibold text-fg">{t(`addr.hist.kind.${h.kind}`)}</span>
                  <Badge tone="neutral" icon={false}>{t(`addr.hist.mode.${h.mode}`)}</Badge>
                  <StatusBadge status={changeStatusKey(h.status)} />
                  {h.offlineConflict && <Badge tone="warning" icon={TriangleAlert}>{t('addr.offlineConflict')}</Badge>}
                </div>
                <dl className="mt-1 grid grid-cols-[auto_minmax(0,1fr)] gap-x-2 text-sm">
                  <dt className="text-fg-tertiary">{t('addr.hist.text')}</dt>
                  <dd className="text-fg" lang={textLangOf(h.text)}>{h.text ?? t('addr.hist.removed')}</dd>
                  {h.previousText != null && (
                    <>
                      <dt className="text-fg-tertiary">{t('addr.hist.previous')}</dt>
                      <dd className="text-fg-secondary" lang={textLangOf(h.previousText)}>{h.previousText}</dd>
                    </>
                  )}
                </dl>
                {h.reason && <p className="text-xs text-fg-secondary" lang={textLangOf(h.reason)}>{t('addr.reason', { reason: h.reason })}</p>}
                <p className="text-xs text-fg-tertiary">{t('addr.hist.by', { who: personLine(h.requestedBy), when: formatDateTime(h.requestedAt) })}</p>
                {h.decidedAt && h.decidedBy && <p className="text-xs text-fg-tertiary">{t('addr.hist.decided', { who: personLine(h.decidedBy), when: formatDateTime(h.decidedAt) })}</p>}
                {h.decisionReason && <p className="text-xs text-fg-secondary" lang={textLangOf(h.decisionReason)}>{t('addr.hist.note', { text: h.decisionReason })}</p>}
              </li>
            ))}
          </ol>
        )}
      </div>
    </Dialog>
  );
}
