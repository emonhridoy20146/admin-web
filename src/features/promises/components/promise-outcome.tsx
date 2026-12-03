'use client';
import { useTranslation } from 'react-i18next';
import { formatDate, formatDateTime, formatMonth, formatNumber } from '@/shared/lib/format';
import { MoneyText } from '@/shared/ui/money';
import { Badge, StatusBadge } from '@/shared/ui/badge';
import type { PromiseHistoryItem, PromiseMonth } from '../api/promises';
import { makerOf, otherOwner, personLine } from '../model/who';

/**
 * FR-W-084 (contract 1.64.0): who made a promise ("name · branch code") and, when someone else owns the customer, the
 * owner under it.
 */
export function PromiseWho({ p }: { p: Pick<PromiseHistoryItem, 'maker' | 'createdBy' | 'createdByName' | 'owner'> }) {
  const { t } = useTranslation('promises');
  const by = personLine(makerOf(p));
  const owner = otherOwner(p);
  return (
    <span className="inline-flex flex-col">
      <span className="text-fg" data-testid="history-maker">{by || '—'}</span>
      {owner && <span className="text-xs text-fg-tertiary">{t('history.owner', { name: personLine(owner) })}</span>}
    </span>
  );
}

/**
 * FR-W-084: what came towards a promise, each with who: field collections (collector, "pending in ERP" until posted) and
 * ERP payments (the field collector, or the ERP employee on an office payment). Amounts are shown one by one, never
 * added up (field money and ERP money stay apart, CLAUDE.md §2.6).
 */
export function PromiseOutcome({ p, erpFetchedAt }: { p: PromiseHistoryItem; erpFetchedAt?: string | null }) {
  const { t } = useTranslation('promises');
  const cols = p.outcome?.collections ?? [];
  const pays = p.outcome?.erpPayments ?? [];
  if (!cols.length && !pays.length) return <p className="text-sm text-fg-secondary">{t('outcome.none')}</p>;
  return (
    <div className="space-y-3" data-testid="promise-outcome">
      {cols.length > 0 && (
        <section>
          <h4 className="mb-1 text-xs font-medium text-fg-tertiary">{t('outcome.collections')}</h4>
          <ul className="divide-y divide-line rounded-md border border-line">
            {cols.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-3 py-2 text-sm" data-testid="outcome-collection">
                <span className="flex flex-col">
                  <span className="text-fg">{t('outcome.collectedBy', { name: personLine(c.collector) || '—' })}</span>
                  <span className="tabular text-xs text-fg-tertiary">{formatDate(c.date, { withYear: false })}</span>
                </span>
                <span className="inline-flex items-center gap-2">
                  <MoneyText poisha={c.amountPoisha} pending={!c.inErp} />
                  {c.inErp ? <StatusBadge status="posted" /> : <Badge tone="pending">{t('outcome.pendingErp')}</Badge>}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
      {pays.length > 0 && (
        <section>
          <h4 className="mb-1 text-xs font-medium text-fg-tertiary">{t('outcome.erpPayments')}</h4>
          <ul className="divide-y divide-line rounded-md border border-line">
            {pays.map((x) => (
              <li key={x.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-3 py-2 text-sm" data-testid="outcome-erp-payment">
                <span className="flex flex-col">
                  {x.collector && <span className="text-fg">{t('outcome.collectedBy', { name: personLine(x.collector) })}</span>}
                  <span className={x.collector ? 'text-xs text-fg-secondary' : 'text-fg'} data-testid="outcome-registered-by">
                    {x.registeredBy ? t('outcome.erpEmployee', { name: personLine({ name: x.registeredBy.name, branchCode: x.registeredBy.branchCode }) + (x.registeredBy.employeeCode ? ` (${x.registeredBy.employeeCode})` : '') }) : t('outcome.erpNoEmployee')}
                  </span>
                  <span className="tabular text-xs text-fg-tertiary">
                    {formatDate(x.date, { withYear: false })} · {t(x.source === 'field' ? 'outcome.sourceField' : 'outcome.sourceOffice')}{x.receiptNo ? ` · ${x.receiptNo}` : ''}
                  </span>
                </span>
                <MoneyText poisha={x.amountPoisha} />
              </li>
            ))}
          </ul>
          {erpFetchedAt && <p className="mt-1 text-xs text-fg-tertiary">{t('outcome.asOf', { date: formatDateTime(erpFetchedAt) })}</p>}
        </section>
      )}
    </div>
  );
}

/** FR-W-084: promises per month over the customer's whole history (made / kept / partly kept / broken), newest first. */
export function PromiseMonths({ months }: { months: PromiseMonth[] }) {
  const { t } = useTranslation('promises');
  if (!months.length) return null;
  const keys = ['made', 'kept', 'partial', 'broken'] as const;
  const tone = (k: (typeof keys)[number], n: number) => (n > 0 && k === 'broken' ? 'text-danger font-semibold' : n > 0 && k === 'partial' ? 'text-st-bad-suggested font-semibold' : 'text-fg');
  return (
    <section aria-labelledby="ph-months" data-testid="promise-months">
      <h3 id="ph-months" className="mb-1.5 text-sm font-semibold text-fg-secondary">{t('history.months.title')}</h3>
      <div className="overflow-x-auto rounded-md border border-line">
        <table className="w-full min-w-[320px] text-sm">
          <caption className="sr-only">{t('history.months.title')}</caption>
          <thead className="bg-surface-subtle text-xs text-fg-tertiary">
            <tr>
              <th scope="col" className="px-3 py-2 text-start font-medium">{t('history.months.month')}</th>
              {keys.map((k) => (
                <th key={k} scope="col" className="px-3 py-2 text-end font-medium">{t(`history.month.${k}`)}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {months.map((m) => (
              <tr key={m.month} data-testid="promise-months-row">
                <th scope="row" className="px-3 py-2 text-start font-medium text-fg">{formatMonth(m.month)}</th>
                {keys.map((k) => (
                  <td key={k} className={`tabular px-3 py-2 text-end ${tone(k, m[k])}`}>{formatNumber(m[k])}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
