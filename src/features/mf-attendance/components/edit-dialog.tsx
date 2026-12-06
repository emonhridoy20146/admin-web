'use client';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { CalendarCheck2, Clock, UserX } from 'lucide-react';
import { cn } from '@/shared/lib/cn';
import { formatDate, formatTime, formatWeekday } from '@/shared/lib/format';
import { todayDhaka } from '@/shared/lib/time';
import { Button } from '@/shared/ui/button';
import { ErrorBanner } from '@/shared/ui/feedback';
import { Field, Input } from '@/shared/ui/form';
import { Dialog } from '@/shared/ui/overlay';
import { useCorrection, useOverride } from '../api/hooks';
import { absentNeedsWarning, defaultPunchTime, dhakaIso, isFutureDhaka, OVERRIDE_STATUSES, PUNCHES, punches, statusOf, type Person, type PunchType, type RawDay, type ViewStatus } from '../model/attendance';
import { REASON_MIN, ReasonField, TodayAbsentWarning } from './reason-field';
import { LOOK, StatusPill } from './status';

export type FixMode = 'status' | 'punch';
const OPTION_BORDER: Record<string, string> = { danger: 'border-danger', info: 'border-info', success: 'border-success', warning: 'border-warning' };
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

/** The punch that is normally missing next: nothing yet → work in, working → work out, on a break → break end. */
export function nextPunch(day: RawDay | undefined): PunchType {
  const last = punches(day).at(-1)?.type;
  return last === 'work_in' || last === 'break_end' ? 'work_out' : last === 'break_start' ? 'break_end' : last === 'work_out' ? 'work_out' : 'work_in';
}

/**
 * "Fix attendance": one dialog, two paths. "Whole-day status" (absent, leave, half day ...) or "Add a punch" (work in/out, break
 * start/end). The person and date are in the header, what is recorded now is on top, and a reason (5+ characters) is always
 * needed; the server audits it and the original records stay. `mode="status"` with `status="absent"` is the direct "mark absent" path.
 * A failed save stays inside the dialog as a banner; nothing is lost.
 */
export function EditDialog({ person, date, day, mode: firstMode, status: firstStatus, onClose }: {
  person: Person; date: string; day?: RawDay; mode?: FixMode; status?: ViewStatus; onClose: () => void;
}) {
  const { t } = useTranslation('mf-attendance');
  const ov = useOverride();
  const cor = useCorrection();
  const today = todayDhaka();
  const current = statusOf(day);
  const [mode, setMode] = useState<FixMode>(() => firstMode ?? (punches(day).length ? 'punch' : 'status'));
  const [status, setStatus] = useState<string>(firstStatus ?? '');
  const [type, setType] = useState<PunchType>(() => nextPunch(day));
  const [time, setTime] = useState(() => defaultPunchTime(nextPunch(day), date, today, new Date(), person.shiftTime));
  const [timeTouched, setTimeTouched] = useState(false);
  const [reason, setReason] = useState('');
  const [tried, setTried] = useState(false);
  const [failure, setFailure] = useState<unknown>(null);
  const busy = ov.isPending || cor.isPending;

  const timeBad = !TIME_RE.test(time);
  const future = !timeBad && isFutureDhaka(date, time);
  const errors = {
    time: mode !== 'punch' ? undefined : timeBad ? (tried ? t('edit.errors.time') : undefined) : future ? t('edit.errors.future') : undefined,
    status: mode !== 'status' ? undefined : !status ? (tried ? t('edit.errors.pickStatus') : undefined) : status === current && !day?.override ? t('edit.errors.same') : undefined,
    reason: reason.trim().length < REASON_MIN ? t('edit.errors.reason') : undefined,
  };
  const valid = !errors.time && !(mode === 'punch' && timeBad) && !errors.status && !(mode === 'status' && !status) && !errors.reason;

  const pickType = (p: PunchType) => {
    setType(p);
    if (!timeTouched) setTime(defaultPunchTime(p, date, today, new Date(), person.shiftTime));
  };

  const save = async () => {
    setTried(true);
    setFailure(null);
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
    } catch (e) {
      setFailure(e);
    }
  };
  const events = punches(day);
  const absentChosen = mode === 'status' && status === 'absent';
  const warn = absentChosen && absentNeedsWarning(date, today, day);

  return (
    <Dialog
      open
      wide
      onOpenChange={(o) => !o && !busy && onClose()}
      title={t('edit.title')}
      description={`${person.name}${person.code ? ` (${person.code})` : ''} · ${formatWeekday(date)}, ${formatDate(date, { withYear: true })}`}
      footer={<>
        <Button variant="secondary" size="lg" onClick={onClose} disabled={busy}>{t('edit.cancel')}</Button>
        <Button variant={absentChosen ? 'destructive' : 'primary'} size="lg" loading={busy} onClick={() => void save()} data-testid="att-edit-save">
          {busy ? t('edit.saving') : absentChosen ? t('markAbsent') : t('edit.save')}
        </Button>
      </>}
    >
      <form className="space-y-4 pb-2" noValidate onSubmit={(e) => (e.preventDefault(), void save())}>
        {failure ? <ErrorBanner error={failure} /> : null}

        <div className="rounded-md border border-line bg-surface-subtle p-3 text-sm" data-testid="att-edit-current">
          <p className="mb-1.5 flex flex-wrap items-center gap-2 font-medium text-fg">{t('edit.current_status')}<StatusPill status={current} /></p>
          {events.length ? (
            <ul className="flex flex-wrap gap-x-4 gap-y-1 text-fg-secondary">
              {events.map((e) => <li key={e.id} className="tabular">{t(`edit.types.${e.type}`, { defaultValue: e.type })} · {formatTime(e.at)}</li>)}
            </ul>
          ) : <p className="text-fg-tertiary">{t('edit.currentNone')}</p>}
        </div>

        <div role="group" aria-label={t('edit.what')} className="grid grid-cols-2 gap-2">
          <ModeCard active={mode === 'status'} onClick={() => { setMode('status'); setFailure(null); }} icon={CalendarCheck2} title={t('edit.wholeDay')} hint={t('edit.wholeDayHint')} testId="att-mode-status" />
          <ModeCard active={mode === 'punch'} onClick={() => { setMode('punch'); setFailure(null); }} icon={Clock} title={t('edit.addPunch')} hint={t('edit.addPunchHint')} testId="att-mode-punch" />
        </div>

        {mode === 'status' ? (
          <div className="space-y-3">
            <div role="group" aria-label={t('edit.newStatus')} className="grid gap-2 min-[480px]:grid-cols-2">
              {OVERRIDE_STATUSES.map((s) => {
                const look = LOOK[s];
                const on = status === s;
                return (
                  <button
                    key={s}
                    type="button"
                    aria-pressed={on}
                    data-testid={`att-opt-${s}`}
                    onClick={() => setStatus(s)}
                    className={cn('flex min-h-14 items-center gap-3 rounded-md border px-3 py-2 text-start [@media(pointer:coarse)]:min-h-14', on ? cn('border-2 bg-surface-raised shadow-e1', OPTION_BORDER[look.tone] ?? 'border-primary') : 'border-line bg-surface hover:bg-surface-hover')}
                  >
                    <span className={cn('grid size-8 shrink-0 place-items-center rounded-full', look.cell)}><look.icon className="size-4" aria-hidden /></span>
                    <span className="min-w-0">
                      <span className={cn('block text-base font-medium', s === 'absent' ? 'text-danger' : 'text-fg')}>{t(`s.${s}`)}</span>
                      <span className="block text-xs text-fg-secondary">{t(`edit.hint.${s}`)}</span>
                    </span>
                  </button>
                );
              })}
            </div>
            {errors.status ? <p className="text-sm text-danger" role="alert">{errors.status}</p> : null}
            {warn ? <TodayAbsentWarning /> : null}
          </div>
        ) : (
          <div className="space-y-3">
            <div role="group" aria-label={t('edit.type')} className="grid grid-cols-2 gap-2 min-[480px]:grid-cols-4">
              {PUNCHES.map((p) => (
                <button
                  key={p}
                  type="button"
                  aria-pressed={type === p}
                  data-testid={`att-type-${p}`}
                  onClick={() => pickType(p)}
                  className={cn('min-h-11 rounded-md border px-2 text-sm font-medium', type === p ? 'border-2 border-primary bg-primary-subtle text-primary-subtle-fg' : 'border-line bg-surface text-fg-secondary hover:bg-surface-hover hover:text-fg')}
                >
                  {t(`edit.types.${p}`)}
                </button>
              ))}
            </div>
            <Field label={t('edit.time')} help={t('edit.timeHelp')} error={errors.time}>
              {(id, d) => <Input id={id} aria-describedby={d} aria-invalid={!!errors.time} type="time" value={time} onChange={(e) => { setTime(e.target.value); setTimeTouched(true); }} className="max-w-48 min-h-11" />}
            </Field>
          </div>
        )}

        <ReasonField value={reason} onChange={setReason} kind={mode === 'status' ? 'status' : 'punch'} error={tried ? errors.reason : undefined} />
      </form>
    </Dialog>
  );
}

function ModeCard({ active, onClick, icon: Icon, title, hint, testId }: { active: boolean; onClick: () => void; icon: typeof UserX; title: string; hint: string; testId: string }) {
  return (
    <button type="button" aria-pressed={active} onClick={onClick} data-testid={testId}
      className={cn('flex min-h-20 flex-col items-start gap-1 rounded-md border p-3 text-start', active ? 'border-2 border-primary bg-primary-subtle' : 'border-line bg-surface hover:bg-surface-hover')}>
      <span className={cn('flex items-center gap-2 text-base font-semibold', active ? 'text-primary-subtle-fg' : 'text-fg')}><Icon className="size-4 shrink-0" aria-hidden />{title}</span>
      <span className="text-xs text-fg-secondary">{hint}</span>
    </button>
  );
}
