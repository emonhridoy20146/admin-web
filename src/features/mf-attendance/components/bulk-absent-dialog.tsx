'use client';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { formatDate, formatNumber, formatWeekday } from '@/shared/lib/format';
import { Button } from '@/shared/ui/button';
import { Dialog } from '@/shared/ui/overlay';
import { useOverride } from '../api/hooks';
import { absentNeedsWarning, isAbsentAlready, type Person, type RawDay } from '../model/attendance';
import { REASON_MIN, ReasonField, TodayAbsentWarning } from './reason-field';

interface Outcome { ok: string[]; failed: string[] }

/**
 * Mark several people absent for the day with one reason. The server has one call per person (`PUT .../override`), so they are
 * sent one after another; people who are already absent are left out; failures stay listed and can be tried again.
 */
export function BulkAbsentDialog({ people, byUser, date, today, onClose, onDone }: {
  people: Person[]; byUser: Map<string, RawDay>; date: string; today: string; onClose: () => void; onDone: () => void;
}) {
  const { t } = useTranslation('mf-attendance');
  const ov = useOverride();
  // fixed when the dialog opens: people marked absent by this very dialog are not "already absent"
  const [ids] = useState(() => people.filter((p) => !isAbsentAlready(byUser.get(p.id))).map((p) => p.id));
  const [skipped] = useState(() => people.length - ids.length);
  const targets = people.filter((p) => ids.includes(p.id));
  const [reason, setReason] = useState('');
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [retry, setRetry] = useState<string[] | null>(null);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const queue = retry ? targets.filter((p) => retry.includes(p.id)) : targets;
  const reasonBad = reason.trim().length < REASON_MIN;
  const warn = targets.some((p) => absentNeedsWarning(date, today, byUser.get(p.id)));

  const run = async () => {
    setTried(true);
    if (reasonBad || !queue.length) return;
    setBusy(true);
    const done: Outcome = { ok: [], failed: [] };
    for (const p of queue) {
      try {
        await ov.mutateAsync({ userId: p.id, date, status: 'absent', reason: reason.trim() });
        done.ok.push(p.id);
      } catch {
        done.failed.push(p.id);
      }
    }
    setBusy(false);
    const okBefore = outcome?.ok ?? [];
    const all: Outcome = { ok: [...okBefore, ...done.ok], failed: done.failed };
    setOutcome(all);
    setRetry(done.failed);
    if (!done.failed.length) {
      toast.success(t('bulk.allDone', { n: formatNumber(all.ok.length) }));
      onDone();
      onClose();
    }
  };

  const failedPeople = targets.filter((p) => outcome?.failed.includes(p.id));
  return (
    <Dialog
      open
      onOpenChange={(o) => !o && !busy && onClose()}
      title={t('bulk.title')}
      description={`${formatWeekday(date)}, ${formatDate(date, { withYear: true })}`}
      footer={<>
        <Button variant="secondary" size="lg" onClick={onClose} disabled={busy}>{outcome ? t('bulk.close') : t('edit.cancel')}</Button>
        <Button variant="destructive" size="lg" loading={busy} disabled={!queue.length} onClick={() => void run()} data-testid="att-bulk-save">
          {busy ? t('edit.saving') : retry?.length ? t('bulk.retry', { n: formatNumber(queue.length) }) : t('bulk.save', { n: formatNumber(queue.length) })}
        </Button>
      </>}
    >
      <form className="space-y-4 pb-2" noValidate onSubmit={(e) => (e.preventDefault(), void run())}>
        {outcome ? (
          <div role="alert" data-testid="att-bulk-summary" className="rounded-md border border-danger/30 bg-danger-bg px-4 py-3 text-sm text-danger">
            <p className="font-medium">{t('bulk.summary', { ok: formatNumber(outcome.ok.length), failed: formatNumber(outcome.failed.length) })}</p>
            {failedPeople.length ? <p className="mt-1">{t('bulk.failedList', { names: failedPeople.map((p) => p.name).join(', ') })}</p> : null}
          </div>
        ) : null}
        <div className="rounded-md border border-line bg-surface-subtle p-3 text-sm">
          <p className="mb-1.5 font-medium text-fg">{t('bulk.who', { n: formatNumber(queue.length) })}</p>
          <ul className="flex flex-wrap gap-1.5" data-testid="att-bulk-people">
            {queue.map((p) => <li key={p.id} className="rounded-full border border-line bg-surface px-2.5 py-0.5 text-fg-secondary">{p.name}</li>)}
          </ul>
          {skipped > 0 ? <p className="mt-2 text-fg-tertiary">{t('bulk.skipped', { n: formatNumber(skipped) })}</p> : null}
        </div>
        {warn ? <TodayAbsentWarning /> : null}
        <ReasonField value={reason} onChange={setReason} kind="status" error={tried && reasonBad ? t('edit.errors.reason') : undefined} />
      </form>
    </Dialog>
  );
}
