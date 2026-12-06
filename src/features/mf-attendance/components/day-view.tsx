'use client';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { CalendarHeart, CircleDashed, ClockAlert, Coffee, Eye, PencilLine, TriangleAlert, UserCheck, UserX, Users } from 'lucide-react';
import { cn } from '@/shared/lib/cn';
import { useUi } from '@/shared/lib/ui-store';
import { formatDuration, formatNumber, formatTime } from '@/shared/lib/format';
import { Button } from '@/shared/ui/button';
import { DataTable, type Column } from '@/shared/ui/data-table';
import { EmptyState } from '@/shared/ui/feedback';
import { Avatar, FilterChip } from '@/shared/ui/primitives';
import { countDay, FILTERS, isAbsentAlready, filterCount, LIST_FLAGS, dayFlags, firstIn, lastOut, matchesFilter, matchesQuery, rowOf, sortRows, workedMin, type Person, type RawDay, type Row, type StatusFilter } from '../model/attendance';
import { KpiStrip, type Kpi } from './kpi-strip';
import { FlagBadge, OverrideBadge, StatusPill } from './status';

const dash = <span className="text-fg-tertiary">—</span>;

/** One day of every field staff member: summary, status chips and the table (cards on a phone). */
export function DayView({ date, today, people, byUser, loading, error, onRetry, query, filter, onFilter, canEdit, openId, onOpen, onEdit, onAbsent, selection, onSelection, onBulkAbsent, onClearFilters, filtersActive }: {
  date: string; today: string; people: Person[]; byUser: Map<string, RawDay>; loading: boolean; error: unknown; onRetry: () => void;
  query: string; filter: StatusFilter; onFilter: (f: StatusFilter) => void; canEdit: boolean;
  openId: string; onOpen: (id: string) => void; onEdit: (id: string) => void; onAbsent: (id: string) => void;
  selection: Set<string>; onSelection: (s: Set<string>) => void; onBulkAbsent: () => void; onClearFilters: () => void; filtersActive: boolean;
}) {
  const { t } = useTranslation('mf-attendance');
  useUi((s) => s.locale);
  useUi((s) => s.bnDigits);
  const all = useMemo(() => sortRows(people.map((p) => rowOf(p, byUser.get(p.id), date === today))), [people, byUser, date, today]);
  const counts = countDay(all);
  const rows = useMemo(() => all.filter((r) => matchesFilter(r, filter) && matchesQuery(r, query)), [all, filter, query]);

  const kpis: Kpi[] = [
    { id: 'present', icon: UserCheck, label: t('kpi.present'), value: formatNumber(counts.worked), sub: t('kpi.of', { n: formatNumber(counts.worked), total: formatNumber(counts.total) }), tone: 'success', hot: counts.worked > 0 },
    { id: 'late', icon: ClockAlert, label: t('kpi.late'), value: formatNumber(counts.late), tone: 'warning', hot: counts.late > 0 },
    { id: 'absent', icon: UserX, label: t('kpi.absent'), value: formatNumber(counts.absent), tone: 'danger', hot: counts.absent > 0 },
    { id: 'leave', icon: CalendarHeart, label: t('kpi.leave'), value: formatNumber(counts.leave), tone: 'info', hot: counts.leave > 0 },
    { id: 'break', icon: Coffee, label: t('kpi.onBreak'), value: date === today ? formatNumber(counts.onBreak) : '—', tone: 'info', hot: counts.onBreak > 0 },
    { id: 'notStarted', icon: CircleDashed, label: t('kpi.notStarted'), value: formatNumber(counts.notStarted), tone: 'pending', hot: counts.notStarted > 0 },
  ];

  const columns: Column<Row>[] = [
    { id: 'staff', header: t('cols.user'), priority: 1, mobile: 'title', hideable: false, cell: (r) => (
      <div className="flex min-w-0 items-center gap-2.5">
        <Avatar name={r.name} className="hidden shrink-0 sm:grid" />
        <div className="min-w-0">
          <span className="block max-w-[220px] truncate font-medium text-fg">{r.name}</span>
          <span className="block font-mono text-xs text-fg-tertiary">{r.code}</span>
        </div>
      </div>
    ) },
    { id: 'branch', header: t('cols.branch'), priority: 3, mobile: 'subtitle', cell: (r) => <span className="text-fg-secondary">{r.branchName || dash}</span> },
    { id: 'status', header: t('cols.status'), priority: 1, mobile: 'badges', hideable: false, cell: (r) => {
      const flags = dayFlags(r.day).filter((f) => LIST_FLAGS.includes(f));
      return (
        <span className="inline-flex flex-wrap items-center gap-1.5">
          <StatusPill status={r.status} live={r.live} />
          {r.day?.override ? <OverrideBadge reason={r.day.override.reason} /> : null}
          {flags.map((f) => <FlagBadge key={f} flag={f} />)}
        </span>
      );
    } },
    { id: 'in', header: t('cols.in'), priority: 1, mobile: 'meta', cell: (r) => (firstIn(r.day) ? <span className="tabular">{formatTime(firstIn(r.day)!)}</span> : dash) },
    { id: 'out', header: t('cols.out'), priority: 2, mobile: 'meta', cell: (r) => (lastOut(r.day) ? <span className="tabular">{formatTime(lastOut(r.day)!)}</span> : dash) },
    { id: 'late', header: t('cols.late'), priority: 2, align: 'end', mobile: 'amount', cell: (r) => ((r.day?.lateMin ?? 0) > 0 ? <span className="tabular font-medium text-warning">{formatDuration(r.day!.lateMin!)}</span> : dash) },
    { id: 'break', header: t('cols.break'), priority: 3, align: 'end', cell: (r) => ((r.day?.breakMin ?? 0) > 0 ? <span className={cn('tabular', (r.day?.overBreakMin ?? 0) > 0 && 'font-medium text-danger')}>{formatDuration(r.day!.breakMin!)}</span> : dash) },
    { id: 'worked', header: t('cols.worked'), priority: 3, align: 'end', cell: (r) => { const w = workedMin(r.day); return w != null ? <span className="tabular">{formatDuration(w)}</span> : dash; } },
    { id: 'act', header: t('cols.action'), priority: 2, align: 'end', hideable: false, cell: (r) => (
      <span className="inline-flex justify-end gap-1 print:hidden">
        <Button size="sm" variant="ghost" onClick={(e) => (e.stopPropagation(), onOpen(r.id))} aria-label={t('openFor', { name: r.name })}><Eye className="size-3.5" aria-hidden />{t('details')}</Button>
        {canEdit ? <Button size="sm" variant="ghost" onClick={(e) => (e.stopPropagation(), onEdit(r.id))} aria-label={t('correctFor', { name: r.name })} data-testid="att-correct"><PencilLine className="size-3.5" aria-hidden />{t('correct')}</Button> : null}
        {canEdit && !isAbsentAlready(r.day) ? <Button size="sm" variant="ghost" className="text-danger hover:bg-danger-bg hover:text-danger" onClick={(e) => (e.stopPropagation(), onAbsent(r.id))} aria-label={t('markAbsentFor', { name: r.name })} data-testid="att-absent"><TriangleAlert className="size-3.5" aria-hidden />{t('markAbsent')}</Button> : null}
      </span>
    ) },
  ];

  return (
    <>
      <KpiStrip items={kpis} label={t('kpi.label')} loading={loading} />
      <div className="mb-3 flex flex-wrap gap-2 print:hidden" role="group" aria-label={t('filter.label')}>
        {FILTERS.filter((f) => f === 'all' || f === filter || filterCount(all, f) > 0 || ['present', 'late', 'absent'].includes(f)).map((f) => (
          <FilterChip key={f} selected={filter === f} onClick={() => onFilter(f)} count={loading || f === 'all' ? undefined : formatNumber(filterCount(all, f))}>{t(`filter.${f}`)}</FilterChip>
        ))}
      </div>
      <DataTable
        tableId="mf-attendance-day"
        caption={t('tabs.day')}
        columns={columns}
        rows={loading ? undefined : rows}
        rowKey={(r) => r.id}
        selectable={canEdit}
        selection={selection}
        onSelectionChange={onSelection}
        bulkBar={<Button size="sm" variant="destructive" onClick={onBulkAbsent} data-testid="att-bulk-absent"><TriangleAlert className="size-3.5" aria-hidden />{t('bulk.action')}</Button>}
        activeRowKey={openId || null}
        onRowClick={(r) => onOpen(r.id)}
        loading={loading}
        error={error}
        onRetry={onRetry}
        empty={filtersActive || people.length ? (
          <EmptyState icon={Users} title={t('emptyFilter')} action={<Button size="sm" onClick={onClearFilters}>{t('clearFilters')}</Button>} />
        ) : <EmptyState icon={Users} title={t('emptyStaff')} />}
      />
    </>
  );
}
