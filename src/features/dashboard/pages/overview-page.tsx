'use client';
import Link from 'next/link';
import { useTranslation } from 'react-i18next';
import { AlarmClock, Banknote, CalendarRange, CloudUpload, Flag, Handshake, Trophy, UserCheck, Wallet } from 'lucide-react';
import { DateTime } from 'luxon';
import { cn } from '@/shared/lib/cn';
import { useSession } from '@/shared/auth/session';
import { useGate } from '@/shared/feature/useGate';
import { dashboardWidgets } from '@/shared/feature/registry';
import { useUi } from '@/shared/lib/ui-store';
import { formatDate, formatMoneyCompact, formatNumber, formatPercent, formatTime, formatWeekday, pickText } from '@/shared/lib/format';
import { DHAKA } from '@/shared/lib/time';
import { PageHeader } from '@/shared/ui/page';
import { KpiCard } from '@/shared/ui/kpi-card';
import { Card, CardHeader } from '@/shared/ui/card';
import { ErrorBanner, Skeleton, EmptyState } from '@/shared/ui/feedback';
import { MoneyText } from '@/shared/ui/money';
import { Avatar } from '@/shared/ui/primitives';
import { useCollectionDays, useOverview, useStaffToday } from '../api/dashboard';
import { fillDays, monthCompare } from '../model/overview';
import { todayDhaka } from '@/shared/lib/time';
import { useMemo } from 'react';
import { AlertsCard, AttendanceCard, BranchesCard, LeadersCard, ModulesOffCard, MonthCard, PayStateCard, PromiseCard, TrendCard } from '../components/sections';
import { OutcomeCard, PeriodCollectionsCard, ProspectsCard, PromiseOutcomeCard, RequestsCard, TopStaffCard } from '../components/period';
import { DateRangeFilter, useDateRange } from '@/shared/ui/date-range-filter';
import { PAST_PRESETS } from '@/shared/lib/date-range';


const METHOD_TOKEN: Record<string, string> = { cash: 'bg-pay-cash', bkash: 'bg-pay-bkash', nagad: 'bg-pay-nagad', rocket: 'bg-pay-rocket', bank_transfer: 'bg-pay-bank', other_mobile: 'bg-pay-other' };

export function OverviewPage() {
  const { t } = useTranslation('dashboard');
  const user = useSession((s) => s.user);
  const locale = useUi((s) => s.locale);
  useUi((s) => s.bnDigits);
  const gate = useGate();
  // FR-W-064: the period of the statistics sections (today's figures and the month charts do not follow it)
  const range = useDateRange({ presets: PAST_PRESETS, fallback: 'month', reset: [] });
  const q = useOverview(range);
  const d = q.data;
  const hour = DateTime.now().setZone(DHAKA).hour;
  const greet = hour < 12 ? 'morning' : hour < 17 ? 'afternoon' : 'evening';
  const firstName = pickText(user?.name, locale).split(' ').slice(0, locale === 'bn' ? 2 : 1).join(' ');
  const trend = d?.trend7d ?? [];
  const target = d?.collected?.targetPoisha ?? 0;
  const progress = target ? (d?.collected?.totalPoisha ?? 0) / target : null;
  // FR-COL-015: visit targets are measured in visit credit (joint visits weighted)
  const visitTarget = d?.visits?.target ?? 0;
  const visitCredit = d?.visits?.credit ?? 0;
  const num = (n: number) => formatNumber(n, { decimals: Number.isInteger(n) ? 0 : 1 });
  const widgets = dashboardWidgets(gate);
  const conflicts = (d?.exceptions?.conflicts ?? 0) + (d?.exceptions?.postingFailed ?? 0);
  const todayIso = d?.date ?? '';
  const daysQ = useCollectionDays();
  const today = todayDhaka();
  const days = useMemo(() => (daysQ.data ? fillDays(daysQ.data.collection, daysQ.data.from ?? today, today) : []), [daysQ.data, today]);
  const month = useMemo(() => (daysQ.data ? monthCompare(days, today) : null), [daysQ.data, days, today]);
  const att = d?.attendance;
  const v145 = !!d?.collections;
  const attAll = (att?.present ?? 0) + (att?.absent ?? 0);
  const on = { collections: gate.flag('module.collections'), cash: gate.flag('module.cash'), customers: gate.flag('module.customers'), promises: gate.flag('module.promises'), attendance: gate.flag('module.attendance'), tags: gate.flag('module.tags') };

  return (
    <>
      <PageHeader title={t(`greeting.${greet}`, { name: firstName })} asOf={d?.erp?.lastSuccessAt}>
        {todayIso && <span>{formatWeekday(todayIso)}, {formatDate(todayIso)}</span>}
      </PageHeader>

      {q.error ? <ErrorBanner error={q.error} onRetry={() => q.refetch()} className="mb-4" /> : null}

      <ModulesOffCard />

      {/* A6: a KPI shows only when its module is on (CLAUDE.md §2.5: every feature is hidden when OFF) */}
      <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 sm:gap-4 lg:grid-cols-4" data-testid="kpi-strip">
        {on.collections && (
          <KpiCard
            kpi="collected"
            loading={q.isLoading}
            failed={!!q.error && !d}
            label={t('collectedToday')}
            icon={Wallet}
            href={`/collections/?from=${todayIso}&to=${todayIso}`}
            value={<MoneyText poisha={d?.collected?.totalPoisha ?? 0} />}
            sub={progress != null ? t('ofTarget', { pct: formatPercent(progress), target: formatMoneyCompact(target) }) : undefined}
            progress={progress}
            trend={trend.map((p) => p.collectedPoisha ?? 0)}
            footer={
              visitTarget
                ? `${t('receipts', { n: formatNumber(d?.collected?.count ?? 0) })} · ${t('visitTarget', { credit: num(visitCredit), target: num(visitTarget) })}`
                : t('receipts', { n: formatNumber(d?.collected?.count ?? 0) })
            }
          />
        )}
        {on.collections && (
          <KpiCard
            kpi="month"
            loading={daysQ.isLoading}
            failed={!!daysQ.error && !days.length}
            label={t('monthToDate')}
            icon={CalendarRange}
            href="/collections/?range=month"
            value={<MoneyText poisha={month?.monthToDate ?? 0} />}
            sub={month ? t('vsLastMonth', { amount: formatMoneyCompact(month.lastMonthSameDays) }) : undefined}
            delta={month?.delta ?? null}
            deltaLabel={t('sameDaysLastMonth')}
            trend={days.slice(-14).map((x) => x.total)}
          />
        )}
        {on.collections && (
          <KpiCard
            kpi="pendingErp"
            loading={q.isLoading}
            failed={!!q.error && !d}
            label={t('pendingErp')}
            icon={CloudUpload}
            href="/collections/?status=received&range=30d"
            value={formatNumber(d?.erp?.outboxPending ?? 0)}
            sub={t('pendingErpSub')}
            tone={(d?.erp?.outboxFailed ?? 0) > 0 ? 'attention' : 'default'}
            footer={(d?.erp?.outboxFailed ?? 0) > 0 ? <span className="font-medium text-danger">{t('failedN', { n: formatNumber(d?.erp?.outboxFailed ?? 0) })}</span> : <AsOfText at={d?.erp?.lastSuccessAt} />}
          />
        )}
        {on.cash && (
          <KpiCard
            kpi="cash"
            loading={q.isLoading}
            failed={!!q.error && !d}
            label={t('cashOnHand')}
            icon={Banknote}
            href="/cash/"
            value={<MoneyText poisha={d?.cash?.onHandPoisha ?? 0} />}
            sub={t('cashOnHandSub')}
            tone={(d?.cash?.overLimitStaff ?? 0) > 0 ? 'attention' : 'default'}
            footer={(d?.cash?.overLimitStaff ?? 0) > 0 ? <span className="font-medium text-danger">{t('overLimit', { n: formatNumber(d?.cash?.overLimitStaff ?? 0) })}</span> : undefined}
          />
        )}
        {on.customers && (
          <KpiCard
            kpi="overdue"
            loading={q.isLoading}
            failed={!!q.error && !d}
            label={t('overdue')}
            icon={AlarmClock}
            href="/customers/?filter=overdue"
            value={formatNumber(d?.overdue?.customers ?? 0)}
            sub={t('overdueAmount', { amount: formatMoneyCompact(d?.overdue?.amountPoisha ?? 0) })}
            footer={<AsOfText at={d?.erp?.lastSuccessAt} />}
          />
        )}
        {on.promises && (
          <KpiCard
            kpi="promised"
            loading={q.isLoading}
            failed={!!q.error && !d}
            label={t('promisedToday')}
            icon={Handshake}
            href="/customers/?filter=promised_today"
            value={formatNumber(d?.promises?.dueToday ?? 0)}
            sub={t('promisedSub', { n: formatNumber(d?.promises?.brokenYesterday ?? 0) })}
          />
        )}
        {on.attendance && (
          <KpiCard
            kpi="attendance"
            loading={q.isLoading}
            failed={!!q.error && !d}
            label={t('attendance')}
            icon={UserCheck}
            href="/attendance/"
            value={attAll ? `${formatNumber(att?.present ?? 0)}/${formatNumber(attAll)}` : formatNumber(att?.present ?? 0)}
            sub={t('attendanceSub', { late: formatNumber(att?.late ?? 0), absent: formatNumber(att?.absent ?? 0) })}
            progress={attAll ? (att?.present ?? 0) / attAll : null}
            tone={(att?.absent ?? 0) > 0 && attAll && (att?.absent ?? 0) / attAll > 0.2 ? 'attention' : 'default'}
          />
        )}
        {on.customers && on.tags && (
          <KpiCard
            kpi="bad"
            loading={q.isLoading}
            failed={!!q.error && !d}
            label={t('badSuggested')}
            icon={Flag}
            href="/customers/?filter=bad_suggested"
            value={formatNumber(d?.overdue?.badSuggested ?? 0)}
            sub={t('badSub', { n: formatNumber(d?.overdue?.tagged ?? 0) })}
          />
        )}
      </div>

      {/* A6: what needs a look comes right after the figures, before the charts */}
      <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-12">
        <AlertsCard className="xl:col-span-5" pinsNow={d?.pinApprovals?.count} conflicts={conflicts} overLimit={d?.cash?.overLimitStaff ?? 0} erpFailed={d?.erp?.outboxFailed ?? 0} erpPending={d?.erp?.outboxPending ?? 0} />
        <MonthCard className="xl:col-span-7" m={month} loading={daysQ.isLoading} failed={!!daysQ.error} />
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-12">
        <TrendCard className="xl:col-span-8" days={days} loading={daysQ.isLoading} error={daysQ.error} onRetry={() => daysQ.refetch()} />
        <MethodMix loading={q.isLoading} total={d?.collected?.totalPoisha ?? 0} cash={d?.collected?.cashPoisha ?? 0} mobile={d?.collected?.mobilePoisha ?? 0} date={todayIso} erp={d?.erp} />
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {gate.flag('module.customers') && <PayStateCard asOf={d?.erp?.lastSuccessAt} fromOverview={d?.payStates?.length ? d.payStates : null} />}
        {gate.flag('module.attendance') && <AttendanceCard a={d?.attendance} halfDay={d?.attendanceToday?.halfDay?.count} loading={q.isLoading} />}
        {gate.flag('module.promises') && !v145 && <PromiseCard dueToday={d?.promises?.dueToday ?? 0} keptToday={d?.promises?.keptToday ?? 0} brokenYesterday={d?.promises?.brokenYesterday ?? 0} />}
        {v145 && <ProspectsCard d={d} loading={q.isLoading} showProspects={gate.flag('module.prospects') && gate.can('prospect.view')} showCowork={gate.flag('module.cowork')} />}
        {gate.flag('module.requests') && gate.can('request.view') && <RequestsCard d={d} loading={q.isLoading} />}
      </div>

      {v145 && (
        <section className="mt-8" aria-labelledby="period-title" data-testid="period">
          <div className="mb-3 flex flex-wrap items-end justify-between gap-3 border-b border-line pb-3">
            <div>
              <h2 id="period-title" className="text-lg font-semibold text-fg">{t('period.title')}</h2>
              <p className="text-sm text-fg-tertiary">{t('period.sub')}</p>
            </div>
            <DateRangeFilter value={range} onChange={range.set} label={t('period.title')} />
          </div>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {gate.flag('module.collections') && <PeriodCollectionsCard d={d} loading={q.isLoading || q.isPlaceholderData} />}
            {gate.flag('module.visits') && <OutcomeCard d={d} loading={q.isLoading || q.isPlaceholderData} />}
            {gate.flag('module.promises') && <PromiseOutcomeCard d={d} loading={q.isLoading || q.isPlaceholderData} />}
          </div>
        </section>
      )}

      <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-12">
        <StaffToday className="xl:col-span-7" />
        {v145 ? <TopStaffCard className="xl:col-span-5" d={d} loading={q.isLoading || q.isPlaceholderData} /> : <LeadersCard className="xl:col-span-5" />}
      </div>

      <BranchesCard className="mt-4" />

      {widgets.length > 0 && (
        <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-12">
          {widgets.map((w) => (
            <div key={w.id} className={cn(w.span === 12 ? 'xl:col-span-12' : 'xl:col-span-6')}>
              <w.component />
            </div>
          ))}
        </div>
      )}
    </>
  );
}

function AsOfText({ at }: { at?: string | null }) {
  const { t } = useTranslation('dashboard');
  return at ? <span>{t('asOf', { time: formatTime(at) })}</span> : null;
}

function MethodMix({ loading, total, cash, mobile, date, erp }: { loading: boolean; total: number; cash: number; mobile: number; date: string; erp?: { lastSuccessAt?: string; outboxPending?: number; outboxFailed?: number } }) {
  const { t } = useTranslation('dashboard');
  const { t: tc } = useTranslation();
  const parts = [
    { key: 'cash', value: cash },
    { key: 'mobile', value: mobile },
  ];
  return (
    <Card className="flex flex-col xl:col-span-4">
      <CardHeader title={t('mixTitle')} subtitle={t('mixSub')} />
      <div className="flex-1 p-4">
        {loading ? (
          <Skeleton className="h-24 w-full" />
        ) : total === 0 ? (
          <EmptyState icon={Wallet} title={t('noCollections')} className="py-6" />
        ) : (
          <>
            <div className="flex h-3 gap-0.5 overflow-hidden rounded-xs" role="img" aria-label={parts.map((p) => `${p.key} ${formatPercent(p.value / total)}`).join(', ')}>
              {parts.filter((p) => p.value > 0).map((p) => (
                <div key={p.key} className={cn('h-full first:rounded-s-xs last:rounded-e-xs', p.key === 'cash' ? METHOD_TOKEN.cash : METHOD_TOKEN.bkash)} style={{ width: `${(p.value / total) * 100}%` }} />
              ))}
            </div>
            <ul className="mt-4 space-y-2.5">
              {parts.map((p) => (
                <li key={p.key}>
                  <Link href={`/collections/?from=${date}&to=${date}&method=${p.key === 'cash' ? 'cash' : 'non_cash'}`} className="flex items-center gap-2.5 rounded-sm text-base hover:text-primary">
                    <span className={cn('size-2.5 rounded-full', p.key === 'cash' ? METHOD_TOKEN.cash : METHOD_TOKEN.bkash)} aria-hidden />
                    <span className="flex-1">{p.key === 'cash' ? tc('method.cash') : `${tc('method.bkash')} · ${tc('method.nagad')} · ${tc('method.rocket')}`}</span>
                    <span className="tabular text-fg-tertiary">{formatPercent(p.value / total)}</span>
                    <MoneyText poisha={p.value} className="w-28 text-end font-medium" />
                  </Link>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
      <div className="border-t border-line bg-surface-subtle px-4 py-3">
        <div className="text-sm font-semibold text-fg">{t('erpCard')}</div>
        <p className="mt-0.5 text-xs text-fg-tertiary">{t('erpBody')}</p>
        <dl className="mt-3 grid grid-cols-3 gap-2 text-sm">
          <div>
            <dt className="text-xs text-fg-tertiary">{t('lastSync')}</dt>
            <dd className="tabular font-medium">{erp?.lastSuccessAt ? formatTime(erp.lastSuccessAt) : '—'}</dd>
          </div>
          <div>
            <dt className="text-xs text-fg-tertiary">{t('waiting')}</dt>
            <dd className="tabular font-medium text-st-pending">{formatNumber(erp?.outboxPending ?? 0)}</dd>
          </div>
          <div>
            <dt className="text-xs text-fg-tertiary">{t('failed')}</dt>
            <dd className={cn('tabular font-medium', (erp?.outboxFailed ?? 0) > 0 ? 'text-danger' : '')}>{formatNumber(erp?.outboxFailed ?? 0)}</dd>
          </div>
        </dl>
      </div>
    </Card>
  );
}

function StaffToday({ className }: { className?: string }) {
  const { t } = useTranslation('dashboard');
  const gate = useGate();
  const q = useStaffToday();
  const rows = q.data ?? [];
  const goal = (r: (typeof rows)[number]) => r.targetToDatePoisha ?? r.targetPoisha ?? 0;
  const max = Math.max(1, ...rows.map((r) => Math.max(r.collectedPoisha?.total ?? 0, goal(r))));
  const board = gate.can('report.view') && gate.flag('module.reports');
  return (
    <Card className={cn('overflow-hidden', className)}>
      <CardHeader
        title={t('leaderTitle')}
        subtitle={t('leaderSub')}
        actions={board ? <Link href="/leaderboard/?period=day" className="inline-flex min-h-11 items-center gap-1.5 rounded-md px-2 text-sm font-medium text-primary hover:bg-surface-hover"><Trophy className="size-4" aria-hidden />{t('leaderboard')}</Link> : undefined}
      />
      {q.error ? <ErrorBanner error={q.error} onRetry={() => q.refetch()} className="m-3" /> : null}
      <div className="scrollbar-thin max-h-[420px] overflow-y-auto">
        <table className="w-full text-sm">
          <thead className="sticky top-0 z-[1] bg-surface-subtle">
            <tr className="text-xs text-fg-secondary">
              <th scope="col" className="px-4 py-2 text-start font-semibold">{t('staff')}</th>
              <th scope="col" className="hidden px-3 py-2 text-start font-semibold sm:table-cell">{t('target')}</th>
              <th scope="col" className="px-3 py-2 text-end font-semibold">{t('count')}</th>
              <th scope="col" className="px-4 py-2 text-end font-semibold">{t('collected')}</th>
            </tr>
          </thead>
          <tbody>
            {q.isLoading
              ? Array.from({ length: 6 }).map((_, i) => (
                  <tr key={i} className="border-t border-line">
                    <td className="px-4 py-3" colSpan={4}><Skeleton className="h-4" /></td>
                  </tr>
                ))
              : rows.map((r) => {
                  const total = r.collectedPoisha?.total ?? 0;
                  const pct = goal(r) ? total / goal(r) : 0;
                  return (
                    <tr key={r.userId} className="border-t border-line hover:bg-surface-hover">
                      <td className="px-4 py-2.5">
                        <Link href={`/collections/?collectorId=${r.userId}&from=${r.period}&to=${r.period}`} className="flex items-center gap-2.5 hover:text-primary">
                          <Avatar name={r.name ?? ''} className="size-7" />
                          <span className="truncate font-medium">{r.name}</span>
                        </Link>
                      </td>
                      <td className="hidden w-[38%] px-3 py-2.5 sm:table-cell">
                        <div className="relative h-1.5 rounded-full bg-surface-hover" role="img" aria-label={formatPercent(pct)}>
                          <div className={cn('h-full rounded-full', pct >= 1 ? 'bg-success' : 'bg-primary')} style={{ width: `${Math.min(100, (total / max) * 100)}%` }} />
                          {goal(r) ? <span className="absolute -top-1 h-3.5 w-0.5 rounded-full bg-fg-tertiary" style={{ left: `${(goal(r) / max) * 100}%` }} aria-hidden /> : null}
                        </div>
                      </td>
                      <td className="tabular px-3 py-2.5 text-end text-fg-secondary">{formatNumber(r.collectionsCount ?? 0)}</td>
                      <td className="px-4 py-2.5 text-end font-medium"><MoneyText poisha={total} /></td>
                    </tr>
                  );
                })}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
