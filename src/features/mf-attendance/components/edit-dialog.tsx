'use client';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { formatDate, formatTime } from '@/shared/lib/format';
import { Button } from '@/shared/ui/button';
import { ErrorBanner } from '@/shared/ui/feedback';
import { Field, Input, Select, Textarea } from '@/shared/ui/form';
import { Dialog } from '@/shared/ui/overlay';
import { Segmented } from '@/shared/ui/primitives';
import { useCorrection, useOverride } from '../api/hooks';
import { dhakaIso, OVERRIDE_STATUSES, PUNCHES, punches, statusOf, type Person, type PunchType, type RawDay } from '../model/attendance';
import { StatusPill } from './status';

const DEFAULT_TIME: Record<PunchType, string> = { work_in: '09:00', break_start: '13:00', break_end: '14:00', work_out: '17:00' };
const REASON_MIN = 5;

/** The punch that is normally missing next: nothing yet → work in, working → work out, on a break → break end. */
export function nextPunch(day: RawDay | undefined): PunchType {
  const last = punches(day).at(-1)?.type;
  return last === 'work_in' || last === 'break_end' ? 'work_out' : last === 'break_start' ? 'break_end' : last === 'work_out' ? 'work_out' : 'work_in';
}

/** Change a day's status or add a missed punch. Both need a reason (5+ characters) and are audited by the server; the originals stay. */
export function EditDialog({ person, date, day, onClose }: { person: Person; date: string; day?: RawDay; onClose: () => void }) {
  const { t } = useTranslation('mf-attendance');
  const ov = useOverride();
  const cor = useCorrection();
  const current = statusOf(day);
  const [mode, setMode] = useState<'punch' | 'status'>('punch');
  const [type, setType] = useState<PunchType>(() => nextPunch(day));
  const [time, setTime] = useState(() => DEFAULT_TIME[nextPunch(day)]);
  const [status, setStatus] = useState<string>(() => (current === 'absent' || current === 'not_started' ? 'present' : 'absent'));
  const [reason, setReason] = useState('');
  const [tried, setTried] = useState(false);
  const busy = ov.isPending || cor.isPending;

  const errors = {
    time: mode === 'punch' ? (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time) ? t('edit.errors.time') : Date.parse(dhakaIso(date, time)) > Date.now() ? t('edit.errors.future') : undefined) : undefined,
    status: mode === 'status' && status === current && !day?.override ? t('edit.errors.same') : undefined,
    reason: reason.trim().length < REASON_MIN ? t('edit.errors.reason') : undefined,
  };
  const valid = !errors.time && !errors.status && !errors.reason;

  const save = async () => {
    setTried(true);
    if (!valid) return;
    try {
      if (mode === 'status') {
        await ov.mutateAsync({ userId: person.id, date, status, reason: reason.trim() });
        toast.success(t('edit.statusSaved', { status: t(`s.${status}`) }));
      } else {
        await cor.mutateAsync({ userId: person.id, date, type, at: dhakaIso(date, time), reason: reason.trim() });
        toast.success(t('edit.punchSaved', { type: t(`edit.types.${type}`), time: formatTime(dhakaIso(date, time)) }));
      }
      onClose();
    } catch {
      toast.error(t('edit.failed'));
    }
  };
  const err = ov.error ?? cor.error;
  const events = punches(day);

  return (
    <Dialog
      open
      onOpenChange={(o) => !o && !busy && onClose()}
      title={t('edit.title')}
      description={t('edit.dialogDesc', { name: person.name, date: formatDate(date, { withYear: true }) })}
      footer={<><Button variant="secondary" onClick={onClose} disabled={busy}>{t('edit.cancel')}</Button><Button variant="primary" loading={busy} onClick={() => void save()}>{busy ? t('edit.saving') : t('edit.save')}</Button></>}
    >
      <form className="space-y-4" noValidate onSubmit={(e) => (e.preventDefault(), void save())}>
        {err ? <ErrorBanner error={err} /> : null}
        <div className="rounded-md border border-line bg-surface-subtle p-3 text-sm" data-testid="att-edit-current">
          <p className="mb-1.5 flex flex-wrap items-center gap-2 font-medium text-fg">{t('edit.current_status')}<StatusPill status={current} /></p>
          {events.length ? (
            <ul className="flex flex-wrap gap-x-4 gap-y-1 text-fg-secondary">
              {events.map((e) => <li key={e.id} className="tabular">{t(`edit.types.${e.type}`, { defaultValue: e.type })} · {formatTime(e.at)}</li>)}
            </ul>
          ) : <p className="text-fg-tertiary">{t('edit.currentNone')}</p>}
        </div>
        <Segmented label={t('edit.what')} value={mode} onChange={setMode} options={[{ value: 'punch', label: t('edit.punch') }, { value: 'status', label: t('edit.status') }]} className="max-w-full" />
        {mode === 'status' ? (
          <Field label={t('edit.newStatus')} error={tried ? errors.status : undefined}>
            {(id, d) => <Select id={id} aria-describedby={d} aria-invalid={tried && !!errors.status} value={status} onChange={(e) => setStatus(e.target.value)}>{OVERRIDE_STATUSES.map((s) => <option key={s} value={s}>{t(`s.${s}`)}</option>)}</Select>}
          </Field>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t('edit.type')}>
              {(id) => <Select id={id} value={type} onChange={(e) => { setType(e.target.value as PunchType); setTime(DEFAULT_TIME[e.target.value as PunchType]); }}>{PUNCHES.map((p) => <option key={p} value={p}>{t(`edit.types.${p}`)}</option>)}</Select>}
            </Field>
            <Field label={t('edit.time')} error={tried ? errors.time : undefined}>
              {(id, d) => <Input id={id} aria-describedby={d} aria-invalid={tried && !!errors.time} type="time" value={time} onChange={(e) => setTime(e.target.value)} />}
            </Field>
          </div>
        )}
        <Field label={t('edit.reason')} required help={t('edit.reasonHelp')} error={tried ? errors.reason : undefined}>
          {(id, d) => <Textarea id={id} aria-describedby={d} aria-invalid={tried && !!errors.reason} rows={3} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} />}
        </Field>
      </form>
    </Dialog>
  );
}
