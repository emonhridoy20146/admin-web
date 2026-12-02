'use client';
import Link from 'next/link';
import { useTranslation } from 'react-i18next';
import { ChevronLeft, ChevronRight, CloudOff, Link2Off, Lock, PowerOff } from 'lucide-react';
import { useGate } from '@/shared/feature/useGate';
import { formatMonth } from '@/shared/lib/format';
import { useUi } from '@/shared/lib/ui-store';
import { todayDhaka } from '@/shared/lib/time';
import { Badge } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';
import { EmptyState, ErrorBanner, Skeleton } from '@/shared/ui/feedback';
import { AsOf } from '@/shared/ui/page';
import { useHrAttendance, useHrPayslips, useHrPerformance, useHrRules, useHrSwitch, useIsSuperAdmin } from '../api/hr';
import { isErpDown, isHrOff, isNotLinked, monthOf, shiftMonth } from '../model/hr';

/**
 * FR-W-081: 403 FEATURE_DISABLED (setting `erp.hrSync` off). A super admin sees a short note and where to turn it on;
 * everyone else sees nothing of the HR screens.
 */
export function HrOffNote({ compact }: { compact?: boolean }) {
  const { t } = useTranslation('hr');
  const gate = useGate();
  const sa = useIsSuperAdmin();
  if (!sa) return compact ? null : <EmptyState icon={PowerOff} title={t('off.unavailable')} />;
  return (
    <div role="status" data-testid="hr-off" className="flex items-start gap-3 rounded-md border border-line bg-surface-hover px-4 py-3 text-sm">
      <PowerOff className="mt-0.5 size-4 shrink-0 text-fg-tertiary" aria-hidden />
      <div className="min-w-0 space-y-1">
        <p className="font-semibold text-fg">{t('off.title')}</p>
        <p className="text-fg-secondary">{t('off.body')}</p>
        {gate.can('settings.manage') && (
          <Link href="/admin/settings/" className="inline-flex min-h-11 items-center font-medium text-primary hover:underline sm:min-h-0">{t('off.settings')}</Link>
        )}
      </div>
    </div>
  );
}

/** 409 NOT_LINKED_TO_ERP: the person has no ERP employee; whoever may edit users gets the link to the user form. */
export function NotLinkedNote({ userId }: { userId: string }) {
  const { t } = useTranslation('hr');
  const gate = useGate();
  return (
    <div role="status" data-testid="hr-not-linked" className="flex items-start gap-3 rounded-md border border-warning/40 bg-warning-bg px-4 py-3 text-sm">
      <Link2Off className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden />
      <div className="min-w-0 space-y-1">
        <p className="font-semibold text-fg">{t('notLinked.title')}</p>
        <p className="text-fg-secondary">{t('notLinked.body')}</p>
        {gate.can('user.manage') && (
          <Link href={`/admin/users/?drawer=user:${userId}`} className="inline-flex min-h-11 items-center font-medium text-primary hover:underline sm:min-h-0">{t('notLinked.link')}</Link>
        )}
      </div>
    </div>
  );
}

/** Loading, switched off, not linked, ERP down, other errors — then the content. */
export function HrState<T>({ q, userId, children, skeleton = 3 }: { q: { data: T | undefined; error: unknown; isLoading: boolean; refetch: () => unknown }; userId?: string; children: (data: T) => React.ReactNode; skeleton?: number }) {
  const { t } = useTranslation('hr');
  if (q.isLoading)
    return (
      <div className="space-y-2" aria-busy>
        {Array.from({ length: skeleton }, (_, i) => <Skeleton key={i} className="h-12 w-full" />)}
      </div>
    );
  if (q.error && !q.data) {
    if (isHrOff(q.error)) return <HrOffNote />;
    if (userId && isNotLinked(q.error)) return <NotLinkedNote userId={userId} />;
    if (isErpDown(q.error))
      return (
        <div className="space-y-2">
          <p className="flex items-center gap-2 text-sm text-fg-secondary"><CloudOff className="size-4 text-warning" aria-hidden />{t('erpDown')}</p>
          <ErrorBanner error={q.error} onRetry={() => q.refetch()} />
        </div>
      );
    return <ErrorBanner error={q.error} onRetry={() => q.refetch()} />;
  }
  if (!q.data) return null;
  return <>{children(q.data)}</>;
}

/** "from the ERP · as of 10:42 · last ERP data · payroll finalized" above any ERP-derived number (FR-W-007). */
export function ErpSourceLine({ source, reason, erpFetchedAt, stale, locked }: { source?: 'erp' | 'local'; reason?: string | null; erpFetchedAt: string | null; stale: boolean; locked?: boolean }) {
  const { t } = useTranslation('hr');
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm" data-testid="hr-source">
      {source && <Badge tone={source === 'erp' ? 'info' : 'warning'} testId="hr-source-badge" status={source}>{t(`source.${source}`)}</Badge>}
      {source === 'local' && reason && <span className="text-fg-secondary">{t(`reason.${reason}`, { defaultValue: reason })}</span>}
      {erpFetchedAt && <AsOf at={erpFetchedAt} />}
      {stale && <Badge tone="warning">{t('stale')}</Badge>}
      {locked && <Badge tone="neutral" icon={Lock}>{t('locked')}</Badge>}
    </div>
  );
}

/** ‹ November 2026 › — never past the current month (or the next one, for setting targets ahead). */
export function MonthStepper({ month, onChange, allowNext }: { month: string; onChange: (m: string) => void; allowNext?: boolean }) {
  const { t } = useTranslation('hr');
  useUi((s) => s.locale);
  const max = allowNext ? shiftMonth(monthOf(todayDhaka()), 1) : monthOf(todayDhaka());
  return (
    <div className="inline-flex items-center gap-1" role="group" aria-label={t('month.label')}>
      <Button variant="ghost" size="icon" className="max-sm:size-11" aria-label={t('month.prev')} onClick={() => onChange(shiftMonth(month, -1))}>
        <ChevronLeft className="size-4 rtl:rotate-180" aria-hidden />
      </Button>
      <span className="min-w-32 text-center text-sm font-semibold text-fg" aria-live="polite" data-testid="hr-month">{formatMonth(month)}</span>
      <Button variant="ghost" size="icon" className="max-sm:size-11" aria-label={t('month.next')} disabled={month >= max} onClick={() => onChange(shiftMonth(month, 1))}>
        <ChevronRight className="size-4 rtl:rotate-180" aria-hidden />
      </Button>
    </div>
  );
}

/**
 * The staff drawer's HR tabs hide themselves once field-api says HR is off. The probe is the cheapest answer this
 * user may read for the person (same query key as the tab, so it is not fetched twice).
 */
export function useHrProbeOff(userId: string): boolean {
  const gate = useGate();
  const month = monthOf(todayDhaka());
  const att = gate.can('attendance.view');
  const pay = !att && gate.can('payroll.view');
  const perf = !att && !pay && gate.can('target.view');
  const rules = !att && !pay && !perf && gate.can('attendance.manage');
  useHrAttendance(userId, month, att);
  useHrPayslips(userId, month, pay);
  useHrPerformance(userId, month, perf);
  useHrRules(userId, rules);
  return useHrSwitch((s) => s.off);
}
