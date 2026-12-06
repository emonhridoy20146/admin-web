'use client';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { CheckCircle2, TriangleAlert, Users } from 'lucide-react';
import { useUi } from '@/shared/lib/ui-store';
import { formatDate, formatDateTime, formatNumber, formatPercent, formatTime, pickText } from '@/shared/lib/format';
import { useUrlState } from '@/shared/lib/url-state';
import { Section } from '@/shared/ui/page';
import { DataTable, type Column } from '@/shared/ui/data-table';
import { EmptyState } from '@/shared/ui/feedback';
import { MoneyText } from '@/shared/ui/money';
import { Avatar } from '@/shared/ui/primitives';
import { aggregateByDay, aggregateByStaff, type DayAgg, type Row, type StaffAgg } from '../model/collections';
import type { ReportItem } from '../api/hooks';

/** A staff row; `partial` rows come from the server report (count and total only) when the period is larger than the page cap. */
export type StaffRow = StaffAgg & { partial?: boolean };
export type DayRow = DayAgg & { partial?: boolean };

export function staffFromReport(items: ReportItem[]): StaffRow[] {
  const total = items.reduce((s, i) => s + i.totalPoisha, 0);
  return items.map((i) => ({ id: i.key, name: i.name, count: i.count, totalPoisha: i.totalPoisha, cashPoisha: 0, otherPoisha: 0, first: null, last: null, avgPoisha: i.count ? Math.round(i.totalPoisha / i.count) : 0, share: total ? i.totalPoisha / total : 0, partial: true })).sort((a, b) => b.totalPoisha - a.totalPoisha);
}
export function daysFromReport(items: ReportItem[]): DayRow[] {
  return items.map((i) => ({ date: i.key, count: i.count, totalPoisha: i.totalPoisha, cashPoisha: 0, otherPoisha: 0, staff: 0, partial: true })).sort((a, b) => (a.date < b.date ? 1 : -1));
}
export const staffRowsOf = (rows: Row[]): StaffRow[] => aggregateByStaff(rows);
export const dayRowsOf = (rows: Row[]): DayRow[] => aggregateByDay(rows);

const SORTS = { total: (a: StaffRow) => a.totalPoisha, count: (a: StaffRow) => a.count, avg: (a: StaffRow) => a.avgPoisha, cash: (a: StaffRow) => a.cashPoisha, other: (a: StaffRow) => a.otherPoisha, last: (a: StaffRow) => a.last ?? '' } as const;
type SortKey = keyof typeof SORTS;

/** "By staff": every collector with receipts, total, share, cash vs other, first/last receipt, average; then the by-day breakdown. */
export function StaffView({ staff, days, loading, error, onRetry, listTotal, limited, multiDay, onPickStaff, onPickDay, currentStaffId }: {
  staff: StaffRow[]; days: DayRow[]; loading: boolean; error?: unknown; onRetry: () => void;
  /** the list's official total (server), the staff total must equal it */
  listTotal: number | undefined; limited: boolean; multiDay: boolean;
  onPickStaff: (id: string) => void; onPickDay: (date: string) => void; currentStaffId: string;
}) {
  const { t } = useTranslation('mf-collections');
  const locale = useUi((s) => s.locale);
  useUi((s) => s.bnDigits);
  const url = useUrlState();
  const sort = url.get('ssort') || '-total';
  const key = (sort.replace('-', '') in SORTS ? sort.replace('-', '') : 'total') as SortKey;
  const desc = sort.startsWith('-') || !sort;
  const sorted = useMemo(() => {
    const f = SORTS[key];
    return [...staff].sort((a, b) => { const x = f(a), y = f(b); const c = x < y ? -1 : x > y ? 1 : 0; return (desc ? -c : c) || a.id.localeCompare(b.id); });
  }, [staff, key, desc]);
  const total = staff.reduce((s, r) => s + r.totalPoisha, 0);
  const receipts = staff.reduce((s, r) => s + r.count, 0);
  const matches = listTotal != null && listTotal === total;
  const when = (iso: string | null) => (iso ? (multiDay ? formatDateTime(iso) : formatTime(iso)) : '—');
  const nameOf = (r: StaffRow) => pickText(r.name, locale) || '—';

  const staffCols: Column<StaffRow>[] = [
    {
      id: 'staff', header: t('cols.staff'), priority: 1, mobile: 'title', hideable: false, sortKey: undefined,
      cell: (r) => (
        <button type="button" onClick={() => onPickStaff(r.id)} aria-label={t('staff.open', { name: nameOf(r) })} className="-my-2 flex min-h-11 items-center gap-2 rounded-sm text-start font-medium hover:text-primary" lang={locale}>
          <Avatar name={nameOf(r)} />
          <span className="min-w-0"><span className="block max-w-[200px] truncate">{nameOf(r)}</span>{r.employeeCode ? <span className="block font-mono text-xs font-normal text-fg-tertiary">{r.employeeCode}</span> : null}</span>
        </button>
      ),
    },
    { id: 'total', header: t('cols.total'), align: 'end', priority: 1, mobile: 'amount', sortKey: 'total', cell: (r) => <MoneyText poisha={r.totalPoisha} className="font-semibold" /> },
    { id: 'count', header: t('cols.receipts'), align: 'end', priority: 1, mobile: 'meta', sortKey: 'count', cell: (r) => <span className="tabular">{formatNumber(r.count)}</span> },
    {
      id: 'share', header: t('cols.share'), priority: 1, mobile: 'badges', width: '170px',
      cell: (r) => (
        <span className="flex items-center gap-2">
          <span className="h-2 w-24 overflow-hidden rounded-full bg-surface-hover" aria-hidden><span className="block h-full rounded-full bg-primary" style={{ width: `${Math.max(2, r.share * 100)}%` }} /></span>
          <span className="tabular text-xs text-fg-secondary" title={t('staff.share', { p: formatPercent(r.share) })}>{formatPercent(r.share)}</span>
        </span>
      ),
    },
    { id: 'cash', header: t('cols.cash'), align: 'end', priority: 2, mobile: 'meta', sortKey: 'cash', cell: (r) => (r.partial ? '—' : <MoneyText poisha={r.cashPoisha} />) },
    { id: 'other', header: t('cols.other'), align: 'end', priority: 2, sortKey: 'other', cell: (r) => (r.partial ? '—' : <MoneyText poisha={r.otherPoisha} />) },
    { id: 'first', header: t('cols.first'), priority: 3, cell: (r) => <span className="tabular">{when(r.first)}</span> },
    { id: 'last', header: t('cols.last'), priority: 3, sortKey: 'last', cell: (r) => <span className="tabular">{when(r.last)}</span> },
    { id: 'avg', header: t('cols.avg'), align: 'end', priority: 2, mobile: 'meta', sortKey: 'avg', cell: (r) => <MoneyText poisha={r.avgPoisha} /> },
  ];
  const dayCols: Column<DayRow>[] = [
    {
      id: 'date', header: t('cols.date'), priority: 1, mobile: 'title',
      cell: (d) => <button type="button" onClick={() => onPickDay(d.date)} aria-label={t('staff.openDay', { date: formatDate(d.date, { withYear: true }) })} className="-my-2 min-h-11 rounded-sm text-start font-medium hover:text-primary">{formatDate(d.date, { withYear: true })}</button>,
    },
    { id: 'total', header: t('cols.total'), align: 'end', priority: 1, mobile: 'amount', cell: (d) => <MoneyText poisha={d.totalPoisha} className="font-semibold" /> },
    { id: 'count', header: t('cols.receipts'), align: 'end', priority: 1, mobile: 'meta', cell: (d) => <span className="tabular">{formatNumber(d.count)}</span> },
    { id: 'staff', header: t('cols.staffCount'), align: 'end', priority: 2, mobile: 'meta', cell: (d) => (d.partial ? '—' : <span className="tabular">{formatNumber(d.staff)}</span>) },
    { id: 'cash', header: t('cols.cash'), align: 'end', priority: 2, cell: (d) => (d.partial ? '—' : <MoneyText poisha={d.cashPoisha} />) },
    { id: 'other', header: t('cols.other'), align: 'end', priority: 2, cell: (d) => (d.partial ? '—' : <MoneyText poisha={d.otherPoisha} />) },
  ];

  return (
    <div className="space-y-6" data-testid="staff-view">
      {limited && (
        <div role="status" className="flex items-start gap-2 rounded-md border border-warning/30 bg-warning-bg px-4 py-3 text-sm text-fg">
          <TriangleAlert className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden />
          {t('staff.limited')}
        </div>
      )}
      <Section title={t('staff.title')}>
        <p className="-mt-2 text-sm text-fg-tertiary">{t('staff.hint')}</p>
        <div>
            <DataTable
              tableId="mf-collections-staff"
              caption={t('staff.title')}
              columns={staffCols}
              rows={loading ? undefined : sorted}
              rowKey={(r) => r.id}
              loading={loading}
              error={error}
              onRetry={onRetry}
              sort={`${desc ? '-' : ''}${key}`}
              onSortChange={(s) => url.set({ ssort: s === '-total' ? null : s })}
              onRowClick={(r) => onPickStaff(r.id)}
              activeRowKey={currentStaffId || null}
              empty={<EmptyState icon={Users} title={t('staff.empty')} />}
            />
          </div>
          {!loading && staff.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 rounded-md border border-line bg-surface-subtle px-4 py-3 text-sm" data-testid="staff-total">
              <span className="font-semibold">{t('staff.totalRow')}</span>
              <span className="flex flex-wrap items-center gap-x-4 gap-y-1">
                <span className="text-fg-secondary">{t('cols.receipts')}: <span className="tabular font-medium text-fg">{formatNumber(receipts)}</span></span>
                <MoneyText poisha={total} className="text-base font-semibold" />
                {listTotal != null && !limited && (
                  <span className={matches ? 'inline-flex items-center gap-1 text-success' : 'inline-flex items-center gap-1 text-danger'}>
                    {matches ? <CheckCircle2 className="size-4" aria-hidden /> : <TriangleAlert className="size-4" aria-hidden />}
                    {matches ? t('staff.matches') : t('staff.mismatch')}
                  </span>
                )}
              </span>
            </div>
          )}
      </Section>
      <Section title={t('staff.byDay')}>
        <p className="-mt-2 text-sm text-fg-tertiary">{t('staff.byDayHint')}</p>
          <DataTable
            tableId="mf-collections-days"
            caption={t('staff.byDay')}
            columns={dayCols}
            rows={loading ? undefined : days}
            rowKey={(d) => d.date}
            loading={loading}
            onRowClick={(d) => onPickDay(d.date)}
            empty={<EmptyState icon={Users} title={t('staff.empty')} />}
          />
      </Section>
    </div>
  );
}
