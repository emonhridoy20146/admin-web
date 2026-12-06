'use client';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Dialog } from '@/shared/ui/overlay';
import { Button } from '@/shared/ui/button';
import { ErrorBanner } from '@/shared/ui/feedback';

/** A plain, token-styled table: Microfinance admin lists are short; the heavy DataTable is for customer-sized lists. */
export function Table({ head, children, empty }: { head: string[]; children: React.ReactNode; empty?: string }) {
  return (
    <div className="overflow-x-auto rounded-md border border-line bg-surface shadow-e1">
      <table className="w-full text-left text-sm">
        <thead className="border-b border-line bg-surface-sunken text-xs uppercase tracking-wide text-fg-tertiary">
          <tr>{head.map((h) => <th key={h} className="px-3 py-2 font-medium">{h}</th>)}</tr>
        </thead>
        <tbody className="divide-y divide-line">{children}</tbody>
      </table>
      {empty ? <p className="p-4 text-sm text-fg-tertiary">{empty}</p> : null}
    </div>
  );
}
export const Td = ({ children, className = '' }: { children?: React.ReactNode; className?: string }) => <td className={`px-3 py-2 align-middle ${className}`}>{children}</td>;

/** Dialog with a submit button that shows the server's problem (requestId included) and stays open on failure. */
export function FormDialog({ open, onOpenChange, title, description, submitLabel, onSubmit, children, disabled, destructive }: { open: boolean; onOpenChange: (o: boolean) => void; title: string; description?: string; submitLabel: string; onSubmit: () => Promise<unknown>; children?: React.ReactNode; disabled?: boolean; destructive?: boolean }) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const run = async () => {
    setBusy(true);
    setError(null);
    try {
      await onSubmit();
      onOpenChange(false);
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog
      open={open}
      onOpenChange={(o) => { if (!o) setError(null); onOpenChange(o); }}
      title={title}
      description={description}
      footer={<><Button variant="secondary" onClick={() => onOpenChange(false)}>{t('actions.cancel', { defaultValue: 'Cancel' })}</Button><Button variant={destructive ? 'destructive' : 'primary'} loading={busy} disabled={disabled} onClick={run}>{submitLabel}</Button></>}
    >
      <div className="space-y-3">
        {error ? <ErrorBanner error={error} /> : null}
        {children}
      </div>
    </Dialog>
  );
}

/** A small icon in a coloured circle: colour for meaning, always next to words. */
export function IconDot({ tone, children }: { tone: 'success' | 'warning' | 'danger' | 'neutral' | 'info'; children: React.ReactNode }) {
  const cls = { success: 'bg-success-bg text-success', warning: 'bg-warning-bg text-warning', danger: 'bg-danger-bg text-danger', info: 'bg-info-bg text-info', neutral: 'bg-surface-hover text-fg-tertiary' }[tone];
  return <span className={`grid size-9 shrink-0 place-items-center rounded-full ${cls}`} aria-hidden>{children}</span>;
}
