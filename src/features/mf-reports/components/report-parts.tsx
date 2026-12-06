'use client';
import dynamic from 'next/dynamic';
import { useTranslation } from 'react-i18next';
import { cn } from '@/shared/lib/cn';
import { formatMoney, formatMoneyCompact, formatNumber } from '@/shared/lib/format';
import { Card, CardHeader } from '@/shared/ui/card';
import { ChartCard } from '@/shared/ui/chart-card';
import { DataTable, type Column } from '@/shared/ui/data-table';
import { Skeleton } from '@/shared/ui/feedback';
import { toneClass, toneFg, toneIcon, type Tone } from '@/shared/ui/status';
import { cellText, type ChartSpec, type Col, type Kind, type Kpi, type Row, type Section } from '../model/table';

const LineCompare = dynamic(() => import('@/shared/ui/charts/line-compare'), { ssr: false, loading: () => <Skeleton className="h-[240px] w-full" /> });
const BarTrend = dynamic(() => import('@/shared/ui/charts/bar-trend'), { ssr: false, loading: () => <Skeleton className="h-[220px] w-full" /> });

/** A number with its colour; a tone that carries meaning (a rate) also shows its icon, so colour is never the only signal. */
export function CellView({ kind, value, tone, icon }: { kind: Kind; value: string | number | null; tone?: Tone; icon?: boolean }) {
  const text = cellText(kind, value);
  if (!tone || value == null || value === '') return <>{text}</>;
  const Icon = icon ? toneIcon[tone] : null;
  return <span className={cn('inline-flex items-center gap-1', toneFg[tone])}>{Icon ? <Icon className="size-3.5 shrink-0" aria-hidden /> : null}{text}</span>;
}

/** The summary strip: label, big number, colour by meaning. A <dl>, so a screen reader reads label and value together. */
export function KpiRow({ items, loading, label }: { items: Kpi[]; loading?: boolean; label: string }) {
  const { t } = useTranslation('mf-reports');
  if (!items.length) return loading ? <div className="mb-4 grid grid-cols-2 gap-px sm:grid-cols-3 lg:grid-cols-6 print:hidden" aria-hidden>{Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-[76px] w-full" />)}</div> : null;
  return (
    <dl aria-label={label} data-testid="rep-kpis" className={cn('mb-4 grid grid-cols-2 gap-px overflow-hidden rounded-md border border-line bg-line shadow-e1 sm:grid-cols-3 lg:grid-cols-6 [&>*]:bg-surface print:hidden', loading && 'opacity-60')}>
      {items.map((k) => {
        const Icon = k.tone ? toneIcon[k.tone] : null;
        return (
          <div key={k.id} className="min-w-0 px-4 py-3.5" data-testid={`rep-kpi-${k.id}`}>
            <dt className="flex items-center gap-1.5 text-xs font-medium text-fg-secondary">
              {Icon && k.tone ? <span className={cn('grid size-5 shrink-0 place-items-center rounded-full', toneClass[k.tone])}><Icon className="size-3" aria-hidden /></span> : null}
              <span className="truncate">{t(`rep.kpi.${k.id}`)}</span>
            </dt>
            <dd className={cn('tabular mt-1 text-xl leading-7 font-semibold break-words', k.tone ? toneFg[k.tone] : 'text-fg')}>{cellText(k.kind, k.value)}</dd>
          </div>
        );
      })}
    </dl>
  );
}

const chartMoney = (v: number) => formatMoney(v);
function Chart({ spec }: { spec: ChartSpec }) {
  const { t } = useTranslation('mf-reports');
  if (spec.kind === 'line') {
    return (
      <LineCompare
        data={spec.points}
        series={spec.series.map((s) => ({ key: s.key, label: t(`rep.chart.${s.key}`), token: s.token, dashed: s.dashed }))}
        axisFormat={(v) => formatMoneyCompact(v)}
        valueFormat={chartMoney}
        titleOf={(r) => r.key}
      />
    );
  }
  const fmt = (v: number) => (spec.valueKind === 'pct' ? `${formatNumber(v, { decimals: 1 })}%` : spec.valueKind === 'money' ? formatMoney(v) : formatNumber(v));
  return <BarTrend data={spec.points.map((p) => ({ ...p, valueText: fmt(p.value), highlight: true }))} axisFormat={(v) => (spec.valueKind === 'money' ? formatMoneyCompact(v) : spec.valueKind === 'pct' ? `${formatNumber(v)}%` : formatNumber(v))} />;
}

/** The label of a column of a section: `rep.col.<section>.<col>` when the section has its own word for it, else `rep.col.<col>`. */
export function useColLabel() {
  const { t, i18n } = useTranslation('mf-reports');
  return (section: string, col: string) => {
    const own = `rep.col.${section}.${col}`;
    return i18n.exists(own, { ns: 'mf-reports' }) ? t(own) : t(`rep.col.${col}`);
  };
}

const PAGE_SIZES = [25, 50, 100];
function PlainTable({ section, label, total }: { section: Section; label: (c: string) => string; total: string }) {
  return (
    <table className="w-full text-sm">
      <thead><tr className="text-fg-secondary">{section.columns.map((c, i) => <th key={c.id} scope="col" className={cn('py-1.5 text-xs font-semibold', i === 0 ? 'text-start' : 'text-end')}>{label(c.id)}</th>)}</tr></thead>
      <tbody>
        {section.rows.map((r) => (
          <tr key={r.key} className="border-t border-line">{section.columns.map((c, i) => <td key={c.id} className={cn('tabular py-1.5', i > 0 && 'text-end')}><CellView kind={c.kind} value={r.cells[c.id] ?? null} tone={r.tones?.[c.id]} /></td>)}</tr>
        ))}
        {section.totals ? <tr className="border-t border-line-strong font-semibold">{section.columns.map((c, i) => <td key={c.id} className={cn('tabular py-1.5', i > 0 && 'text-end')}>{i === 0 ? total : <CellView kind={c.kind} value={section.totals![c.id] ?? null} />}</td>)}</tr> : null}
      </tbody>
    </table>
  );
}

const TOTAL_KEY = '__total';
/**
 * One section on screen: a chart card (with its table one tap away) when the section has a chart, else a table. A table
 * pages in memory and shows the total row under every page. The print sheet has its own table with all rows.
 */
export function SectionView({ section, chartTitle, loading, error, onRetry, page, onPage, pageSize, onPageSize }: {
  section: Section; chartTitle?: string; loading?: boolean; error?: unknown; onRetry?: () => void;
  page: number; onPage: (n: number) => void; pageSize: number; onPageSize: (n: number) => void;
}) {
  const { t } = useTranslation('mf-reports');
  const label = useColLabel();
  const lab = (c: string) => label(section.id, c);
  const title = t(`rep.section.${section.id}`);
  if (section.chart && section.id === 'trend') {
    return (
      <ChartCard
        className="mb-4 print:hidden"
        title={title}
        chart={section.rows.length ? <Chart spec={section.chart} /> : <p className="py-8 text-center text-sm text-fg-tertiary">{t('rep.empty')}</p>}
        table={<PlainTable section={section} label={lab} total={t('rep.total')} />}
      />
    );
  }
  const total = section.rows.length;
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const cur = Math.min(page, pageCount);
  const slice = section.rows.slice((cur - 1) * pageSize, cur * pageSize);
  const withTotal: Row[] = section.totals && total ? [...slice, { key: TOTAL_KEY, cells: section.totals }] : slice;
  const columns: Column<Row>[] = section.columns.map((c: Col, i) => ({
    id: c.id,
    header: lab(c.id),
    priority: c.priority ?? 2,
    align: c.kind === 'text' || c.kind === 'date' ? 'start' : 'end',
    mobile: i === 0 ? 'title' : c.kind === 'money' && c.priority === 1 ? 'amount' : 'meta',
    cell: (r) => (r.key === TOTAL_KEY
      ? <span className="font-semibold">{i === 0 ? t('rep.total') : cellText(c.kind, r.cells[c.id] ?? null)}</span>
      : <CellView kind={c.kind} value={r.cells[c.id] ?? null} tone={r.tones?.[c.id]} icon={c.kind === 'pct'} />),
  }));
  return (
    <section className="mb-4 print:hidden" aria-label={title} data-testid={`rep-section-${section.id}`}>
      {section.chart && section.rows.length ? (
        <Card className="mb-4">
          <CardHeader title={chartTitle ?? title} />
          <div className="p-4" data-testid="rep-chart"><Chart spec={section.chart} /></div>
        </Card>
      ) : null}
      {section.id !== 'main' ? <h2 className="mb-2 text-base font-semibold text-fg">{title}</h2> : null}
      <DataTable<Row>
        tableId={`mf-rep-${section.id}`}
        caption={title}
        columns={columns}
        rows={loading ? undefined : withTotal}
        rowKey={(r) => r.key}
        loading={loading}
        error={error}
        onRetry={onRetry}
        empty={<p className="px-4 py-10 text-center text-sm text-fg-tertiary">{t('rep.empty')}</p>}
        pager={total > PAGE_SIZES[0]! ? { page: cur, hasPrev: cur > 1, hasNext: cur < pageCount, onPrev: () => onPage(cur - 1), onNext: () => onPage(cur + 1), pageSize, onPageSize, total, pageCount, onPage, rowsOnPage: slice.length, pageSizes: PAGE_SIZES } : undefined}
      />
    </section>
  );
}

