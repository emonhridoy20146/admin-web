'use client';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ExternalLink, FileX, HandCoins } from 'lucide-react';
import { cn } from '@/shared/lib/cn';
import { erpWebUrl } from '@/shared/api/config';
import { formatDate, formatDateTime, formatMoney, formatNumber } from '@/shared/lib/format';
import { todayDhaka } from '@/shared/lib/time';
import { useUi } from '@/shared/lib/ui-store';
import type { StaffTabProps } from '@/shared/feature/types';
import { StatusBadge } from '@/shared/ui/badge';
import { EmptyState } from '@/shared/ui/feedback';
import { MoneyText } from '@/shared/ui/money';
import { useHrPayslips } from '../api/hr';
import { additionLines, componentLabel, deductionLines, monthOf, payState, shiftMonth, type HrPayslip } from '../model/hr';
import { ErpSourceLine, HrState, MonthStepper, NotLinkedNote } from './hr-common';
import { OwnerRules } from './owner-rules';

const days = (n: number) => formatNumber(n, { decimals: Number.isInteger(n) ? 0 : 1 });

/** "Edited in the ERP" with a link when the ERP's address is configured (payroll is read-only here). */
export function ErpEditNote() {
  const { t } = useTranslation('hr');
  const url = erpWebUrl();
  return (
    <p className="flex flex-wrap items-center gap-x-2 text-xs text-fg-tertiary">
      {t('payslip.readOnly')}
      {url && (
        <a href={url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-1 font-medium text-primary hover:underline sm:min-h-0">
          {t('payslip.openErp')}
          <ExternalLink className="size-3.5" aria-hidden />
        </a>
      )}
    </p>
  );
}

/** FR-W-081 tab "Salary": the ERP payslip of a month, every deduction explained as "৳ per day × days". */
export function HrPayslipTab({ userId }: StaffTabProps) {
  const { t } = useTranslation('hr');
  useUi((s) => s.locale);
  // the last finished month is what the office looks at first
  const [month, setMonth] = useState(() => shiftMonth(monthOf(todayDhaka()), -1));
  const q = useHrPayslips(userId, month);
  return (
    <div className="space-y-4" data-testid="hr-payslip">
      <MonthStepper month={month} onChange={setMonth} />
      <HrState q={q} userId={userId}>
        {(p) => (
          <>
            <ErpSourceLine erpFetchedAt={p.erpFetchedAt} stale={p.stale} />
            {!p.linked ? <NotLinkedNote userId={userId} /> : p.items.length ? p.items.map((s, i) => <Payslip key={i} s={s} />) : <EmptyState icon={FileX} title={t('payslip.none')} />}
            <ErpEditNote />
            <OwnerRules only={['perDay', 'absent', 'bigLate', 'smallLates', 'offDayDuty', 'overtime']} />
          </>
        )}
      </HrState>
    </div>
  );
}

function Line({ label, sub, poisha, sign, strong, testId }: { label: React.ReactNode; sub?: React.ReactNode; poisha: number; sign?: '-' | '+'; strong?: boolean; testId?: string }) {
  return (
    <div className="flex items-start justify-between gap-3 py-1.5" data-testid={testId}>
      <span className="min-w-0">
        <span className={cn('block', strong ? 'font-semibold text-fg' : 'text-fg-secondary')}>{label}</span>
        {sub && <span className="tabular block text-xs text-fg-tertiary">{sub}</span>}
      </span>
      <span className={cn('tabular shrink-0', strong ? 'text-md font-semibold text-fg' : sign === '-' ? 'text-danger' : sign === '+' ? 'text-success' : 'text-fg')}>
        {sign === '-' && poisha ? '−' : sign === '+' && poisha ? '+' : ''}
        {formatMoney(poisha)}
      </span>
    </div>
  );
}

function Payslip({ s }: { s: HrPayslip }) {
  const { t } = useTranslation('hr');
  const ded = deductionLines(s);
  const add = additionLines(s);
  return (
    <article className="space-y-3 rounded-md border border-line px-4 py-3.5 text-sm" data-testid="hr-payslip-item" data-status={s.status}>
      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge status={`payslip_${s.status}`} testId="hr-payslip-status" />
        <StatusBadge status={payState(s)} testId="hr-pay-state" />
        {s.finalizedAt && <span className="text-xs text-fg-tertiary">{t('payslip.finalizedAt', { at: formatDateTime(s.finalizedAt) })}</span>}
      </div>

      <section aria-label={t('payslip.components')}>
        <h4 className="text-xs font-semibold tracking-wide text-fg-tertiary uppercase">{t('payslip.components')}</h4>
        <div className="divide-y divide-line">
          {s.components.map((c) => <Line key={c.key} label={componentLabel(c.key) ? t(componentLabel(c.key)!) : c.key} poisha={c.amountPoisha} />)}
          <Line label={t('payslip.gross')} poisha={s.grossPoisha} strong testId="hr-gross" />
        </div>
        <p className="mt-1 text-xs text-fg-tertiary" data-testid="hr-per-day">{t('payslip.perDay', { rate: formatMoney(s.perDayRatePoisha), gross: formatMoney(s.grossPoisha) })}</p>
      </section>

      <section aria-label={t('payslip.deductions')}>
        <h4 className="text-xs font-semibold tracking-wide text-fg-tertiary uppercase">{t('payslip.deductions')}</h4>
        {ded.length ? (
          <div className="divide-y divide-line">
            {ded.map((l) => (
              <Line key={l.key} testId={`hr-ded-${l.key}`} sign="-" poisha={l.amountPoisha} label={t(`payslip.ded.${l.key}`)} sub={t('payslip.times', { rate: formatMoney(l.ratePoisha), days: days(l.days) })} />
            ))}
            {s.deductions.capped && <p className="py-1.5 text-xs text-warning">{t('payslip.capped', { total: formatMoney(s.deductions.totalPoisha), applied: formatMoney(s.deductions.appliedPoisha) })}</p>}
            <Line label={t('payslip.dedTotal')} sign="-" poisha={s.deductions.appliedPoisha} />
          </div>
        ) : (
          <p className="py-1.5 text-fg-tertiary">{t('payslip.noDeductions')}</p>
        )}
      </section>

      {add.length > 0 && (
        <section aria-label={t('payslip.additions')}>
          <h4 className="text-xs font-semibold tracking-wide text-fg-tertiary uppercase">{t('payslip.additions')}</h4>
          <div className="divide-y divide-line">
            {add.map((l) => (
              <Line key={l.key} testId={`hr-add-${l.key}`} sign="+" poisha={l.amountPoisha} label={t(`payslip.add.${l.key}`)} sub={l.key === 'offDayPay' && s.attendance.offDayDuties > 0 ? t('payslip.offDays', { n: days(s.attendance.offDayDuties) }) : undefined} />
            ))}
          </div>
        </section>
      )}

      {(s.advance.deductionPoisha > 0 || s.advance.outstandingPoisha > 0) && (
        <section aria-label={t('payslip.advance')}>
          <h4 className="text-xs font-semibold tracking-wide text-fg-tertiary uppercase">{t('payslip.advance')}</h4>
          <Line label={t('payslip.advanceCut')} sign="-" poisha={s.advance.deductionPoisha} sub={t('payslip.advanceLeft', { outstanding: formatMoney(s.advance.outstandingPoisha), carried: formatMoney(s.advance.carriedForwardPoisha) })} testId="hr-advance-cut" />
        </section>
      )}

      <div className="divide-y divide-line border-t border-line-strong">
        <Line label={t('payslip.net')} poisha={s.netPoisha} strong testId="hr-net" />
        <Line label={t('payslip.paid')} poisha={s.paidPoisha} />
        <Line label={t('payslip.unpaid')} poisha={s.unpaidPoisha} testId="hr-unpaid" />
      </div>
      {s.updatedAt && <p className="text-xs text-fg-tertiary">{t('payslip.updatedAt', { at: formatDateTime(s.updatedAt) })}</p>}
    </article>
  );
}

/** FR-W-081 tab "Advance": salary advances with the balance and the planned monthly cut (ERP figures). */
export function HrAdvanceTab({ userId }: StaffTabProps) {
  const { t } = useTranslation('hr');
  useUi((s) => s.locale);
  const month = monthOf(todayDhaka());
  const q = useHrPayslips(userId, month);
  return (
    <div className="space-y-4" data-testid="hr-advance">
      <HrState q={q} userId={userId}>
        {(p) => {
          const a = p.advances;
          if (!p.linked) return <NotLinkedNote userId={userId} />;
          return (
            <>
              <ErpSourceLine erpFetchedAt={p.erpFetchedAt} stale={p.stale} />
              <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-md border border-line bg-line [&>*]:bg-surface">
                {(
                  [
                    ['outstanding', a.outstandingPoisha],
                    ['advanced', a.advancedPoisha],
                    ['recovered', a.recoveredPoisha],
                    ['plannedNext', a.plannedNextDeductionPoisha],
                  ] as const
                ).map(([k, v]) => (
                  <div key={k} className="px-3.5 py-2.5" data-testid={`hr-adv-${k}`}>
                    <dt className="text-xs font-medium text-fg-tertiary">{t(`advance.${k}`)}</dt>
                    <dd><MoneyText poisha={v} className={cn('text-md font-semibold', k === 'outstanding' && v > 0 && 'text-warning')} /></dd>
                  </div>
                ))}
              </dl>
              {a.items.length ? (
                <ul className="divide-y divide-line overflow-hidden rounded-md border border-line" aria-label={t('advance.list')}>
                  {a.items.map((i) => (
                    <li key={i.id} className="flex items-start justify-between gap-3 px-3.5 py-2.5 text-sm" data-testid="hr-advance-item">
                      <span className="min-w-0">
                        <span className="block font-medium text-fg">{formatDate(i.date)}</span>
                        <span className="block text-xs text-fg-tertiary">{t('advance.perMonth', { amount: formatMoney(i.plannedMonthlyDeductionPoisha) })}</span>
                        {i.notes && <span className="block text-xs text-fg-secondary">{i.notes}</span>}
                      </span>
                      <MoneyText poisha={i.amountPoisha} className="shrink-0 font-semibold" />
                    </li>
                  ))}
                </ul>
              ) : (
                <EmptyState icon={HandCoins} title={t('advance.none')} />
              )}
              <ErpEditNote />
            </>
          );
        }}
      </HrState>
    </div>
  );
}
