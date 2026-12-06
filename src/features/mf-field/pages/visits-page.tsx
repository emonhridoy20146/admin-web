'use client';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { ArrowRight, BadgeCheck, Camera, Download, ExternalLink, Footprints, MapPinOff, TriangleAlert, Users } from 'lucide-react';
import { useUi } from '@/shared/lib/ui-store';
import { formatDateTime, formatDate, formatNumber, formatTime, pickText, formatDuration } from '@/shared/lib/format';
import { todayDhaka } from '@/shared/lib/time';
import { useUrlState } from '@/shared/lib/url-state';
import { PAST_PRESETS } from '@/shared/lib/date-range';
import { MfPage } from '@/features/mf-session';
import { PageHeader, DescList } from '@/shared/ui/page';
import { DataTable, useCursorPager, type Column } from '@/shared/ui/data-table';
import { EmptyState } from '@/shared/ui/feedback';
import { Badge } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';
import { DateRangeFilter, useDateRange } from '@/shared/ui/date-range-filter';
import { Drawer } from '@/shared/ui/overlay';
import { FilterChip } from '@/shared/ui/primitives';
import { fetchAllVisits, useVisits, useVisitSummary, type MfVisitRow } from '../api/hooks';
import { BranchFilter, StaffFilter } from '../components/mf-filters';
import { StatStrip, StatTile } from '../components/stat-tile';
import { downloadCsv } from '../lib/csv';
import { FLAG_LOOK, OUTCOME_LOOK, lookOfOutcome } from '../lib/look';

export function VisitsPage() {
  return <MfPage permission="mf.visit.view" flag="mf.module.visits"><Inner /></MfPage>;
}

const OUTCOMES = Object.keys(OUTCOME_LOOK);
const osm = (lat: number, lng: number) => `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=18/${lat}/${lng}`;

export function OutcomeBadge({ outcome }: { outcome: string }) {
  const { t } = useTranslation('mf-field');
  const look = lookOfOutcome(outcome);
  return <Badge tone={look.tone} icon={look.icon} testId={`visit-outcome-${outcome}`}>{t(`outcome.${outcome}`, { defaultValue: outcome })}</Badge>;
}

function Flags({ flags }: { flags?: string[] }) {
  const { t } = useTranslation('mf-field');
  if (!flags?.length) return <span className="text-fg-tertiary">—</span>;
  return <span className="inline-flex flex-wrap gap-1">{flags.map((f) => <Badge key={f} tone={FLAG_LOOK[f]?.tone ?? 'warning'} icon={FLAG_LOOK[f]?.icon ?? TriangleAlert}>{t(`flag.${f}`, { defaultValue: f })}</Badge>)}</span>;
}

function Inner() {
  const { t } = useTranslation('mf-field');
  const locale = useUi((s) => s.locale);
  useUi((s) => s.bnDigits);
  const url = useUrlState();
  const range = useDateRange({ presets: PAST_PRESETS, fallback: 'today', reset: ['cursor'] });
  const branch = url.get('branch');
  const staff = url.get('staff');
  const outcome = url.get('outcome');
  const flag = url.get('flag');
  const base = useMemo(() => ({ from: range.from || undefined, to: range.to || undefined, branchId: branch || undefined, userId: staff || undefined, flag: flag || undefined }), [range.from, range.to, branch, staff, flag]);
  const sum = useVisitSummary(base);
  const s = sum.data;
  const cursor = url.get('cursor');
  const [limit, setLimit] = useState(25);
  const pager = useCursorPager(cursor, (c) => url.set({ cursor: c }));
  const q = useVisits({ ...base, outcome: outcome || undefined, cursor: cursor || undefined, limit });
  const [open, setOpen] = useState<MfVisitRow | null>(null);
  const [exporting, setExporting] = useState(false);
  const go = (patch: Record<string, string | null>) => { pager.reset(); url.set({ cursor: null, ...patch }); };
  useEffect(() => { if (!q.data?.items.length) setOpen(null); }, [q.data]);

  const exportCsv = async () => {
    setExporting(true);
    try {
      const rows = await fetchAllVisits({ ...base, outcome: outcome || undefined });
      if (!rows.length) return void toast(t('export.empty'));
      downloadCsv(`visits-${todayDhaka()}.csv`, ['when', 'member', 'staff', 'outcome', 'place', 'notes', 'flags'].map((k) => t(`visits.cols.${k}`)), rows.map((v) => [
        formatDateTime(v.checkInAt), `${pickText(v.customer?.name)} ${v.customer?.code ?? ''}`.trim(), pickText(v.user.name), t(`outcome.${v.outcome}`, { defaultValue: v.outcome }),
        v.distanceToPinM != null ? t('visits.place.away', { m: Math.round(v.distanceToPinM) }) : '', v.note ?? '', (v.flags ?? []).map((f) => t(`flag.${f}`, { defaultValue: f })).join(' | '),
      ]));
      toast.success(t('export.done', { n: formatNumber(rows.length) }));
    } finally { setExporting(false); }
  };

  const place = (v: MfVisitRow) => {
    if (!v.geo || (v.geo.lat === 0 && v.geo.lng === 0)) return <span className="inline-flex items-center gap-1 text-fg-tertiary"><MapPinOff className="size-3.5" aria-hidden />{t('visits.place.noGeo')}</span>;
    const d = v.distanceToPinM;
    return (
      <a href={osm(v.geo.lat, v.geo.lng)} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()} className="inline-flex items-center gap-1 text-primary hover:underline" aria-label={`${t('visits.place.map')}: ${pickText(v.customer?.name, locale)}`}>
        <span className={d != null && d > 300 ? 'font-medium text-warning' : ''}>{d == null ? t('visits.place.noPin') : t('visits.place.away', { m: formatNumber(Math.round(d)) })}</span>
        <ExternalLink className="size-3.5" aria-hidden />
      </a>
    );
  };

  const columns: Column<MfVisitRow>[] = [
    { id: 'when', header: t('visits.cols.when'), priority: 1, mobile: 'meta', cell: (v) => <span className="inline-flex flex-col"><span className="tabular">{formatTime(v.checkInAt)}</span><span className="text-xs text-fg-tertiary">{formatDate(v.checkInAt, { withYear: false })}</span></span> },
    {
      id: 'member', header: t('visits.cols.member'), priority: 1, mobile: 'title',
      cell: (v) => <span className="block min-w-0 text-start"><span className="block max-w-[220px] truncate font-medium text-fg" lang={locale}>{pickText(v.customer?.name, locale)}</span><span className="block font-mono text-xs text-fg-tertiary">{v.customer?.code}</span></span>,
    },
    { id: 'staff', header: t('visits.cols.staff'), priority: 2, mobile: 'meta', cell: (v) => pickText(v.user.name, locale) },
    { id: 'outcome', header: t('visits.cols.outcome'), priority: 1, mobile: 'badges', cell: (v) => <span className="inline-flex flex-wrap items-center gap-1"><OutcomeBadge outcome={v.outcome} />{(v.flags ?? []).length > 0 && <span className="sm:hidden"><Flags flags={v.flags} /></span>}</span> },
    { id: 'place', header: t('visits.cols.place'), priority: 2, cell: place },
    { id: 'notes', header: t('visits.cols.notes'), priority: 3, mobile: 'subtitle', cell: (v) => (v.note ? <span className="block max-w-[260px] truncate text-fg-secondary" title={v.note} lang={/[ঀ-৿]/.test(v.note) ? 'bn' : 'en'}>{v.note}</span> : <span className="text-fg-tertiary">—</span>) },
    { id: 'flags', header: t('visits.cols.flags'), priority: 3, cell: (v) => <Flags flags={v.flags} /> },
    { id: 'photos', header: t('visits.cols.photos'), priority: 4, align: 'end', cell: (v) => ((v.photos?.length ?? 0) ? <span className="inline-flex items-center gap-1 text-fg-secondary"><Camera className="size-3.5" aria-hidden />{formatNumber(v.photos!.length)}</span> : <span className="text-fg-tertiary">—</span>) },
  ];

  const outcomeChips = OUTCOMES.filter((o) => (s?.byOutcome[o] ?? 0) > 0 || outcome === o);
  return (
    <>
      <PageHeader title={t('visits.title')} actions={<Button variant="secondary" loading={exporting} onClick={exportCsv} data-testid="visits-export"><Download className="size-4" aria-hidden />{exporting ? t('export.busy') : t('export.csv')}</Button>}>
        <span>{t('visits.subtitle')}</span>
      </PageHeader>

      <StatStrip label={t('visits.title')}>
        <StatTile testId="kpi-visits" label={t('visits.kpi.total')} icon={Footprints} loading={!s} value={s ? formatNumber(s.total) : ''} hint={s ? `${formatNumber(s.staff)} ${t('visits.kpi.staff')} · ${formatNumber(s.members)} ${t('visits.kpi.members')}` : undefined} />
        <StatTile testId="kpi-paid" label={t('visits.kpi.paid')} icon={BadgeCheck} tone="success" loading={!s} value={s ? formatNumber(s.byOutcome.paid ?? 0) : ''} onClick={() => go({ outcome: outcome === 'paid' ? null : 'paid' })} active={outcome === 'paid'} />
        <StatTile testId="kpi-far" label={t('flag.far_from_pin')} icon={TriangleAlert} tone={s && s.farFromPin > 0 ? 'warning' : 'default'} loading={!s} value={s ? formatNumber(s.farFromPin) : ''} onClick={() => go({ flag: flag === 'far_from_pin' ? null : 'far_from_pin' })} active={flag === 'far_from_pin'} />
        <StatTile testId="kpi-noloc" label={t('flag.no_location')} icon={MapPinOff} tone={s && s.noLocation > 0 ? 'warning' : 'default'} loading={!s} value={s ? formatNumber(s.noLocation) : ''} onClick={() => go({ flag: flag === 'no_location' ? null : 'no_location' })} active={flag === 'no_location'} />
      </StatStrip>

      <div className="mb-3 flex flex-wrap items-center gap-2">
        <DateRangeFilter value={range} onChange={(c, r) => (pager.reset(), range.set(c, r))} label={t('visits.cols.when')} />
        <BranchFilter value={branch} onChange={(id) => go({ branch: id, staff: null })} />
        <StaffFilter value={staff} branchId={branch} onChange={(id) => go({ staff: id })} />
      </div>
      <div className="mb-4 flex gap-2 overflow-x-auto pb-1" role="group" aria-label={t('visits.chips.label')}>
        <FilterChip selected={!outcome} onClick={() => go({ outcome: null })} count={s ? formatNumber(s.total) : undefined}>{t('visits.chips.all')}</FilterChip>
        {outcomeChips.map((o) => <FilterChip key={o} selected={outcome === o} onClick={() => go({ outcome: outcome === o ? null : o })} count={s ? formatNumber(s.byOutcome[o] ?? 0) : undefined}>{t(`outcome.${o}`, { defaultValue: o })}</FilterChip>)}
        {flag && <FilterChip selected onClick={() => go({ flag: null })}>{t(`flag.${flag}`, { defaultValue: flag })}</FilterChip>}
      </div>

      <DataTable
        tableId="mf-visits"
        caption={t('visits.title')}
        columns={columns}
        rows={q.data?.items}
        rowKey={(v) => v.id}
        loading={q.isLoading}
        error={q.error}
        onRetry={() => q.refetch()}
        onRowClick={(v) => setOpen(v)}
        activeRowKey={open?.id ?? null}
        empty={<EmptyState icon={Footprints} title={t('visits.empty')} body={t('visits.emptyBody')} />}
        pager={{ page: pager.page, hasPrev: pager.hasPrev, hasNext: !!q.data?.nextCursor, onPrev: pager.prev, onNext: () => pager.next(q.data?.nextCursor), pageSize: limit, onPageSize: (n) => (pager.reset(), setLimit(n)) }}
      />

      <Drawer
        open={!!open}
        onOpenChange={(o) => !o && setOpen(null)}
        title={open ? <span lang={locale}>{pickText(open.customer?.name, locale)}</span> : ''}
        subtitle={open?.customer?.code}
        headerExtra={open ? <OutcomeBadge outcome={open.outcome} /> : undefined}
        footer={open ? <Link href={`/mf/customers/view/?id=${open.customerId}`} className="ms-auto inline-flex h-10 items-center gap-1.5 rounded-sm px-3 text-sm font-medium text-primary hover:bg-surface-hover">{t('visits.drawer.openMember')}<ArrowRight className="size-4 rtl:rotate-180" aria-hidden /></Link> : undefined}
      >
        {open && (
          <div className="space-y-5">
            <DescList items={[
              { label: t('visits.cols.when'), value: formatDateTime(open.checkInAt) },
              { label: t('visits.cols.staff'), value: <span className="inline-flex items-center gap-1.5"><Users className="size-4 text-fg-tertiary" aria-hidden />{pickText(open.user.name, locale)}</span> },
              { label: t('visits.drawer.checkedOut'), value: open.checkOutAt ? formatDateTime(open.checkOutAt) : '—' },
              { label: t('visits.drawer.duration'), value: open.checkOutAt ? formatDuration(Math.max(1, Math.round((Date.parse(open.checkOutAt) - Date.parse(open.checkInAt)) / 60_000))) : '—' },
              { label: t('visits.cols.place'), value: place(open) },
              { label: t('visits.cols.flags'), value: <Flags flags={open.flags} />, full: true },
              { label: t('visits.cols.photos'), value: formatNumber(open.photos?.length ?? 0) },
            ]} />
            <section>
              <h3 className="mb-1 text-sm font-semibold text-fg-secondary">{t('visits.cols.notes')}</h3>
              {open.note ? <p className="text-base text-fg" lang={/[ঀ-৿]/.test(open.note) ? 'bn' : 'en'}>{open.note}</p> : <p className="text-sm text-fg-tertiary">{t('visits.drawer.noNote')}</p>}
            </section>
          </div>
        )}
      </Drawer>
    </>
  );
}
