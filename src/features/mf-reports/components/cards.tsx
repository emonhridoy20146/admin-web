'use client';
/**
 * Cards of the Ashar Alo dashboard. Each takes already fetched data (the page owns the queries and the permission
 * gates), shows a skeleton while loading, an inline error with retry, an empty state, and a table alternative
 * (ChartCard toggle; on paper the table is printed instead of the chart).
 */
import Link from 'next/link';
import { useTranslation } from 'react-i18next';
import { BellRing, CircleAlert, GitMerge, LocateOff, SignalZero, Users, Wallet } from 'lucide-react';
import { formatDate, formatMoney, formatMoneyCompact, formatNumber, formatPercent, pickText } from '@/shared/lib/format';
import { Badge } from '@/shared/ui/badge';
import { Card, CardHeader } from '@/shared/ui/card';
import { ChartCard } from '@/shared/ui/chart-card';
import { EmptyState, ErrorBanner, Skeleton } from '@/shared/ui/feedback';
import { MoneyText } from '@/shared/ui/money';
import { ageingRows, ATT_KEYS, keptRate, PAY_STATES, PROMISE_KEYS, shares, topN, type AgeingRow, type TrendPoint } from '../model/dashboard';
import type { CollItem, CustomerRow, InboxRow, Named, TrackItem } from '../api/dashboard';
import { AllClear, ColumnBars, DeltaChip, Donut, HBars, LegendList, ShareBar, th, thEnd, type LegendRow } from './primitives';

type State = { loading: boolean; error?: unknown; onRetry?: () => void };
const nameOf = (n: Named | string | null | undefined) => (typeof n === 'string' ? n : pickText(n ?? undefined));

/** A widget that could not load says so itself (never the "outside your branch" wording of a 404) and offers a retry; the rest of the page stays. */
function Failed({ s }: { s: State }) {
  const { t } = useTranslation('mf-reports');
  return <ErrorBanner error={s.error} onRetry={s.onRetry} message={t('dashboard.loadFailed')} />;
}

function Body({ s, empty, emptyText, height = 'h-[240px]', children }: { s: State; empty: boolean; emptyText: string; height?: string; children: React.ReactNode }) {
  if (s.error) return <Failed s={s} />;
  if (s.loading) return <Skeleton className={`${height} w-full`} />;
  if (empty) return <EmptyState icon={Wallet} title={emptyText} className="py-10" />;
  return <>{children}</>;
}

/** Readable summary for screen readers, placed before the chart (the table alternative has every number). */
const Sr = ({ text }: { text: string }) => <p className="sr-only">{text}</p>;

const METHOD_TOKEN: Record<string, string> = { cash: '--pay-cash', bkash: '--pay-bkash', nagad: '--pay-nagad', rocket: '--pay-rocket', bank_transfer: '--pay-bank', other_mobile: '--pay-other' };
const PS_TOKEN: Record<string, string> = { bad: '--ps-bad-pin', missedMany: '--ps-missed-many-pin', missedOne: '--ps-missed-one-pin', dueToday: '--ps-due-today-pin', onTrack: '--ps-on-track-pin', paidOff: '--ps-paid-off-pin' };
const AGE_TOKEN: Record<string, string> = { current: '--success-fg', d1_7: '--warning-fg', d8_30: '--st-bad-suggested-fg', d31_90: '--st-overdue-fg', d90_plus: '--st-tagged-bg' };
const ATT_TOKEN: Record<string, string> = { present: '--success-fg', late: '--warning-fg', absent: '--danger-fg', leave: '--info-fg', notStarted: '--neutral-400' };
const PROMISE_TOKEN: Record<string, string> = { open: '--st-current-fg', kept: '--success-fg', partially_kept: '--st-bad-suggested-fg', broken: '--danger-fg' };

/** Collections per day: this period next to the previous one, dimmed. */
export function TrendCard({ points, n, periodLabel, s, className, href }: { points: TrendPoint[]; n: number; periodLabel: string; s: State; className?: string; href: string }) {
  const { t } = useTranslation('mf-reports');
  const cur = points.reduce((a, p) => a + p.total, 0);
  const prev = points.reduce((a, p) => a + p.prev, 0);
  const change = prev > 0 ? (cur - prev) / prev : null;
  return (
    <ChartCard
      className={className}
      title={t('dashboard.trend.title')}
      subtitle={t('dashboard.trend.sub', { n: formatNumber(n), total: formatMoneyCompact(cur) })}
      actions={<><DeltaChip value={change} /><Link href={href} className="hidden rounded-sm px-2 py-1 text-xs font-medium text-primary hover:bg-surface-hover sm:inline">{t('dashboard.open')}</Link></>}
      chart={
        <Body s={s} empty={cur + prev === 0} emptyText={t('dashboard.empty.collections')}>
          <Sr text={t('dashboard.trend.sr', { n: formatNumber(n), total: formatMoney(cur), prev: formatMoney(prev) })} />
          <ColumnBars
            rows={points.map((p) => ({ key: p.date, label: formatDate(p.date, { withYear: false }), title: formatDate(p.date), values: { cur: p.total, prev: p.prev }, notes: { prev: formatDate(p.prevDate) } }))}
            series={[{ key: 'prev', label: t('dashboard.trend.previous'), token: '--chart-1', dim: true }, { key: 'cur', label: periodLabel, token: '--chart-1' }]}
            axisFormat={(v) => formatMoneyCompact(v)}
            valueFormat={(v) => formatMoney(v)}
            height={340}
          />
        </Body>
      }
      table={
        <table className="w-full text-sm">
          <thead><tr className="text-fg-secondary"><th scope="col" className={th}>{t('dashboard.date')}</th><th scope="col" className={thEnd}>{t('dashboard.amount')}</th><th scope="col" className={thEnd}>{t('dashboard.trend.previous')}</th></tr></thead>
          <tbody>
            {[...points].reverse().map((p) => (
              <tr key={p.date} className="border-t border-line">
                <td className="py-2">{formatDate(p.date)}</td>
                <td className="py-2 text-end"><MoneyText poisha={p.total} /></td>
                <td className="py-2 text-end text-fg-secondary"><MoneyText poisha={p.prev} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      }
    />
  );
}

/** Collections by method: donut with a text legend. */
export function MethodCard({ items, total, periodLabel, s, className }: { items: CollItem[]; total: number; periodLabel: string; s: State; className?: string }) {
  const { t } = useTranslation('mf-reports');
  const { t: tc } = useTranslation();
  const rows = [...items].sort((a, b) => b.totalPoisha - a.totalPoisha);
  const legend: LegendRow[] = rows.map((r) => ({ key: r.key, label: tc(`method.${r.key}`, { defaultValue: r.key }), value: r.totalPoisha, share: total ? r.totalPoisha / total : 0, token: METHOD_TOKEN[r.key] ?? '--pay-other', valueText: formatMoneyCompact(r.totalPoisha), href: `/mf/collections/?method=${r.key}` }));
  return (
    <ChartCard
      className={className}
      title={t('dashboard.method.title')}
      subtitle={periodLabel}
      chart={
        <Body s={s} empty={total === 0} emptyText={t('dashboard.empty.collections')} height="h-[260px]">
          <Sr text={legend.map((l) => `${l.label} ${formatPercent(l.share ?? 0)}`).join(', ')} />
          <Donut
            slices={legend.map((l) => ({ key: l.key, label: l.label, value: l.value, token: l.token, valueText: formatMoney(l.value), shareText: formatPercent(l.share ?? 0) }))}
            centerValue={formatMoneyCompact(total)}
            centerLabel={t('dashboard.total')}
          />
          <LegendList rows={legend} className="mt-3" />
        </Body>
      }
      table={
        <table className="w-full text-sm">
          <thead><tr className="text-fg-secondary"><th scope="col" className={th}>{t('dashboard.method.method')}</th><th scope="col" className={thEnd}>{t('dashboard.receipts')}</th><th scope="col" className={thEnd}>{t('dashboard.amount')}</th><th scope="col" className={thEnd}>%</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.key} className="border-t border-line">
                <td className="py-2">{tc(`method.${r.key}`, { defaultValue: r.key })}</td>
                <td className="tabular py-2 text-end">{formatNumber(r.count)}</td>
                <td className="py-2 text-end"><MoneyText poisha={r.totalPoisha} /></td>
                <td className="tabular py-2 text-end">{formatPercent(total ? r.totalPoisha / total : 0)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      }
    />
  );
}

/** Top 8 collectors of the period (horizontal bars). */
export function StaffCard({ items, periodLabel, s, className }: { items: CollItem[]; periodLabel: string; s: State; className?: string }) {
  const { t } = useTranslation('mf-reports');
  const top = topN(items.filter((i) => i.key), 8);
  return (
    <ChartCard
      className={className}
      title={t('dashboard.staff.title')}
      subtitle={t('dashboard.staff.sub', { period: periodLabel })}
      actions={<Link href="/mf/reports/" className="hidden rounded-sm px-2 py-1 text-xs font-medium text-primary hover:bg-surface-hover sm:inline">{t('dashboard.open')}</Link>}
      chart={
        <Body s={s} empty={top.length === 0} emptyText={t('dashboard.empty.collections')}>
          <Sr text={top.map((r) => `${nameOf(r.name)} ${formatMoney(r.totalPoisha)}`).join(', ')} />
          <HBars rows={top.map((r) => ({ key: r.key, label: nameOf(r.name) || r.key, value: r.totalPoisha, valueText: formatMoneyCompact(r.totalPoisha), sub: t('dashboard.staff.receipts', { n: formatNumber(r.count) }) }))} />
        </Body>
      }
      table={
        <table className="w-full text-sm">
          <thead><tr className="text-fg-secondary"><th scope="col" className={th}>{t('dashboard.staff.name')}</th><th scope="col" className={thEnd}>{t('dashboard.receipts')}</th><th scope="col" className={thEnd}>{t('dashboard.amount')}</th></tr></thead>
          <tbody>
            {top.map((r) => (
              <tr key={r.key} className="border-t border-line">
                <td className="py-2">{nameOf(r.name) || r.key}</td>
                <td className="tabular py-2 text-end">{formatNumber(r.count)}</td>
                <td className="py-2 text-end"><MoneyText poisha={r.totalPoisha} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      }
    />
  );
}

/** Portfolio by days overdue. Green for current, then warmer to dark red; labels and amounts are in the tooltip, the legend and the table. */
export function AgeingCard({ rows: raw, s, className, href }: { rows: AgeingRow[] | undefined; s: State; className?: string; href: string }) {
  const { t } = useTranslation('mf-reports');
  const rows = ageingRows(raw);
  const total = rows.reduce((a, r) => a + r.outstandingPoisha, 0);
  const label = (k: string) => t(`dashboard.ageing.${k}`);
  return (
    <ChartCard
      className={className}
      title={t('dashboard.ageing.title')}
      subtitle={t('dashboard.ageing.sub')}
      actions={<Link href={href} className="hidden rounded-sm px-2 py-1 text-xs font-medium text-primary hover:bg-surface-hover sm:inline">{t('dashboard.open')}</Link>}
      chart={
        <Body s={s} empty={total === 0} emptyText={t('dashboard.empty.portfolio')}>
          <Sr text={rows.map((r) => `${label(r.key)} ${formatMoney(r.outstandingPoisha)}`).join(', ')} />
          <ColumnBars
            rows={rows.map((r) => ({ key: r.key, label: label(r.key), values: { v: r.outstandingPoisha }, tokens: { v: AGE_TOKEN[r.key]! }, notes: { v: `${t('dashboard.ageing.loans', { n: formatNumber(r.loans) })} · ${t('dashboard.ageing.arrears', { amount: formatMoney(r.arrearsPoisha) })}` } }))}
            series={[{ key: 'v', label: t('dashboard.outstanding'), token: '--chart-1' }]}
            axisFormat={(v) => formatMoneyCompact(v)}
            valueFormat={(v) => formatMoney(v)}
            hideLegend
          />
          <ul className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1 text-xs text-fg-secondary sm:grid-cols-3">
            {rows.map((r) => (
              <li key={r.key} className="flex items-center gap-1.5"><span className="size-2.5 rounded-xs" style={{ background: `var(${AGE_TOKEN[r.key]})` }} aria-hidden /><span className="truncate">{label(r.key)}</span><span className="tabular ms-auto font-medium text-fg">{formatPercent(total ? r.outstandingPoisha / total : 0)}</span></li>
            ))}
          </ul>
        </Body>
      }
      table={
        <table className="w-full text-sm">
          <thead><tr className="text-fg-secondary"><th scope="col" className={th}>{t('dashboard.ageing.bucket')}</th><th scope="col" className={thEnd}>{t('dashboard.loans')}</th><th scope="col" className={thEnd}>{t('dashboard.outstanding')}</th><th scope="col" className={thEnd}>{t('dashboard.arrears')}</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.key} className="border-t border-line">
                <td className="py-2">{label(r.key)}</td>
                <td className="tabular py-2 text-end">{formatNumber(r.loans)}</td>
                <td className="py-2 text-end"><MoneyText poisha={r.outstandingPoisha} /></td>
                <td className="py-2 text-end"><MoneyText poisha={r.arrearsPoisha} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      }
    />
  );
}

/** Members per pay state, in the pin colours. */
export function PayStateCard({ counts, s, className }: { counts: Record<string, number> | null; s: State; className?: string }) {
  const { t } = useTranslation('mf-reports');
  const sh = shares(counts ?? {}, PAY_STATES);
  const total = sh.reduce((a, r) => a + r.value, 0);
  const legend: LegendRow[] = sh.map((r) => ({ key: r.key, label: t(`dashboard.pay.${r.key}`), value: r.value, share: r.share, token: PS_TOKEN[r.key]!, href: `/mf/customers/?payState=${r.key}` }));
  return (
    <ChartCard
      className={className}
      title={t('dashboard.pay.title')}
      subtitle={t('dashboard.pay.sub', { n: formatNumber(total) })}
      chart={
        <Body s={{ ...s, loading: s.loading || !counts }} empty={total === 0} emptyText={t('dashboard.empty.members')} height="h-[260px]">
          <Sr text={legend.map((l) => `${l.label} ${formatNumber(l.value)}`).join(', ')} />
          <Donut slices={legend.map((l) => ({ key: l.key, label: l.label, value: l.value, token: l.token, valueText: formatNumber(l.value), shareText: formatPercent(l.share ?? 0) }))} centerValue={formatNumber(total)} centerLabel={t('dashboard.members')} />
          <LegendList rows={legend} className="mt-3" />
        </Body>
      }
      table={
        <table className="w-full text-sm">
          <thead><tr className="text-fg-secondary"><th scope="col" className={th}>{t('dashboard.pay.state')}</th><th scope="col" className={thEnd}>{t('dashboard.members')}</th><th scope="col" className={thEnd}>%</th></tr></thead>
          <tbody>{sh.map((r) => <tr key={r.key} className="border-t border-line"><td className="py-2"><Link href={`/mf/customers/?payState=${r.key}`} className="hover:text-primary">{t(`dashboard.pay.${r.key}`)}</Link></td><td className="tabular py-2 text-end">{formatNumber(r.value)}</td><td className="tabular py-2 text-end">{formatPercent(r.share)}</td></tr>)}</tbody>
        </table>
      }
    />
  );
}

/** Promises of this month by outcome: open, kept, partly kept, broken. */
export function PromisesCard({ counts, promisedPoisha, paidPoisha, s, className }: { counts: Record<(typeof PROMISE_KEYS)[number], number> | null; promisedPoisha: number; paidPoisha: number; s: State; className?: string }) {
  const { t } = useTranslation('mf-reports');
  const total = counts ? PROMISE_KEYS.reduce((a, k) => a + counts[k], 0) : 0;
  const rate = counts ? keptRate(counts) : null;
  const rows: LegendRow[] = PROMISE_KEYS.map((k) => ({ key: k, label: t(`dashboard.promise.${k}`), value: counts?.[k] ?? 0, share: total ? (counts?.[k] ?? 0) / total : 0, token: PROMISE_TOKEN[k]!, href: `/mf/promises/?status=${k}` }));
  return (
    <ChartCard
      className={className}
      title={t('dashboard.promise.title')}
      subtitle={t('dashboard.promise.sub')}
      actions={rate != null ? <Badge tone={rate >= 0.7 ? 'success' : rate >= 0.4 ? 'warning' : 'danger'}>{t('dashboard.promise.rate', { pct: formatPercent(rate) })}</Badge> : null}
      chart={
        <Body s={{ ...s, loading: s.loading || !counts }} empty={total === 0} emptyText={t('dashboard.empty.promises')} height="h-[200px]">
          <Sr text={rows.map((r) => `${r.label} ${formatNumber(r.value)}`).join(', ')} />
          <div className="pt-2"><ShareBar rows={rows} label={rows.map((r) => `${r.label} ${formatNumber(r.value)}`).join(', ')} /></div>
          <LegendList rows={rows} className="mt-3" />
          <p className="mt-3 border-t border-line pt-3 text-sm text-fg-secondary">{t('dashboard.promise.money', { paid: formatMoneyCompact(paidPoisha), promised: formatMoneyCompact(promisedPoisha) })}</p>
        </Body>
      }
      table={
        <table className="w-full text-sm">
          <thead><tr className="text-fg-secondary"><th scope="col" className={th}>{t('dashboard.promise.status')}</th><th scope="col" className={thEnd}>{t('dashboard.promise.count')}</th><th scope="col" className={thEnd}>%</th></tr></thead>
          <tbody>{rows.map((r) => <tr key={r.key} className="border-t border-line"><td className="py-2">{r.label}</td><td className="tabular py-2 text-end">{formatNumber(r.value)}</td><td className="tabular py-2 text-end">{formatPercent(r.share ?? 0)}</td></tr>)}</tbody>
        </table>
      }
    />
  );
}

/** Attendance today: on time, late, absent, on leave, not started. */
export function AttendanceCard({ counts, s, className }: { counts: Record<(typeof ATT_KEYS)[number], number> | null; s: State; className?: string }) {
  const { t } = useTranslation('mf-reports');
  const total = counts ? ATT_KEYS.reduce((a, k) => a + counts[k], 0) : 0;
  const rows: LegendRow[] = ATT_KEYS.map((k) => ({ key: k, label: t(`dashboard.att.${k}`), value: counts?.[k] ?? 0, share: total ? (counts?.[k] ?? 0) / total : 0, token: ATT_TOKEN[k]!, href: '/mf/attendance/' }));
  return (
    <ChartCard
      className={className}
      title={t('dashboard.att.title')}
      subtitle={t('dashboard.att.sub', { n: formatNumber(total) })}
      chart={
        <Body s={{ ...s, loading: s.loading || !counts }} empty={total === 0} emptyText={t('dashboard.empty.attendance')} height="h-[200px]">
          <Sr text={rows.map((r) => `${r.label} ${formatNumber(r.value)}`).join(', ')} />
          <div className="pt-2"><ShareBar rows={rows} label={rows.map((r) => `${r.label} ${formatNumber(r.value)}`).join(', ')} /></div>
          <LegendList rows={rows} className="mt-3" />
        </Body>
      }
      table={
        <table className="w-full text-sm">
          <thead><tr className="text-fg-secondary"><th scope="col" className={th}>{t('dashboard.att.status')}</th><th scope="col" className={thEnd}>{t('dashboard.att.staff')}</th></tr></thead>
          <tbody>{rows.map((r) => <tr key={r.key} className="border-t border-line"><td className="py-2">{r.label}</td><td className="tabular py-2 text-end">{formatNumber(r.value)}</td></tr>)}</tbody>
        </table>
      }
    />
  );
}

export interface BranchRow { id: string; name: string; collectedPoisha: number; arrearsPoisha: number; outstandingPoisha: number }
/** Collection and arrears per branch (only for users who see more than one). */
export function BranchesCard({ rows, periodLabel, s, className }: { rows: BranchRow[]; periodLabel: string; s: State; className?: string }) {
  const { t } = useTranslation('mf-reports');
  const any = rows.some((r) => r.collectedPoisha + r.arrearsPoisha > 0);
  return (
    <ChartCard
      className={className}
      title={t('dashboard.branches.title')}
      subtitle={t('dashboard.branches.sub', { period: periodLabel })}
      chart={
        <Body s={s} empty={!any} emptyText={t('dashboard.empty.collections')}>
          <Sr text={rows.map((r) => `${r.name}: ${formatMoney(r.collectedPoisha)} / ${formatMoney(r.arrearsPoisha)}`).join('; ')} />
          <ColumnBars
            rows={rows.map((r) => ({ key: r.id, label: r.name, values: { collected: r.collectedPoisha, arrears: r.arrearsPoisha }, notes: { arrears: t('dashboard.branches.outstanding', { amount: formatMoney(r.outstandingPoisha) }) } }))}
            series={[{ key: 'collected', label: t('dashboard.branches.collected'), token: '--chart-1' }, { key: 'arrears', label: t('dashboard.arrears'), token: '--st-overdue-fg' }]}
            axisFormat={(v) => formatMoneyCompact(v)}
            valueFormat={(v) => formatMoney(v)}
          />
        </Body>
      }
      table={
        <table className="w-full text-sm">
          <thead><tr className="text-fg-secondary"><th scope="col" className={th}>{t('dashboard.branches.branch')}</th><th scope="col" className={thEnd}>{t('dashboard.branches.collected')}</th><th scope="col" className={thEnd}>{t('dashboard.arrears')}</th><th scope="col" className={thEnd}>{t('dashboard.outstanding')}</th></tr></thead>
          <tbody>{rows.map((r) => <tr key={r.id} className="border-t border-line"><td className="py-2">{r.name}</td><td className="py-2 text-end"><MoneyText poisha={r.collectedPoisha} /></td><td className="py-2 text-end"><MoneyText poisha={r.arrearsPoisha} /></td><td className="py-2 text-end"><MoneyText poisha={r.outstandingPoisha} /></td></tr>)}</tbody>
        </table>
      }
    />
  );
}

function ListHead({ icon: Icon, title, count, href, tone }: { icon: typeof Users; title: string; count?: number; href: string; tone: 'danger' | 'warning' }) {
  const { t } = useTranslation('mf-reports');
  return (
    <div className="mb-2 flex items-center gap-2">
      <span className={`grid size-7 place-items-center rounded-sm ${tone === 'danger' ? 'bg-danger-bg text-danger' : 'bg-warning-bg text-warning'}`}><Icon className="size-4" aria-hidden /></span>
      <h3 className="min-w-0 flex-1 truncate text-sm font-semibold text-fg">{title}{count != null && count > 0 ? <span className="tabular ms-1.5 text-fg-tertiary">({formatNumber(count)})</span> : null}</h3>
      <Link href={href} className="rounded-sm px-1.5 py-1 text-xs font-medium text-primary hover:bg-surface-hover print:hidden">{t('dashboard.viewAll')}</Link>
    </div>
  );
}

const rowCls = 'flex min-h-11 items-center gap-2 rounded-sm px-1.5 py-1.5 text-sm hover:bg-surface-hover';

/** What to look at first: the worst arrears members, staff whose GPS is off or silent, collection conflicts, critical inbox items. Sections the user may not open are not rendered. */
export function AttentionCard({ worst, tracking, conflicts, conflictCount, inbox, className }: {
  worst?: { state: State; rows: CustomerRow[] };
  tracking?: { state: State; rows: TrackItem[] };
  conflicts?: { state: State; rows: { id: string; customer?: { name?: Named }; amountPoisha: number; conflictCode?: string }[] };
  conflictCount?: number;
  inbox?: { state: State; rows: InboxRow[] };
  className?: string;
}) {
  const { t } = useTranslation('mf-reports');
  const none = (s: State, empty: boolean, text: string, children: React.ReactNode) => s.error ? <Failed s={s} /> : s.loading ? <Skeleton className="h-24 w-full" /> : empty ? <AllClear text={text} /> : children;
  return (
    <Card className={className}>
      <CardHeader title={t('dashboard.attention.title')} subtitle={t('dashboard.attention.sub')} />
      <div className="grid grid-cols-1 gap-x-6 gap-y-5 p-4 md:grid-cols-2 xl:grid-cols-4">
        {worst && (
          <section aria-label={t('dashboard.attention.worst')}>
            <ListHead icon={CircleAlert} tone="danger" title={t('dashboard.attention.worst')} href="/mf/customers/" />
            {none(worst.state, worst.rows.length === 0, t('dashboard.attention.noneWorst'), (
              <ul>
                {worst.rows.map((c) => (
                  <li key={c.id}>
                    <Link href={`/mf/customers/view/?id=${c.id}`} className={rowCls}>
                      <span className="min-w-0 flex-1"><span className="block truncate font-medium text-fg">{nameOf(c.name)}</span><span className="block truncate text-xs text-fg-tertiary">{c.branch?.code} · {c.code}</span></span>
                      <span className="text-end"><MoneyText poisha={c.totals?.arrearsPoisha ?? 0} compact className="block font-semibold text-danger" /><Badge tone="overdue" className="mt-0.5">{t('dashboard.attention.days', { n: formatNumber(c.totals?.daysOverdue ?? 0) })}</Badge></span>
                    </Link>
                  </li>
                ))}
              </ul>
            ))}
          </section>
        )}
        {tracking && (
          <section aria-label={t('dashboard.attention.gps')}>
            <ListHead icon={LocateOff} tone="warning" title={t('dashboard.attention.gps')} count={tracking.rows.length} href="/mf/tracking/" />
            {none(tracking.state, tracking.rows.length === 0, t('dashboard.attention.noneGps'), (
              <ul>
                {tracking.rows.slice(0, 5).map((u) => (
                  <li key={u.userId}>
                    <Link href="/mf/tracking/" className={rowCls}>
                      <span className="min-w-0 flex-1"><span className="block truncate font-medium text-fg">{nameOf(u.name)}</span><span className="block truncate text-xs text-fg-tertiary">{u.employeeCode}</span></span>
                      <span className="flex flex-col items-end gap-0.5">
                        {u.issues?.includes('gps_off') && <Badge tone="danger" icon={LocateOff}>{t('dashboard.attention.gpsOff')}</Badge>}
                        {u.issues?.includes('tracking_lost') && <Badge tone="warning" icon={SignalZero}>{t('dashboard.attention.lost')}</Badge>}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            ))}
          </section>
        )}
        {conflicts && (
          <section aria-label={t('dashboard.attention.conflicts')}>
            <ListHead icon={GitMerge} tone="warning" title={t('dashboard.attention.conflicts')} count={conflictCount} href="/mf/collections/conflicts/" />
            {none(conflicts.state, conflicts.rows.length === 0, t('dashboard.attention.noneConflicts'), (
              <ul>
                {conflicts.rows.map((c) => (
                  <li key={c.id}>
                    <Link href="/mf/collections/conflicts/" className={rowCls}>
                      <span className="min-w-0 flex-1"><span className="block truncate font-medium text-fg">{nameOf(c.customer?.name)}</span><span className="block truncate text-xs text-fg-tertiary">{c.conflictCode}</span></span>
                      <MoneyText poisha={c.amountPoisha} className="font-semibold" />
                    </Link>
                  </li>
                ))}
              </ul>
            ))}
          </section>
        )}
        {inbox && (
          <section aria-label={t('dashboard.attention.inbox')}>
            <ListHead icon={BellRing} tone="warning" title={t('dashboard.attention.inbox')} count={inbox.rows.length} href="/mf/inbox/" />
            {none(inbox.state, inbox.rows.length === 0, t('dashboard.attention.noneInbox'), (
              <ul>
                {inbox.rows.slice(0, 5).map((i) => (
                  <li key={i.id}>
                    <Link href="/mf/inbox/" className={rowCls}>
                      <span className="min-w-0 flex-1 truncate text-fg">{i.title ?? i.type}</span>
                      <Badge tone={i.severity === 'critical' ? 'danger' : 'warning'}>{t(`inbox.sev.${i.severity}`, { defaultValue: i.severity })}</Badge>
                    </Link>
                  </li>
                ))}
              </ul>
            ))}
          </section>
        )}
      </div>
    </Card>
  );
}

