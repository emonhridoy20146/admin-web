'use client';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { ChevronLeft, ChevronRight, Download } from 'lucide-react';
import { MfPage } from '@/features/mf-session';
import { useMfCan, useMfSession } from '@/shared/auth/mf-session';
import { useUi } from '@/shared/lib/ui-store';
import { formatDate, formatMonth, formatWeekday, pickText } from '@/shared/lib/format';
import { addDays, todayDhaka } from '@/shared/lib/time';
import { oneOf, useUrlState } from '@/shared/lib/url-state';
import { PageHeader } from '@/shared/ui/page';
import { PrintButton, PrintOnly } from '@/shared/ui/print';
import { Button } from '@/shared/ui/button';
import { Select, SearchInput } from '@/shared/ui/form';
import { DateRangeFilter } from '@/shared/ui/date-range-filter';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/shared/ui/primitives';
import { useDays, useDaysRange, useFieldStaff } from '../api/hooks';
import { FILTERS, hours, indexDays, ISO_DATE, ISO_MONTH, monthDates, monthOf, monthTotals, shiftMonth, statusOf, toCsv, type Person, type RawDay, type StatusFilter } from '../model/attendance';
import { DayDrawer } from '../components/day-drawer';
import { DayView } from '../components/day-view';
import { BulkAbsentDialog } from '../components/bulk-absent-dialog';
import { EditDialog, type FixMode } from '../components/edit-dialog';
import { MonthView } from '../components/month-view';

const VIEWS = ['day', 'month'] as const;
type View = (typeof VIEWS)[number];

export function AttendancePage() {
  return <MfPage permission="mf.attendance.view" flag="mf.module.attendance"><Inner /></MfPage>;
}

function Inner() {
  const { t } = useTranslation('mf-attendance');
  const locale = useUi((s) => s.locale);
  useUi((s) => s.bnDigits);
  const canEdit = useMfCan('mf.attendance.manage');
  const canRoute = useMfCan('mf.location.history.view');
  const branches = useMfSession((s) => s.me?.branches);
  const url = useUrlState();
  const today = todayDhaka();

  // everything the person chose lives in the address, so a link shows the same screen
  const view = oneOf(url.get('view'), VIEWS, 'day') as View;
  const date = ISO_DATE.test(url.get('date')) && url.get('date') <= today ? url.get('date') : today;
  const month = ISO_MONTH.test(url.get('month')) && url.get('month') <= monthOf(today) ? url.get('month') : monthOf(today);
  const branch = url.get('branch');
  const filter = oneOf(url.get('status'), FILTERS, 'all') as StatusFilter;
  const drawerId = url.get('drawer');
  const dd = ISO_DATE.test(url.get('dd')) && url.get('dd') <= today ? url.get('dd') : '';
  const [qText, setQText] = useState(url.get('q'));
  useEffect(() => {
    const id = setTimeout(() => { if (qText !== url.get('q')) url.set({ q: qText || null }); }, 250);
    return () => clearTimeout(id);
  }, [qText, url]);
  const [edit, setEdit] = useState<{ id: string; date: string; mode?: FixMode; status?: 'absent' } | null>(null);
  const [selection, setSelection] = useState<Set<string>>(new Set());
  const [bulk, setBulk] = useState(false);
  // a selection belongs to one day and one list
  useEffect(() => { setSelection(new Set()); }, [date, view, branch]);

  const staff = useFieldStaff();
  const branchName = useMemo(() => new Map((branches ?? []).map((b) => [b.id, pickText(b.name, locale) || b.code])), [branches, locale]);
  const everyone: Person[] = useMemo(() => staff.list.map((u) => {
    const b = u.branchIds[0] ?? '';
    return { id: u.id, name: pickText(u.name, locale) || u.id, code: u.code ?? '', branchId: b, branchName: branchName.get(b) ?? '', shiftName: u.shiftName ? pickText(u.shiftName, locale) : undefined, shiftTime: u.shiftTime };
  }), [staff.list, locale, branchName]);
  const people = useMemo(() => (branch ? everyone.filter((p) => staff.list.find((u) => u.id === p.id)?.branchIds.includes(branch)) : everyone), [everyone, branch, staff.list]);

  const dayQ = useDays(date, date === today, view === 'day');
  const from = `${month}-01`;
  const to = monthDates(month).at(-1)!;
  const monthQ = useDaysRange(from, to, view === 'month');
  const dayMap = useMemo(() => {
    const out = new Map<string, RawDay>();
    for (const d of (dayQ.data?.items ?? []) as unknown as RawDay[]) if (!d.date || d.date === date) out.set(d.userId, d);
    return out;
  }, [dayQ.data, date]);
  const monthIdx = useMemo(() => indexDays(monthQ.data?.items as unknown as RawDay[]), [monthQ.data]);

  const dayOf = (id: string, d: string): RawDay | undefined => (view === 'day' ? dayMap.get(id) : monthIdx.get(id)?.get(d));
  const drawerDate = view === 'day' ? date : dd;
  const drawerPerson = drawerId && drawerDate ? everyone.find((p) => p.id === drawerId) ?? null : null;
  const editPerson = edit ? everyone.find((p) => p.id === edit.id) ?? null : null;
  const filtersActive = !!(branch || qText || (view === 'day' && filter !== 'all'));

  const stepDay = (by: number) => { const n = addDays(date, by); if (n <= today) url.set({ date: n === today ? null : n }); };
  const stepMonth = (by: number) => { const n = shiftMonth(month, by); if (n <= monthOf(today)) url.set({ month: n === monthOf(today) ? null : n }); };
  const clearFilters = () => { setQText(''); url.set({ branch: null, q: null, status: null }); };
  const openDay = (id: string) => url.set({ drawer: id }, { push: true });
  const openCell = (id: string, d: string) => url.set({ drawer: id, dd: d }, { push: true });
  const closeDrawer = () => url.set({ drawer: null, dd: null });

  const exportCsv = () => {
    const q = qText.trim().toLowerCase();
    const list = people.filter((p) => !q || `${p.name} ${p.code}`.toLowerCase().includes(q));
    if (!list.length) { toast.error(t('export.none')); return; }
    const dates = monthDates(month);
    const head = [t('export.code'), t('export.name'), t('export.branch'), ...dates.map((d) => d.slice(8)), t('export.presentDays'), t('export.lateDays'), t('export.absentDays'), t('export.leaveDays'), t('export.lateMinutes'), t('export.workedHours')];
    const body = list.map((p) => {
      const days = dates.map((d) => monthIdx.get(p.id)?.get(d));
      const tot = monthTotals(days);
      return [p.code, p.name, p.branchName, ...dates.map((d, i) => (d > today || !days[i] ? '' : statusOf(days[i]))), tot.present, tot.late, tot.absent, tot.leave, tot.lateMin, hours(tot.workedMin)];
    });
    const blob = new Blob([toCsv([head, ...body])], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${t('export.file', { month })}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    toast.success(t('export.done', { n: list.length }));
  };

  const period = view === 'day' ? t('print.day', { date: `${formatWeekday(date)} · ${formatDate(date, { withYear: true })}` }) : t('print.month', { month: formatMonth(month) });

  return (
    <>
      <PageHeader title={t('title')} actions={<>
        {view === 'month' ? <Button variant="secondary" size="sm" onClick={exportCsv} disabled={monthQ.isLoading || !!monthQ.error} data-testid="att-export"><Download className="size-4" aria-hidden />{t('export.csv')}</Button> : null}
        <PrintButton name={`${t('title')} - ${view === 'day' ? date : month}`} />
      </>}><span>{t('subtitle')}</span></PageHeader>

      <PrintOnly className="mb-3 text-base font-medium text-fg">{period}{branch ? ` · ${t('print.branch', { name: branchName.get(branch) ?? branch })}` : ''}</PrintOnly>

      <Tabs value={view} onValueChange={(v) => url.set({ view: v === 'day' ? null : v, drawer: null, dd: null })}>
        <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between print:hidden">
          <TabsList aria-label={t('view.label')} className="lg:min-w-48">
            <TabsTrigger value="day">{t('tabs.day')}</TabsTrigger>
            <TabsTrigger value="month">{t('tabs.month')}</TabsTrigger>
          </TabsList>
          {view === 'day' ? (
            <div className="flex items-center gap-1.5">
              <Button size="icon" variant="secondary" onClick={() => stepDay(-1)} aria-label={t('prevDay')}><ChevronLeft className="size-4 rtl:rotate-180" aria-hidden /></Button>
              <DateRangeFilter label={t('date')} className="h-10 [@media(pointer:coarse)]:h-11"
                value={{ choice: date === today ? 'today' : date === addDays(today, -1) ? 'yesterday' : 'custom', from: date, to: date, presets: ['today', 'yesterday'], today }}
                onChange={(c, r) => url.set({ date: c === 'today' ? null : c === 'yesterday' ? addDays(today, -1) : r && r.from <= today ? r.from : null })} />
              <Button size="icon" variant="secondary" onClick={() => stepDay(1)} disabled={date >= today} aria-label={t('nextDay')}><ChevronRight className="size-4 rtl:rotate-180" aria-hidden /></Button>
              {date !== today ? <Button variant="ghost" onClick={() => url.set({ date: null })}>{t('today')}</Button> : null}
            </div>
          ) : (
            <div className="flex items-center gap-1.5">
              <Button size="icon" variant="secondary" onClick={() => stepMonth(-1)} aria-label={t('prevMonth')}><ChevronLeft className="size-4 rtl:rotate-180" aria-hidden /></Button>
              <span className="min-w-36 text-center text-base font-medium text-fg" aria-live="polite" data-testid="att-month-label">{formatMonth(month)}</span>
              <Button size="icon" variant="secondary" onClick={() => stepMonth(1)} disabled={month >= monthOf(today)} aria-label={t('nextMonth')}><ChevronRight className="size-4 rtl:rotate-180" aria-hidden /></Button>
              {month !== monthOf(today) ? <Button variant="ghost" onClick={() => url.set({ month: null })}>{t('month.today')}</Button> : null}
            </div>
          )}
        </div>

        <div className="my-4 flex flex-col gap-2 sm:flex-row print:hidden">
          <SearchInput aria-label={t('search.label')} placeholder={t('search.placeholder')} value={qText} onChange={(e) => setQText(e.target.value)} className="sm:w-72" />
          {(branches?.length ?? 0) > 1 ? (
            <Select aria-label={t('branch.label')} value={branch} onChange={(e) => url.set({ branch: e.target.value || null })} className="sm:w-56">
              <option value="">{t('branch.all')}</option>
              {branches!.map((b) => <option key={b.id} value={b.id}>{pickText(b.name, locale) || b.code}</option>)}
            </Select>
          ) : null}
        </div>

        <TabsContent value="day">
          <DayView date={date} today={today} people={people} byUser={dayMap} loading={dayQ.isLoading || staff.isLoading} error={dayQ.error ?? staff.error} onRetry={() => { void dayQ.refetch(); staff.refetch(); }}
            query={qText} filter={filter} onFilter={(f) => url.set({ status: f === 'all' ? null : f })} canEdit={canEdit} openId={view === 'day' ? drawerId : ''} onOpen={openDay} onEdit={(id) => setEdit({ id, date })} onAbsent={(id) => setEdit({ id, date, mode: 'status', status: 'absent' })}
            selection={selection} onSelection={setSelection} onBulkAbsent={() => setBulk(true)} onClearFilters={clearFilters} filtersActive={filtersActive} />
        </TabsContent>
        <TabsContent value="month">
          <MonthView month={month} today={today} people={people} byUser={monthIdx} loading={monthQ.isLoading || staff.isLoading} error={monthQ.error ?? staff.error} onRetry={() => { void monthQ.refetch(); staff.refetch(); }}
            query={qText} canOpen onOpen={openCell} onClearFilters={clearFilters} filtersActive={filtersActive} />
        </TabsContent>
      </Tabs>

      <DayDrawer person={drawerPerson} date={drawerDate} day={drawerPerson ? dayOf(drawerPerson.id, drawerDate) : undefined} today={today} canEdit={canEdit} canRoute={canRoute}
        onEdit={() => drawerPerson && setEdit({ id: drawerPerson.id, date: drawerDate })} onAbsent={() => drawerPerson && setEdit({ id: drawerPerson.id, date: drawerDate, mode: 'status', status: 'absent' })} onClose={closeDrawer} />
      {editPerson && edit ? <EditDialog key={`${edit.id}-${edit.date}-${edit.mode ?? ''}`} person={editPerson} date={edit.date} day={dayOf(edit.id, edit.date)} mode={edit.mode} status={edit.status} onClose={() => setEdit(null)} /> : null}
      {bulk && selection.size ? <BulkAbsentDialog people={people.filter((p) => selection.has(p.id))} byUser={dayMap} date={date} today={today} onClose={() => setBulk(false)} onDone={() => setSelection(new Set())} /> : null}
    </>
  );
}
