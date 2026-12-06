'use client';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useTranslation } from 'react-i18next';
import { ChevronLeft, ChevronRight, Loader2 } from 'lucide-react';
import { useMfCan, useMfSession } from '@/shared/auth/mf-session';
import { formatDate, formatDateTime, formatMonth, formatNumber, pickText } from '@/shared/lib/format';
import { PAST_PRESETS, type RangePreset } from '@/shared/lib/date-range';
import { todayDhaka } from '@/shared/lib/time';
import { useUi } from '@/shared/lib/ui-store';
import { useUrlState } from '@/shared/lib/url-state';
import { Button } from '@/shared/ui/button';
import { DateRangeFilter, rangeLabel, useDateRange } from '@/shared/ui/date-range-filter';
import { ErrorBanner } from '@/shared/ui/feedback';
import { Select } from '@/shared/ui/form';
import { PageHeader } from '@/shared/ui/page';
import { FilterChip } from '@/shared/ui/primitives';
import { groupOf, useRawReport, useReportStaff, type Params } from '../api/report-data';
import { safeName } from '../model/files';
import type { ExportBundle } from '../model/export';
import { buildArrears, buildAttendance, buildCollections, buildMaturity, buildPortfolio, buildPromises, buildStaff, DEFAULT_PAY, PAY_STATES, type ArrearsRaw, type AttendanceRaw, type CollectionsRaw, type Ctx, type MaturityRaw, type PortfolioRaw, type PromisesRaw, type ReportDef, type StaffPerfRaw } from '../model/reports';
import type { ReportData } from '../model/table';
import { DownloadMenu } from './download-menu';
import { PrintSheet } from './print-sheet';
import { KpiRow, SectionView, useColLabel } from './report-parts';

const ISO_MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;
const monthOf = (d: string) => d.slice(0, 7);
const shiftMonth = (m: string, by: number) => { const d = new Date(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5, 7)) - 1 + by, 1)); return d.toISOString().slice(0, 7); };

const PRESETS: Record<'range' | 'maturity', { presets: RangePreset[]; fallback: RangePreset }> = {
  range: { presets: PAST_PRESETS, fallback: 'month' },
  maturity: { presets: ['today', 'next7', 'next15', '7d', '30d', 'month', 'lastMonth'], fallback: 'next15' },
};

export function ReportView({ def }: { def: ReportDef }) {
  const { t, i18n } = useTranslation('mf-reports');
  const locale = useUi((s) => s.locale);
  useUi((s) => s.bnDigits);
  const url = useUrlState();
  const me = useMfSession((s) => s.me);
  const canExport = useMfCan('mf.report.export');
  const today = todayDhaka();
  const label = useColLabel();

  // everything the person chose lives in the address, so a link shows the same report
  const p = PRESETS[def.period === 'maturity' ? 'maturity' : 'range'];
  const range = useDateRange({ presets: p.presets, fallback: def.id === 'portfolio' ? '30d' : p.fallback });
  const month = ISO_MONTH.test(url.get('month')) && url.get('month') <= monthOf(today) ? url.get('month') : monthOf(today);
  const branches = me?.branches ?? [];
  // not `branch`: the shell's Howlader branch switcher owns that key and drops what it does not know
  const branch = branches.some((b) => b.id === url.get('branchId')) ? url.get('branchId') : '';
  const staffId = url.get('staff');
  const pay = url.getList('pay').filter((x): x is (typeof PAY_STATES)[number] => (PAY_STATES as readonly string[]).includes(x));
  const payList = pay.length ? pay : DEFAULT_PAY;
  const [pageNo, setPageNo] = useState<Record<string, number>>({});
  const [size, setSize] = useState(50);
  const payKey = url.get('pay');
  useEffect(() => setPageNo({}), [def.id, range.from, range.to, month, branch, staffId, payKey]);

  const params: Params = useMemo(() => ({ from: range.from, to: range.to, month, branch, staff: staffId, pay: payList, today }), [range.from, range.to, month, branch, staffId, payList.join(','), today]); // eslint-disable-line react-hooks/exhaustive-deps
  const raw = useRawReport(def.id, params);
  const staff = useReportStaff();
  const staffOptions = staff.list.filter((u) => !branch || (u.branchIds ?? []).includes(branch));
  const staffName = (id: string) => { const u = staff.list.find((x) => x.id === id); return (u ? pickText(u.name, locale) : '') || id; };
  const branchName = (id: string | undefined) => { const b = branches.find((x) => x.id === id); return b ? pickText(b.name, locale) || b.code : id ?? ''; };

  const title = t(`rep.r.${def.id}.title`);
  const data: ReportData | null = useMemo(() => {
    if (!raw.data) return null;
    const ctx: Ctx = { t: (k, v) => t(k, v) as string, name: (n) => pickText(n, locale), branchName, staffId, today };
    const g = groupOf(def.id);
    if (g) return buildCollections(g, raw.data as CollectionsRaw, ctx);
    switch (def.id) {
      case 'portfolio': return buildPortfolio(raw.data as PortfolioRaw, ctx);
      case 'arrears': return buildArrears(raw.data as ArrearsRaw, ctx);
      case 'maturity': return buildMaturity(raw.data as MaturityRaw, ctx);
      case 'staff': return buildStaff(raw.data as StaffPerfRaw, ctx, staffName);
      case 'promises': return buildPromises(raw.data as PromisesRaw, ctx, staffName);
      case 'attendance': return buildAttendance(raw.data as AttendanceRaw, ctx);
      default: return null;
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [raw.data, locale, i18n.language, staffId, staff.list, branches.length, today, def.id]);

  const periodText = def.period === 'month' ? formatMonth(month) : def.period === 'none' ? t('rep.f.asOfDay', { date: formatDate(today, { withYear: true }) }) : rangeLabel(range) || t('rep.f.allTime');
  const filters = [
    { label: t('rep.f.period'), value: periodText },
    ...(def.branch ? [{ label: t('rep.f.branch'), value: branch ? branchName(branch) : t('rep.f.allBranches') }] : []),
    ...(def.staff ? [{ label: t('rep.f.staff'), value: staffId ? staffName(staffId) : t('rep.f.allStaff') }] : []),
    ...(def.id === 'arrears' ? [{ label: t('rep.f.pay'), value: payList.map((s) => t(`rep.pay.${s}`)).join(', ') }] : []),
  ];
  const madeBy = me ? pickText(me.name, locale) : '';
  const sections = data?.sections ?? [];
  const noteText = (data?.notes ?? []).map((n) => t(`rep.note.${n.id}`, n.vars) as string);
  const bundle = (): ExportBundle => ({
    // plain Latin letters: every system and browser saves it as named; the Bangla is inside the file
    file: safeName(`ashar-alo-${def.id}-${def.period === 'month' ? month : def.period === 'none' ? today : `${range.from || 'start'}_${range.to || 'end'}`}${branch ? `-${branch}` : ''}`),
    org: t('rep.org'), title, filters, madeAt: formatDateTime(new Date()), madeBy, sections,
    colLabel: label, sectionTitle: (id) => t(`rep.section.${id}`), total: t('rep.total'),
    madeAtLine: t('rep.print.madeAt', { time: formatDateTime(new Date()) }), madeByLine: t('rep.print.madeBy', { name: madeBy || '—' }),
  });

  const loading = raw.isLoading || (!data && !raw.error);
  const setPay = (s: string) => url.set({ pay: (payList.includes(s as never) ? payList.filter((x) => x !== s) : [...payList, s]).join(',') || null });
  const stepMonth = (by: number) => { const n = shiftMonth(month, by); if (n <= monthOf(today)) url.set({ month: n === monthOf(today) ? null : n }); };

  return (
    <>
      <PageHeader
        className="print:hidden"
        title={title}
        crumbs={[{ label: t('reports.title'), href: '/mf/reports/' }, { label: t(`rep.group.${def.group}`) }]}
        actions={canExport ? <DownloadMenu bundle={bundle} disabled={!data || !!raw.error} /> : null}
      >
        <span>{t(`rep.r.${def.id}.desc`)}</span>
      </PageHeader>

      <div className="mb-4 flex flex-wrap items-center gap-2 print:hidden" role="group" aria-label={t('rep.filters')} data-testid="rep-filters">
        {def.period === 'range' || def.period === 'maturity' ? (
          <DateRangeFilter value={{ ...range }} onChange={range.set} label={t(def.period === 'maturity' ? 'rep.f.maturity' : 'rep.f.period')} />
        ) : null}
        {def.period === 'month' ? (
          <div className="flex items-center gap-1.5">
            <Button size="icon" variant="secondary" onClick={() => stepMonth(-1)} aria-label={t('rep.f.prevMonth')}><ChevronLeft className="size-4 rtl:rotate-180" aria-hidden /></Button>
            <span className="min-w-32 text-center text-base font-medium text-fg" aria-live="polite" data-testid="rep-month">{formatMonth(month)}</span>
            <Button size="icon" variant="secondary" onClick={() => stepMonth(1)} disabled={month >= monthOf(today)} aria-label={t('rep.f.nextMonth')}><ChevronRight className="size-4 rtl:rotate-180" aria-hidden /></Button>
          </div>
        ) : null}
        {def.branch && branches.length > 1 ? (
          <div className="w-44"><Select value={branch} onChange={(e) => url.set({ branchId: e.target.value || null, staff: null })} aria-label={t('rep.f.branch')} data-testid="rep-branch">
            <option value="">{t('rep.f.allBranches')}</option>
            {branches.map((b) => <option key={b.id} value={b.id}>{pickText(b.name, locale) || b.code}</option>)}
          </Select></div>
        ) : null}
        {def.staff ? (
          <div className="w-48"><Select value={staffId} onChange={(e) => url.set({ staff: e.target.value || null })} aria-label={t('rep.f.staff')} data-testid="rep-staff">
            <option value="">{t('rep.f.allStaff')}</option>
            {staffOptions.map((u) => <option key={u.id} value={u.id}>{pickText(u.name, locale) || u.id}</option>)}
          </Select></div>
        ) : null}
        {def.id === 'arrears' ? PAY_STATES.map((s) => <FilterChip key={s} selected={payList.includes(s)} onClick={() => setPay(s)}>{t(`rep.pay.${s}`)}</FilterChip>) : null}
        <span className="ms-auto text-xs text-fg-tertiary" data-testid="rep-asof">{raw.dataUpdatedAt ? t('rep.f.updated', { time: formatDateTime(new Date(raw.dataUpdatedAt)) }) : ''}</span>
      </div>

      {raw.error ? <ErrorBanner error={raw.error} onRetry={() => void raw.refetch()} className="mb-4 print:hidden" /> : null}
      {raw.isFetching && raw.progress ? (
        <p className="mb-3 flex items-center gap-2 text-sm text-fg-secondary print:hidden" role="status" data-testid="rep-progress">
          <Loader2 className="size-4 animate-spin" aria-hidden />
          {raw.progress.total ? t('rep.progress.of', { n: formatNumber(raw.progress.loaded), total: formatNumber(raw.progress.total) }) : t('rep.progress.n', { n: formatNumber(raw.progress.loaded) })}
        </p>
      ) : null}

      {!raw.error ? <KpiRow items={data?.kpis ?? []} loading={loading} label={t('rep.kpis')} /> : null}
      {data && data.notes.length ? <ul className="mb-4 space-y-1 text-sm text-fg-secondary print:hidden" data-testid="rep-notes">{noteText.map((n) => <li key={n}>{n}</li>)}</ul> : null}

      {!raw.error ? sections.map((s) => (
        <SectionView key={s.id} section={s} chartTitle={i18n.exists(`rep.r.${def.id}.chart`, { ns: 'mf-reports' }) ? t(`rep.r.${def.id}.chart`) : undefined} page={pageNo[s.id] ?? 1} onPage={(n) => setPageNo((x) => ({ ...x, [s.id]: n }))} pageSize={size} onPageSize={(n) => { setSize(n); setPageNo({}); }} />
      )) : null}
      {loading && !raw.error ? <SectionView section={{ id: 'main', columns: [{ id: 'key', kind: 'text' }], rows: [] }} loading page={1} onPage={() => undefined} pageSize={size} onPageSize={setSize} /> : null}

      <p className="mt-2 text-xs text-fg-tertiary print:hidden"><Link href="/mf/reports/">{t('rep.back')}</Link></p>

      {data ? <PrintSheet meta={{ title, filters, kpis: data.kpis, sections, notes: noteText }} /> : null}
    </>
  );
}

