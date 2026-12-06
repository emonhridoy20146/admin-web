'use client';
import { useTranslation } from 'react-i18next';
import Link from 'next/link';
import { AlertTriangle, Ban, Building2, CalendarClock, HandCoins, Hash, MapPin, Phone, Receipt, UserCheck, Users } from 'lucide-react';
import { cn } from '@/shared/lib/cn';
import { formatDate, formatDaySpan, formatNumber, pickText } from '@/shared/lib/format';
import { useUi } from '@/shared/lib/ui-store';
import { Badge } from '@/shared/ui/badge';
import { MoneyText } from '@/shared/ui/money';
import type { MfCustomer } from '../api/hooks';
import { pickName } from '../model/detail';
import { samityLabel, samityOf } from '../api/samity';
import { PAY_STATE, PayPinBadge, payLookOf } from './pay-pin-badge';
import { PinIcon } from '@/shared/map/pin-icon';

/** Who the member is, at a glance: name, code, member no., branch, assignee, status and pay state. */
export function MemberStatusRow({ c }: { c: MfCustomer }) {
  const { t } = useTranslation('mf-customers');
  const locale = useUi((s) => s.locale);
  useUi((s) => s.bnDigits);
  const assignee = pickName(c.assignee?.name, locale);
  return (
    <ul className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm text-fg-secondary" aria-label={t('d.glance')}>
      <li><PayPinBadge state={c.payState} /></li>
      {c.status === 'closed' ? <li><Badge tone="neutral" icon={Ban} testId="mf-closed-badge">{t('status.closed')}</Badge></li> : null}
      <li className="inline-flex items-center gap-1"><Hash className="size-4 text-fg-tertiary" aria-hidden /><span className="sr-only">{t('d.code')}: </span><span className="font-mono">{c.code}</span></li>
      {c.memberNo ? <li className="inline-flex items-center gap-1"><span className="text-fg-tertiary">{t('d.memberNo')}</span><span className="font-mono">{c.memberNo}</span></li> : null}
      <li className="inline-flex items-center gap-1"><Building2 className="size-4 text-fg-tertiary" aria-hidden /><span className="sr-only">{t('f.branch')}: </span>{c.branch.code} · {pickText(c.branch.name)}</li>
      <li className="inline-flex items-center gap-1" data-testid="mf-samity-head"><Users className="size-4 text-fg-tertiary" aria-hidden /><span className="text-fg-tertiary">{t('samity.label')}:</span> {samityLabel(samityOf(c)) || t('samity.notGiven')}</li>
      <li className="inline-flex items-center gap-1"><UserCheck className="size-4 text-fg-tertiary" aria-hidden /><span className="text-fg-tertiary">{t('assignee')}:</span> {assignee || t('unassign')}</li>
    </ul>
  );
}

/** The official figures come from the server; nothing on this strip is computed on the page. The first tile takes the pay state's colour (with its pin glyph and words). */
export function MemberFigures({ c, className }: { c: MfCustomer; className?: string }) {
  const { t } = useTranslation('mf-customers');
  useUi((s) => s.bnDigits);
  const tot = c.totals;
  const st = PAY_STATE[c.payState as keyof typeof PAY_STATE] ?? PAY_STATE.paidOff;
  const late = tot.arrearsPoisha > 0;
  return (
    <dl className={cn('grid grid-cols-2 gap-3 lg:grid-cols-[1.5fr_1fr_1fr_0.7fr]', className)} data-testid="mf-figures">
      <div className={cn('col-span-2 min-w-0 rounded-md border border-line px-4 py-3 lg:col-span-1', st.cls)} data-testid="mf-outstanding-card">
        <dt className="flex items-center gap-1.5 text-sm font-medium"><PinIcon look={payLookOf(c.payState)} size={16} />{t('d.officialOutstanding')}</dt>
        <dd className="tabular mt-1"><MoneyText poisha={tot.outstandingPoisha} className="text-2xl font-bold" /><span className="block text-xs">{t('d.officialHint')} · {t(`pay.${c.payState}`, { defaultValue: c.payState })}</span></dd>
      </div>
      <div className={cn('min-w-0 rounded-md border px-4 py-3', late ? 'border-danger bg-danger-bg text-danger' : 'border-line bg-surface')}>
        <dt className="text-sm font-medium">{late ? <span className="inline-flex items-center gap-1"><AlertTriangle className="size-4" aria-hidden />{t('f.arrears')}</span> : t('f.arrears')}</dt>
        <dd className="tabular mt-1"><MoneyText poisha={tot.arrearsPoisha} className="text-xl font-semibold" />{tot.daysOverdue > 0 ? <span className="block text-xs">{t('d.daysOverdue', { n: formatDaySpan(tot.daysOverdue) })}</span> : null}</dd>
      </div>
      <div className="min-w-0 rounded-md border border-line bg-surface px-4 py-3">
        <dt className="text-sm font-medium text-fg-tertiary">{t('d.nextDue')}</dt>
        <dd className="mt-1"><span className="inline-flex items-center gap-1 text-xl font-semibold"><CalendarClock className="size-4 text-fg-tertiary" aria-hidden />{tot.nextDueDate ? formatDate(tot.nextDueDate, { withYear: false }) : '—'}</span>{tot.dueTodayPoisha > 0 ? <span className="block text-xs font-medium text-info">{t('d.dueToday')}</span> : null}</dd>
      </div>
      <div className="col-span-2 min-w-0 rounded-md border border-line bg-surface px-4 py-3 lg:col-span-1">
        <dt className="text-sm font-medium text-fg-tertiary">{t('d.activeLoans')}</dt>
        <dd className="mt-1 text-xl font-semibold">{formatNumber(tot.activeLoans)}</dd>
      </div>
    </dl>
  );
}

/** Shortcuts an office user reaches for: call the member, open the live loan, the pin, the receipts. */
export function QuickActions({ c, onTab }: { c: MfCustomer; onTab: (tab: string) => void }) {
  const { t } = useTranslation('mf-customers');
  const phone = c.phones.find((p) => p.of === 'customer')?.number ?? c.phone;
  const live = c.loans.find((l) => l.status === 'active');
  const base = 'inline-flex h-10 items-center gap-1.5 rounded-sm px-3 text-sm font-medium shadow-e1 [@media(pointer:coarse)]:h-11';
  const calm = `${base} border border-line-strong bg-surface text-fg hover:bg-surface-hover`;
  return (
    <nav aria-label={t('d.quick')} className="mb-4 flex flex-wrap gap-2 print:hidden" data-testid="mf-quick">
      <a href={`tel:${phone}`} className={`${base} bg-success text-white hover:opacity-90`}><Phone className="size-4" aria-hidden />{t('d.call')}</a>
      {live ? <Link href={`/mf/loans/view/?id=${live.id}`} className={calm}><HandCoins className="size-4" aria-hidden />{t('d.openLoan')}</Link> : null}
      <button type="button" className={calm} onClick={() => onTab('collections')}><Receipt className="size-4" aria-hidden />{t('tabs.collections')}</button>
      <button type="button" className={calm} onClick={() => onTab('pin')}><MapPin className="size-4" aria-hidden />{t('tabs.pin')}</button>
    </nav>
  );
}
