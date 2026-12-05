'use client';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { MfPage } from '@/features/mf-session';
import { useMfCan } from '@/shared/auth/mf-session';
import { PageHeader } from '@/shared/ui/page';
import { Badge } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';
import { Field, Input, Select, Textarea } from '@/shared/ui/form';
import { ErrorBanner, Skeleton } from '@/shared/ui/feedback';
import { Dialog } from '@/shared/ui/overlay';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/shared/ui/primitives';
import { pickText } from '@/shared/lib/format';
import { useCorrection, useDays, useDaysRange, useFieldStaff, useOverride, type FieldStaff } from '../api/hooks';

const STATUSES = ['present', 'late', 'absent', 'half_day', 'leave', 'off', 'holiday'] as const;
const PUNCHES = ['work_in', 'work_out', 'break_start', 'break_end'] as const;
const today = () => new Date(Date.now() + 6 * 3600_000).toISOString().slice(0, 10);
const SHORT: Record<string, string> = { present: 'P', late: 'L', absent: 'A', half_day: 'H', leave: 'Lv', off: 'O', holiday: 'Ho', not_started: '·' };
const TONE: Record<string, string> = { present: 'text-success', late: 'text-warning', absent: 'text-danger', half_day: 'text-warning', leave: 'text-info', off: 'text-fg-tertiary', holiday: 'text-fg-tertiary', not_started: 'text-fg-tertiary' };

type Day = { userId: string; date?: string; status: string; late?: boolean; lateMin?: number; events?: unknown[]; override?: unknown };
type Target = { staff: FieldStaff; date: string };

export function AttendancePage() {
  return <MfPage permission="mf.attendance.view" flag="mf.module.attendance"><Inner /></MfPage>;
}

function Inner() {
  const { t } = useTranslation('mf-attendance');
  const canEdit = useMfCan('mf.attendance.manage');
  const [target, setTarget] = useState<Target | null>(null);
  return (
    <>
      <PageHeader title={t('title')}><span>{t('subtitle')}</span></PageHeader>
      <Tabs defaultValue="day">
        <TabsList>
          <TabsTrigger value="day">{t('tabs.day')}</TabsTrigger>
          <TabsTrigger value="month">{t('tabs.month')}</TabsTrigger>
        </TabsList>
        <TabsContent value="day"><DayView canEdit={canEdit} onEdit={setTarget} /></TabsContent>
        <TabsContent value="month"><MonthView canEdit={canEdit} onEdit={setTarget} /></TabsContent>
      </Tabs>
      {target ? <EditDialog key={`${target.staff.id}-${target.date}`} target={target} onClose={() => setTarget(null)} /> : null}
    </>
  );
}

/** Everyone who clocks in, even with nothing recorded that day, so a missed punch can be added. */
function DayView({ canEdit, onEdit }: { canEdit: boolean; onEdit: (t: Target) => void }) {
  const { t } = useTranslation('mf-attendance');
  const [date, setDate] = useState(today());
  const res = useDays(date);
  const staff = useFieldStaff();
  const byUser = useMemo(() => new Map(((res.data?.items ?? []) as unknown as Day[]).map((d) => [d.userId, d])), [res.data]);
  return (
    <>
      <div className="my-3"><Input type="date" value={date} onChange={(e) => setDate(e.target.value)} aria-label={t('date')} className="max-w-48" /></div>
      {res.error ? <ErrorBanner error={res.error} onRetry={() => res.refetch()} /> : null}
      {res.isLoading || staff.isLoading ? <Skeleton className="h-64 w-full" /> : (
        <div className="overflow-x-auto rounded-md border border-line bg-surface shadow-e1">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-line bg-surface-sunken text-xs uppercase tracking-wide text-fg-tertiary"><tr>{['user', 'status', 'late', 'events', ''].map((h) => <th key={h} className="px-3 py-2 font-medium">{h ? t(`cols.${h}`) : ''}</th>)}</tr></thead>
            <tbody className="divide-y divide-line">
              {staff.list.map((u) => {
                const d = byUser.get(u.id);
                const status = d?.status ?? 'not_started';
                return (
                  <tr key={u.id}>
                    <td className="px-3 py-2">{pickText(u.name) || u.id} <span className="text-xs text-fg-tertiary">{u.code}</span></td>
                    <td className="px-3 py-2"><Badge tone={status === 'absent' ? 'danger' : d?.late ? 'warning' : 'neutral'}>{t(`s.${status}`, { defaultValue: status })}</Badge>{d?.override ? <span className="ml-1 text-xs text-fg-tertiary">{t('overridden')}</span> : null}</td>
                    <td className="px-3 py-2">{d?.lateMin ? `${d.lateMin} ${t('min')}` : '—'}</td>
                    <td className="px-3 py-2">{d?.events?.length ?? 0}</td>
                    <td className="px-3 py-2">{canEdit ? <Button size="sm" variant="secondary" onClick={() => onEdit({ staff: u, date })}>{t('edit')}</Button> : null}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {staff.list.length ? null : <p className="p-4 text-sm text-fg-tertiary">{t('empty')}</p>}
        </div>
      )}
    </>
  );
}

/** One row per staff member, one column per day (P present, L late, A absent …) with totals; a cell opens the editor. */
function MonthView({ canEdit, onEdit }: { canEdit: boolean; onEdit: (t: Target) => void }) {
  const { t } = useTranslation('mf-attendance');
  const [month, setMonth] = useState(today().slice(0, 7));
  const [y, m] = month.split('-').map(Number) as [number, number];
  const n = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const from = `${month}-01`;
  const to = `${month}-${String(n).padStart(2, '0')}`;
  const res = useDaysRange(from, to);
  const staff = useFieldStaff();
  const cell = useMemo(() => {
    const map = new Map<string, Day>();
    for (const d of (res.data?.items ?? []) as unknown as Day[]) if (d.date) map.set(`${d.userId}:${d.date}`, d);
    return map;
  }, [res.data]);
  const days = Array.from({ length: n }, (_, i) => i + 1);
  const dayKey = (d: number) => `${month}-${String(d).padStart(2, '0')}`;
  return (
    <>
      <div className="my-3"><Input type="month" value={month} onChange={(e) => e.target.value && setMonth(e.target.value)} aria-label={t('tabs.month')} className="max-w-48" /></div>
      {res.error ? <ErrorBanner error={res.error} onRetry={() => res.refetch()} /> : null}
      {res.isLoading || staff.isLoading ? <Skeleton className="h-64 w-full" /> : (
        <div className="overflow-x-auto rounded-md border border-line bg-surface shadow-e1">
          <table className="w-full text-center text-xs">
            <thead className="border-b border-line bg-surface-sunken text-fg-tertiary">
              <tr>
                <th className="sticky start-0 bg-surface-sunken px-3 py-2 text-left font-medium">{t('cols.user')}</th>
                {days.map((d) => <th key={d} className="px-1 py-2 font-medium">{d}</th>)}
                {(['present', 'late', 'absent', 'leave'] as const).map((k) => <th key={k} className="px-2 py-2 font-medium">{t(`s.${k}`)}</th>)}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {staff.list.map((u) => {
                const tot: Record<string, number> = { present: 0, late: 0, absent: 0, leave: 0 };
                return (
                  <tr key={u.id}>
                    <td className="sticky start-0 whitespace-nowrap bg-surface px-3 py-2 text-left text-sm">{pickText(u.name) || u.id} <span className="text-fg-tertiary">{u.code}</span></td>
                    {days.map((d) => {
                      const c = cell.get(`${u.id}:${dayKey(d)}`);
                      const st = c?.status ?? 'not_started';
                      if (st in tot) tot[st] = (tot[st] ?? 0) + 1;
                      if (st === 'late') tot.present = (tot.present ?? 0) + 1;
                      return (
                        <td key={d} className="p-0">
                          <button type="button" disabled={!canEdit} onClick={() => onEdit({ staff: u, date: dayKey(d) })} title={`${dayKey(d)} · ${t(`s.${st}`, { defaultValue: st })}`}
                            className={`h-9 w-7 font-semibold ${TONE[st] ?? ''} ${canEdit ? 'hover:bg-surface-hover' : ''}`}>{SHORT[st] ?? '·'}</button>
                        </td>
                      );
                    })}
                    {(['present', 'late', 'absent', 'leave'] as const).map((k) => <td key={k} className="px-2 py-2 font-medium tabular-nums">{tot[k]}</td>)}
                  </tr>
                );
              })}
            </tbody>
          </table>
          {staff.list.length ? null : <p className="p-4 text-sm text-fg-tertiary">{t('empty')}</p>}
        </div>
      )}
      <p className="mt-2 text-xs text-fg-tertiary">{t('legend')}</p>
    </>
  );
}

/** Change a day's status, or add a missed punch. Both need a reason of 5+ characters and are audited by the server. */
function EditDialog({ target, onClose }: { target: Target; onClose: () => void }) {
  const { t } = useTranslation('mf-attendance');
  const ov = useOverride();
  const cor = useCorrection();
  const [mode, setMode] = useState<'status' | 'punch'>('punch');
  const [status, setStatus] = useState<string>('present');
  const [type, setType] = useState<string>('work_in');
  const [time, setTime] = useState('09:00');
  const [reason, setReason] = useState('');
  const err = ov.error ?? cor.error;
  const ok = reason.trim().length >= 5 && (mode === 'status' || /^\d{2}:\d{2}$/.test(time));
  const save = async () => {
    if (!ok) return;
    if (mode === 'status') await ov.mutateAsync({ userId: target.staff.id, date: target.date, status, reason: reason.trim() });
    else await cor.mutateAsync({ userId: target.staff.id, date: target.date, type, at: new Date(`${target.date}T${time}:00+06:00`).toISOString(), reason: reason.trim() });
    toast.success(t('edit.saved'));
    onClose();
  };
  return (
    <Dialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={t('edit.title')}
      description={`${pickText(target.staff.name) || target.staff.id} · ${target.date}`}
      footer={<><Button variant="secondary" onClick={onClose}>{t('edit.cancel')}</Button><Button disabled={!ok} loading={ov.isPending || cor.isPending} onClick={() => void save()}>{t('edit.save')}</Button></>}
    >
      <div className="space-y-3">
        {err ? <ErrorBanner error={err} /> : null}
        <Field label={t('edit.what')}>{(id) => <Select id={id} value={mode} onChange={(e) => setMode(e.target.value as 'status' | 'punch')}><option value="punch">{t('edit.punch')}</option><option value="status">{t('edit.status')}</option></Select>}</Field>
        {mode === 'status' ? (
          <Field label={t('edit.newStatus')}>{(id) => <Select id={id} value={status} onChange={(e) => setStatus(e.target.value)}>{STATUSES.map((s) => <option key={s} value={s}>{t(`s.${s}`)}</option>)}</Select>}</Field>
        ) : (
          <>
            <Field label={t('edit.type')}>{(id) => <Select id={id} value={type} onChange={(e) => setType(e.target.value)}>{PUNCHES.map((p) => <option key={p} value={p}>{t(`edit.types.${p}`)}</option>)}</Select>}</Field>
            <Field label={t('edit.time')}>{(id) => <Input id={id} type="time" value={time} onChange={(e) => setTime(e.target.value)} />}</Field>
          </>
        )}
        <Field label={t('edit.reason')} required>{(id) => <Textarea id={id} rows={2} value={reason} onChange={(e) => setReason(e.target.value)} />}</Field>
      </div>
    </Dialog>
  );
}
