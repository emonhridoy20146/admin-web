'use client';
import { DateInput } from '@/shared/ui/date-input';
import Link from 'next/link';
import { useTranslation } from 'react-i18next';
import { AlertTriangle, ArrowRight, CircleCheck, CloudUpload, HandCoins, Landmark, Wallet, XCircle } from 'lucide-react';
import { useUi } from '@/shared/lib/ui-store';
import { formatDate, formatDateTime, formatMoney, formatNumber, formatWeekday, pickText } from '@/shared/lib/format';
import { todayDhaka } from '@/shared/lib/time';
import { useUrlState } from '@/shared/lib/url-state';
import { AsOf, PageHeader } from '@/shared/ui/page';
import { KpiCard } from '@/shared/ui/kpi-card';
import { DataTable, type Column } from '@/shared/ui/data-table';
import { EmptyState, ErrorBanner, Skeleton } from '@/shared/ui/feedback';
import { Badge } from '@/shared/ui/badge';
import { Card } from '@/shared/ui/card';
import { MoneyText } from '@/shared/ui/money';
import { useMoneyDay, type MoneyDayBranch } from '../api/reports';
import { collectedPoisha, moneyDayLinks, splitsAgree } from '../model/money-day';

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;
type Collector = MoneyDayBranch['collectors'][number];

/**
 * FR-REP-013 (contract 1.90.0): where every taka of one business day is now — collected, handed in or not, in the ERP,
 * waiting or stuck, and what no longer counts. Field figures only; the ERP's own figure per branch is shown apart with
 * "as of" and never added (CLAUDE.md §2.6). Every figure opens its list.
 */
export function MoneyDayPage() {
  const { t } = useTranslation('reports');
  useUi((s) => s.locale + s.bnDigits);
  const url = useUrlState();
  const today = todayDhaka();
  const raw = url.get('date');
  const date = ISO_DAY.test(raw) && raw <= today ? raw : today;
  const q = useMoneyDay(date);
  const r = q.data;
  const links = moneyDayLinks(date);
  const tot = r?.totals;

  return (
    <>
      <PageHeader title={t('md.title')} print={`${t('md.title')} - ${date}`}>
        <span>{t('md.subtitle')}</span>
        {r && <span data-testid="md-generated">{t('md.generated', { at: formatDateTime(r.generatedAt) })}</span>}
      </PageHeader>

      <div className="mb-4 flex flex-wrap items-center gap-2 print:hidden">
        <label className="text-sm font-medium text-fg-secondary" htmlFor="md-date">{t('md.date')}</label>
        <DateInput id="md-date" value={date} max={today} onChange={(e) => ISO_DAY.test(e.target.value) && url.set({ date: e.target.value === today ? null : e.target.value })} className="h-11 w-44 sm:h-9" />
        <span className="text-sm text-fg-tertiary">{formatWeekday(date)} · {formatDate(date)}</span>
      </div>

      {q.error ? <ErrorBanner error={q.error} onRetry={() => q.refetch()} className="mb-4" /> : null}

      {q.isLoading ? (
        <Skeleton className="h-40 w-full rounded-md" />
      ) : !tot ? null : (
        <>
          {!splitsAgree(tot) && (
            <p role="status" className="mb-4 flex items-start gap-2 rounded-md bg-warning-bg px-3 py-2 text-sm text-warning" data-testid="md-disagree">
              <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
              {t('md.disagree')}
            </p>
          )}
          <div className="mb-6 grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 xl:grid-cols-4" data-testid="md-kpis">
            <KpiCard label={t('md.collected')} icon={Wallet} href={links.collected} value={<MoneyText poisha={collectedPoisha(tot)} />}
              sub={t('md.cashNonCash', { cash: formatMoney(tot.collected.cashPoisha), other: formatMoney(tot.collected.nonCashPoisha) })}
              footer={t('md.receipts', { n: formatNumber(tot.collected.count) })} />
            <KpiCard label={t('md.notHandedIn')} icon={HandCoins} href={links.cash} value={<MoneyText poisha={tot.notHandedIn.poisha} />}
              tone={tot.notHandedIn.poisha > 0 ? 'attention' : 'default'}
              sub={t('md.handedIn', { amount: formatMoney(tot.handedIn.poisha) })} />
            <KpiCard label={t('md.inErp')} icon={Landmark} href={links.posted} value={<MoneyText poisha={tot.erp.posted.poisha} />}
              // the posted figure is good news: the alert goes on the problem amount, not on the whole card (audit list B)
              sub={<>{t('md.waitingPart', { waiting: formatMoney(tot.erp.waiting.poisha) })} · <span className={tot.erp.problem.count > 0 ? 'font-medium text-danger' : undefined} data-testid="md-problem">{t('md.problemPart', { problem: formatMoney(tot.erp.problem.poisha) })}</span></>} />
            <KpiCard label={t('md.notCounted')} icon={XCircle} href={links.notCounted} value={<MoneyText poisha={tot.notCounted.poisha} />}
              sub={t('md.notCountedSub', { n: formatNumber(tot.notCounted.count) })} />
          </div>

          {r.branches.length === 0 ? (
            <EmptyState icon={Wallet} title={t('md.empty')} />
          ) : (
            <div className="space-y-6">
              {r.branches.map((b) => <BranchBlock key={b.branch.id} b={b} date={date} />)}
            </div>
          )}
        </>
      )}
    </>
  );
}

function BranchBlock({ b, date }: { b: MoneyDayBranch; date: string }) {
  const { t } = useTranslation('reports');
  const locale = useUi((s) => s.locale);
  const links = moneyDayLinks(date, b.branch.id);
  const columns: Column<Collector>[] = [
    { id: 'name', header: t('md.col.collector'), priority: 1, mobile: 'title', cell: (c) => <Link href={links.collector(c.collectorId)} className="font-medium text-fg hover:text-primary">{c.name}</Link> },
    { id: 'collected', header: t('md.col.collected'), align: 'end', priority: 1, mobile: 'amount', cell: (c) => <MoneyText poisha={collectedPoisha(c)} className="font-medium" /> },
    { id: 'notHanded', header: t('md.col.notHandedIn'), align: 'end', priority: 2, mobile: 'meta', cell: (c) => (c.notHandedIn.poisha ? <MoneyText poisha={c.notHandedIn.poisha} className="text-st-overdue" /> : <span className="text-fg-tertiary">—</span>) },
    { id: 'posted', header: t('md.col.inErp'), align: 'end', priority: 2, cell: (c) => <MoneyText poisha={c.erp.posted.poisha} /> },
    { id: 'waiting', header: t('md.col.waiting'), align: 'end', priority: 3, mobile: 'meta', cell: (c) => (c.erp.waiting.poisha ? <MoneyText poisha={c.erp.waiting.poisha} pending /> : <span className="text-fg-tertiary">—</span>) },
    { id: 'problem', header: t('md.col.problem'), align: 'end', priority: 3, mobile: 'meta', cell: (c) => (c.erp.problem.poisha ? <MoneyText poisha={c.erp.problem.poisha} className="text-danger" /> : <span className="text-fg-tertiary">—</span>) },
    { id: 'notCounted', header: t('md.col.notCounted'), align: 'end', priority: 4, cell: (c) => (c.notCounted.poisha ? <MoneyText poisha={c.notCounted.poisha} className="text-fg-tertiary line-through" /> : <span className="text-fg-tertiary">—</span>) },
  ];
  return (
    <section aria-labelledby={`md-b-${b.branch.id}`} data-testid="md-branch">
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <h2 id={`md-b-${b.branch.id}`} className="text-lg font-semibold text-fg" lang={locale}>{pickText(b.branch.name, locale)} <span className="font-mono text-sm text-fg-tertiary">{b.branch.code}</span></h2>
        {b.balanced ? (
          <Badge tone="success" icon={CircleCheck}>{t('md.balanced')}</Badge>
        ) : (
          <Link href={links.mismatches} className="inline-flex min-h-11 items-center sm:min-h-0" data-testid="md-mismatches">
            <Badge tone="warning" icon={AlertTriangle}>{t('md.mismatches', { n: formatNumber(b.mismatchCount) })}</Badge>
          </Link>
        )}
      </div>
      <div className="mb-3 grid grid-cols-1 gap-3 lg:grid-cols-3">
        <Card className="p-4 lg:col-span-2">
          <h3 className="mb-2 text-sm font-semibold text-fg-secondary">{t('md.field')}</h3>
          <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm sm:grid-cols-3">
            <Fig label={t('md.collected')} poisha={collectedPoisha(b)} href={links.collected} />
            <Fig label={t('md.handedInLabel')} poisha={b.handedIn.poisha} href={links.cash} />
            <Fig label={t('md.notHandedIn')} poisha={b.notHandedIn.poisha} href={links.cash} />
            <Fig label={t('md.inErp')} poisha={b.erp.posted.poisha} href={links.posted} />
            <Fig label={t('md.col.waiting')} poisha={b.erp.waiting.poisha} href={links.waiting} pending />
            <Fig label={t('md.col.problem')} poisha={b.erp.problem.poisha} href={links.problem} />
          </dl>
        </Card>
        {/* the ERP's own figure: a cached copy, never added to the field figures (CLAUDE.md §2.6) */}
        <Card className="p-4" data-testid="md-erp">
          <h3 className="mb-2 flex items-center gap-1.5 text-sm font-semibold text-fg-secondary"><CloudUpload className="size-4" aria-hidden />{t('md.erpReported')}</h3>
          <MoneyText poisha={b.erpReported.poisha} className="text-2xl font-semibold" />
          <p className="mt-1 text-sm text-fg-tertiary">{t('md.receipts', { n: formatNumber(b.erpReported.count) })}</p>
          {b.erpReported.erpFetchedAt ? <AsOf at={b.erpReported.erpFetchedAt} className="mt-1" /> : <p className="mt-1 text-sm text-fg-tertiary">{t('md.erpNone')}</p>}
          <p className="mt-2 text-xs text-fg-tertiary">{t('md.erpApart')}</p>
        </Card>
      </div>
      <DataTable tableId="money-day-collectors" caption={t('md.collectorsOf', { branch: pickText(b.branch.name, locale) })} columns={columns} rows={b.collectors} rowKey={(c) => c.collectorId} empty={<EmptyState icon={Wallet} title={t('md.empty')} />} />
    </section>
  );
}

function Fig({ label, poisha, href, pending }: { label: string; poisha: number; href: string; pending?: boolean }) {
  return (
    <div className="min-w-0">
      <dt className="text-fg-tertiary">{label}</dt>
      <dd>
        <Link href={href} className="inline-flex min-h-11 items-center gap-1 font-medium text-fg hover:text-primary sm:min-h-0">
          <MoneyText poisha={poisha} pending={pending && poisha > 0} />
          <ArrowRight className="size-3.5 text-fg-disabled rtl:rotate-180" aria-hidden />
        </Link>
      </dd>
    </div>
  );
}
