'use client';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CalendarClock, CalendarDays, CalendarHeart, CalendarOff, Clock3, Plus, Trash2 } from 'lucide-react';
import { MfPage } from '@/features/mf-session';
import { PageHeader, Section } from '@/shared/ui/page';
import { Button } from '@/shared/ui/button';
import { Badge } from '@/shared/ui/badge';
import { Field, Input, Select } from '@/shared/ui/form';
import { EmptyState, ErrorBanner, Skeleton } from '@/shared/ui/feedback';
import { StatStrip } from '@/shared/ui/stat-strip';
import { formatDate, formatNumber, getFormatPrefs, pickText, toBnDigits } from '@/shared/lib/format';
import { todayDhaka } from '@/shared/lib/time';
import { useUrlState } from '@/shared/lib/url-state';
import { cn } from '@/shared/lib/cn';
import { useBranches, useCalendarMutations, useHolidays, useShifts, type MfHoliday } from '../api/hooks';
import { FormDialog } from '../components/ui';
import { MonthGrid } from '../components/month-grid';
import { appliesTo, dayKey, isMonth, nextHoliday, weeklyOff } from '../model/calendar';

export function CalendarPage() {
  return <MfPage permission="mf.settings.manage"><Inner /></MfPage>;
}

function Inner() {
  const { t } = useTranslation('mf-admin');
  const url = useUrlState();
  const today = todayDhaka();
  const qMonth = url.get('month');
  const month = isMonth(qMonth) ? qMonth : today.slice(0, 7);
  const [branchId, setBranchId] = useState('');
  const h = useHolidays();
  const s = useShifts();
  const b = useBranches();
  const m = useCalendarMutations();
  const [dlg, setDlg] = useState<{ kind: 'holiday'; date: string } | { kind: 'shift' } | null>(null);
  const [del, setDel] = useState<MfHoliday | null>(null);
  const branches = useMemo(() => b.data?.items ?? [], [b.data]);
  const holidays = useMemo(() => (h.data?.items ?? []).filter((x) => appliesTo(x, branchId)), [h.data, branchId]);
  const byDate = useMemo(() => { const out = new Map<string, MfHoliday[]>(); for (const x of holidays) out.set(x.date, [...(out.get(x.date) ?? []), x]); return out; }, [holidays]);
  const off = useMemo(() => weeklyOff(branches, branchId), [branches, branchId]);
  const inMonth = holidays.filter((x) => x.date.startsWith(month)).sort((x, y) => x.date.localeCompare(y.date));
  const year = month.slice(0, 4);
  const next = nextHoliday(holidays, today);
  const scopeText = (x: MfHoliday) => (x.branchIds.length ? x.branchIds.map((id) => branches.find((c) => c.id === id)?.code ?? '').filter(Boolean).join(', ') : t('calendar.everyone'));
  const defaultDate = today.startsWith(month) ? today : `${month}-01`;
  const setMonth = (v: string) => url.set({ month: v === today.slice(0, 7) ? null : v });
  const failed = h.error ?? s.error;
  const loading = h.isLoading || s.isLoading;
  return (
    <>
      <PageHeader title={t('calendar.title')} actions={<Button variant="primary" onClick={() => setDlg({ kind: 'holiday', date: defaultDate })}><Plus className="size-4" />{t('calendar.addHoliday')}</Button>}>
        <span>{t('calendar.subtitle')}</span>
      </PageHeader>
      {failed ? <ErrorBanner error={failed} onRetry={() => { void h.refetch(); void s.refetch(); }} /> : null}
      {!failed ? (
        <StatStrip
          label={t('calendar.kpiLabel')}
          loading={loading}
          stats={[
            { key: 'year', label: t('calendar.holidaysYear', { year: getFormatPrefs().bnDigits ? toBnDigits(year) : year }), icon: <CalendarHeart className="size-3.5 text-danger" aria-hidden />, value: formatNumber(holidays.filter((x) => x.date.startsWith(year)).length) },
            { key: 'next', label: t('calendar.nextHoliday'), icon: <CalendarClock className="size-3.5 text-info" aria-hidden />, value: <span className="text-base sm:text-lg">{next ? formatDate(next.date) : t('calendar.noNext')}</span>, hint: next ? pickText(next.name) : undefined },
            { key: 'shifts', label: t('calendar.shiftsN'), icon: <Clock3 className="size-3.5" aria-hidden />, value: formatNumber(s.data?.items.length ?? 0) },
          ]}
        />
      ) : null}
      <Section title={t('calendar.holidays')} actions={
        <Select value={branchId} onChange={(e) => setBranchId(e.target.value)} aria-label={t('calendar.scope')} className="w-auto">
          <option value="">{t('calendar.allBranches')}</option>
          {branches.map((c) => <option key={c.id} value={c.id}>{c.code} · {pickText(c.name)}</option>)}
        </Select>
      }>
        {h.isLoading ? <Skeleton className="h-72 w-full" /> : failed ? null : (
          <div className="grid gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
            <div className="rounded-md border border-line bg-surface p-3 shadow-e1 sm:p-4">
              <MonthGrid
                month={month}
                onMonth={setMonth}
                label={t('calendar.grid', { month })}
                day={(d) => {
                  const hs = byDate.get(d) ?? [];
                  const isOff = off.has(dayKey(d));
                  return (
                    <button
                      type="button"
                      onClick={() => setDlg({ kind: 'holiday', date: d })}
                      aria-label={`${formatDate(d)}${hs.length ? `: ${hs.map((x) => pickText(x.name)).join(', ')}` : isOff ? `: ${t('calendar.weeklyOff')}` : ''}. ${t('calendar.addOn', { date: formatDate(d) })}`}
                      className={cn(
                        'flex min-h-14 w-full flex-col items-start gap-0.5 rounded-sm border p-1 text-start text-sm transition-colors hover:border-primary sm:min-h-16 sm:p-1.5',
                        hs.length ? 'border-danger/40 bg-danger-bg text-danger' : isOff ? 'border-dashed border-line bg-surface-sunken text-fg-tertiary' : 'border-line bg-surface text-fg',
                        d === today && 'ring-2 ring-primary',
                      )}
                    >
                      <span className="tabular font-medium">{formatNumber(Number(d.slice(8)))}</span>
                      {hs.length ? (
                        <>
                          <CalendarHeart className="size-3.5 sm:hidden" aria-hidden />
                          <span className="hidden w-full truncate text-xs sm:block" title={hs.map((x) => pickText(x.name)).join(', ')}>{pickText(hs[0]!.name)}</span>
                        </>
                      ) : null}
                    </button>
                  );
                }}
              />
              <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-fg-secondary" aria-label={t('calendar.holidayMark')}>
                <li className="flex items-center gap-1.5"><span className="size-3 rounded-xs border border-danger/40 bg-danger-bg" aria-hidden /><CalendarHeart className="size-3.5 text-danger" aria-hidden />{t('calendar.holidayMark')}</li>
                <li className="flex items-center gap-1.5"><span className="size-3 rounded-xs bg-surface-sunken ring-1 ring-line" aria-hidden /><CalendarOff className="size-3.5 text-fg-tertiary" aria-hidden />{t('calendar.weeklyOff')}</li>
                <li className="flex items-center gap-1.5"><span className="size-3 rounded-xs ring-2 ring-primary" aria-hidden />{t('calendar.today')}</li>
              </ul>
            </div>
            <div className="rounded-md border border-line bg-surface shadow-e1">
              <h3 className="border-b border-line px-4 py-3 text-sm font-semibold">{t('calendar.monthList')}</h3>
              {inMonth.length === 0 ? (
                <EmptyState icon={CalendarDays} title={t('calendar.monthEmpty')} body={t('calendar.monthEmptyHint')} className="py-8" />
              ) : (
                <ul className="divide-y divide-line" data-testid="holiday-list">
                  {inMonth.map((x) => (
                    <li key={x.id} className="flex items-center justify-between gap-3 px-4 py-3">
                      <div className="min-w-0">
                        <div className="font-medium">{pickText(x.name)}</div>
                        <div className="flex flex-wrap items-center gap-2 text-sm text-fg-tertiary">{formatDate(x.date)}<Badge tone={x.branchIds.length ? 'info' : 'brand'} icon={false}>{scopeText(x)}</Badge></div>
                      </div>
                      <Button size="sm" variant="secondary" className="border-danger/50 bg-danger-bg text-danger hover:opacity-90" onClick={() => setDel(x)}><Trash2 className="size-4" />{t('common.delete')}</Button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}
      </Section>
      <Section title={t('calendar.shifts')} actions={<Button size="sm" variant="secondary" onClick={() => setDlg({ kind: 'shift' })}><Plus className="size-4" />{t('calendar.addShift')}</Button>} className="mt-6">
        <p className="mb-3 text-sm text-fg-tertiary">{t('calendar.shiftsHint')}</p>
        {s.isLoading ? <Skeleton className="h-24 w-full" /> : failed ? null : (s.data?.items.length ?? 0) === 0 ? (
          <div className="rounded-md border border-line bg-surface shadow-e1"><EmptyState icon={Clock3} title={t('calendar.noShifts')} /></div>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3" data-testid="shift-list">
            {s.data!.items.map((x) => (
              <li key={x.id} className="rounded-md border border-line bg-surface p-4 shadow-e1">
                <div className="flex items-start justify-between gap-2">
                  <div className="font-semibold">{pickText(x.name)}</div>
                  <Badge tone="info" icon={Clock3}>{t('calendar.shiftHours', { start: x.startTime, end: x.endTime })}</Badge>
                </div>
                <div className="mt-2 text-sm text-fg-tertiary">
                  {x.graceMin != null ? t('calendar.grace', { n: formatNumber(x.graceMin) }) : ''}{x.graceMin != null && x.breakMin != null ? ' · ' : ''}{x.breakMin != null ? t('calendar.breakMin', { n: formatNumber(x.breakMin) }) : ''}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Section>
      {dlg?.kind === 'holiday' ? <HolidayDialog initial={dlg.date} onClose={() => setDlg(null)} /> : null}
      {dlg?.kind === 'shift' ? <ShiftDialog onClose={() => setDlg(null)} /> : null}
      {del ? (
        <FormDialog
          open
          onOpenChange={(o) => !o && setDel(null)}
          title={t('calendar.deleteTitle', { name: pickText(del.name) })}
          description={t('calendar.deleteBody', { date: formatDate(del.date) })}
          submitLabel={t('common.delete')}
          destructive
          onSubmit={() => m.delHoliday.mutateAsync(del.id)}
        />
      ) : null}
    </>
  );
}

function HolidayDialog({ initial, onClose }: { initial: string; onClose: () => void }) {
  const { t } = useTranslation('mf-admin');
  const m = useCalendarMutations();
  const b = useBranches();
  const [date, setDate] = useState(initial);
  const [view, setView] = useState(initial.slice(0, 7));
  const [bn, setBn] = useState('');
  const [en, setEn] = useState('');
  const [some, setSome] = useState(false);
  const [ids, setIds] = useState<string[]>([]);
  const today = todayDhaka();
  const valid = bn.trim().length > 0 && (!some || ids.length > 0);
  return (
    <FormDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={t('calendar.addHoliday')}
      submitLabel={t('common.save')}
      disabled={!valid}
      onSubmit={() => m.addHoliday.mutateAsync({ date, name: { bn: bn.trim(), ...(en.trim() ? { en: en.trim() } : {}) }, ...(some ? { branchIds: ids } : {}) })}
    >
      <div>
        <div className="mb-1 text-sm font-medium">{t('calendar.pick')}</div>
        <div className="rounded-md border border-line p-2">
          <MonthGrid
            month={view}
            onMonth={setView}
            label={t('calendar.pick')}
            day={(d) => (
              <button
                type="button"
                aria-pressed={d === date}
                aria-label={formatDate(d)}
                onClick={() => setDate(d)}
                className={cn('tabular grid h-10 w-full place-items-center rounded-sm text-sm [@media(pointer:coarse)]:h-11', d === date ? 'bg-primary font-semibold text-primary-fg' : 'hover:bg-surface-hover', d === today && d !== date && 'ring-1 ring-primary')}
              >{formatNumber(Number(d.slice(8)))}</button>
            )}
          />
        </div>
        <p className="mt-1 text-sm text-fg-secondary" data-testid="picked-date">{t('calendar.pickedDate')}: <strong>{formatDate(date)}</strong></p>
      </div>
      <Field label={t('calendar.nameBn')} required>{(id) => <Input id={id} value={bn} onChange={(e) => setBn(e.target.value)} />}</Field>
      <Field label={t('calendar.nameEn')}>{(id) => <Input id={id} value={en} onChange={(e) => setEn(e.target.value)} />}</Field>
      <fieldset className="space-y-2">
        <legend className="mb-1 text-sm font-medium">{t('calendar.scope')}</legend>
        <label className="flex min-h-11 items-center gap-2 text-sm"><input type="radio" name="hscope" className="size-4" checked={!some} onChange={() => setSome(false)} />{t('calendar.scopeAll')}</label>
        <label className="flex min-h-11 items-center gap-2 text-sm"><input type="radio" name="hscope" className="size-4" checked={some} onChange={() => setSome(true)} />{t('calendar.scopeSome')}</label>
        {some ? (
          <div className="ms-6 space-y-1" role="group" aria-label={t('calendar.chooseBranches')}>
            {(b.data?.items ?? []).map((c) => (
              <label key={c.id} className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" className="size-4" checked={ids.includes(c.id)} onChange={(e) => setIds(e.target.checked ? [...ids, c.id] : ids.filter((x) => x !== c.id))} />{c.code} · {pickText(c.name)}</label>
            ))}
          </div>
        ) : null}
      </fieldset>
    </FormDialog>
  );
}

function ShiftDialog({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation('mf-admin');
  const m = useCalendarMutations();
  const [name, setName] = useState('');
  const [start, setStart] = useState('09:00');
  const [end, setEnd] = useState('17:00');
  return (
    <FormDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={t('calendar.addShift')}
      submitLabel={t('common.save')}
      disabled={!name.trim() || !start || !end || end <= start}
      onSubmit={() => m.addShift.mutateAsync({ name: { bn: name.trim() }, startTime: start, endTime: end, graceMin: 15, breakMin: 60 })}
    >
      <Field label={t('calendar.name')} required>{(id) => <Input id={id} value={name} onChange={(e) => setName(e.target.value)} />}</Field>
      <Field label={t('calendar.start')}>{(id) => <Input id={id} type="time" value={start} onChange={(e) => setStart(e.target.value)} />}</Field>
      <Field label={t('calendar.end')}>{(id) => <Input id={id} type="time" value={end} onChange={(e) => setEnd(e.target.value)} />}</Field>
    </FormDialog>
  );
}
