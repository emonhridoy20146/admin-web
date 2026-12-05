'use client';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Download } from 'lucide-react';
import { formatDate, pickText } from '@/shared/lib/format';
import { useUi } from '@/shared/lib/ui-store';
import { Button } from '@/shared/ui/button';
import type { MfCustomer } from '../api/hooks';
import { useMemberCollections } from '../api/detail-hooks';
import { pickName, statementCsv, takaPlain } from '../model/detail';

/**
 * Member statement as a CSV (opens in a spreadsheet): the member's loans and every receipt, with official figures from
 * the server. The phone and NID are not in it (personal data); the code and member number identify the member.
 */
export function StatementButton({ c }: { c: MfCustomer }) {
  const { t } = useTranslation('mf-customers');
  const { t: ts } = useTranslation('mf-collections');
  const { t: tc } = useTranslation();
  const locale = useUi((s) => s.locale);
  const q = useMemberCollections(c.id, true);
  const [busy, setBusy] = useState(false);
  const run = async () => {
    setBusy(true);
    try {
      let r = q.data;
      for (let i = 0; i < 40 && (r ? r.pages[r.pages.length - 1]?.nextCursor : false); i++) {
        const next = await q.fetchNextPage();
        r = next.data;
        if (!next.hasNextPage) break;
      }
      const rows = (r ?? q.data)?.pages.flatMap((p) => p.items) ?? [];
      const csv = statementCsv({
        heading: [[t('d.stmt.title')], [t('d.code'), c.code], [t('d.memberNo'), c.memberNo ?? ''], [t('f.nameBn'), pickText(c.name)], [t('f.branch'), pickText(c.branch.name)], [t('d.stmt.date'), formatDate(new Date())], [t('d.officialOutstanding'), takaPlain(c.totals.outstandingPoisha)], [t('f.arrears'), takaPlain(c.totals.arrearsPoisha)]],
        loansHead: [t('d.stmt.loanNo'), t('d.takenOn'), t('maturity'), t('d.principal'), t('d.receivable'), t('d.paid'), t('f.outstanding'), t('f.arrears'), t('d.stmt.status')],
        loans: c.loans.map((l) => [l.loanNo, l.takenOn, l.maturityDate, takaPlain(l.principalPoisha ?? 0), takaPlain(l.openingReceivablePoisha), takaPlain(l.paidPoisha), takaPlain(l.outstandingPoisha), takaPlain(l.arrearsPoisha), t(`loanStatus.${l.status}`)]),
        colsHead: [t('d.stmt.receipt'), t('d.stmt.date'), t('d.stmt.method'), t('d.stmt.collector'), t('d.stmt.status'), t('d.stmt.amount')],
        collections: rows.map((x) => [x.receiptNo, x.businessDate, tc(`method.${x.method}`, { defaultValue: x.method }), pickName(x.collector.name, locale), ts(`s.${x.status}`, { defaultValue: x.status }), takaPlain(x.counted ? x.amountPoisha : 0)]),
      });
      const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = `statement-${c.code}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } finally {
      setBusy(false);
    }
  };
  return <Button variant="secondary" className="[@media(pointer:coarse)]:h-11" loading={busy} onClick={() => void run()} data-testid="mf-statement"><Download className="size-4" aria-hidden />{t('d.stmt.download')}</Button>;
}
