'use client';
import Link from 'next/link';
import { useTranslation } from 'react-i18next';
import { CircleCheck, Link2Off, OctagonX } from 'lucide-react';
import { useGate } from '@/shared/feature/useGate';
import { formatDate, formatDateTime, formatNumber, pickText } from '@/shared/lib/format';
import { useUi } from '@/shared/lib/ui-store';
import { DataTable, type Column } from '@/shared/ui/data-table';
import { EmptyState } from '@/shared/ui/feedback';
import { PageHeader, Section } from '@/shared/ui/page';
import { Badge } from '@/shared/ui/badge';
import { useHrDataQuality, useHrStaff } from '../api/hr';
import { HrOffNote } from '../components/hr-common';
import { isHrOff } from '../model/hr';
import type { paths } from '@/shared/api/schema';

type DQ = paths['/hr/data-quality']['get']['responses'][200]['content']['application/json'];
type Unlinked = DQ['unlinked'][number];
type Problem = DQ['problems'][number];

/**
 * FR-W-081 (field-api FR-HR-001): staff whose attendance cannot reach the ERP because they are not linked to an ERP
 * employee (link to the user form to set `erpEmployeeId`), and attendance the ERP refused or that was given up.
 */
export function HrDataQualityPage() {
  const { t } = useTranslation('hr');
  const locale = useUi((s) => s.locale);
  useUi((s) => s.bnDigits);
  const gate = useGate();
  const q = useHrDataQuality();
  const staff = useHrStaff();
  const canEdit = gate.can('user.manage');
  const off = isHrOff(q.error) || q.data?.hrSync === false;
  const nameOf = (id: string) => {
    const u = (staff.data ?? []).find((x) => x.id === id);
    return u ? pickText(u.name, locale) : null;
  };

  const unlinkedCols: Column<Unlinked>[] = [
    { id: 'name', header: t('col.staff'), priority: 1, mobile: 'title', cell: (r) => <span className="font-medium text-fg" lang={locale}>{pickText(r.name, locale)}</span> },
    { id: 'code', header: t('dq.code'), priority: 2, mobile: 'subtitle', cell: (r) => <span className="tabular text-fg-secondary">{r.employeeCode}</span> },
    { id: 'waiting', header: t('dq.waiting'), align: 'end', priority: 1, mobile: 'meta', cell: (r) => <span className="tabular">{t('dq.waitingN', { n: formatNumber(r.waitingEvents) })}</span> },
    { id: 'oldest', header: t('dq.oldest'), priority: 3, cell: (r) => (r.oldestDate ? formatDate(r.oldestDate) : '—') },
    {
      id: 'fix',
      header: t('dq.fix'),
      align: 'end',
      priority: 1,
      mobile: 'meta',
      cell: (r) =>
        canEdit ? (
          <Link href={`/admin/users/?drawer=user:${r.userId}`} className="inline-flex min-h-11 items-center px-2 text-sm font-medium text-primary hover:underline sm:min-h-8" aria-label={t('dq.linkFor', { name: pickText(r.name, locale) })}>
            {t('dq.link')}
          </Link>
        ) : (
          <span className="text-xs text-fg-tertiary">{t('dq.askAdmin')}</span>
        ),
    },
  ];
  const problemCols: Column<Problem>[] = [
    { id: 'who', header: t('col.staff'), priority: 1, mobile: 'title', cell: (r) => <span className="font-medium text-fg" lang={locale}>{nameOf(r.userId) ?? r.userId}</span> },
    { id: 'date', header: t('dq.date'), priority: 1, mobile: 'subtitle', cell: (r) => formatDate(r.businessDate) },
    { id: 'kind', header: t('dq.kind'), priority: 2, mobile: 'badges', cell: (r) => <span className="flex flex-wrap gap-1"><Badge tone="neutral" icon={false}>{t(`dq.kinds.${r.kind}`)}</Badge><Badge tone={r.status === 'rejected' ? 'danger' : 'warning'} status={r.status}>{t(`dq.status.${r.status}`)}</Badge></span> },
    { id: 'why', header: t('dq.why'), priority: 1, mobile: 'meta', cell: (r) => <span className="text-sm text-fg-secondary">{[r.code ? t(`dq.codes.${r.code}`, { defaultValue: r.code }) : null, r.message].filter(Boolean).join(' — ') || '—'}</span> },
    { id: 'at', header: t('dq.at'), priority: 4, cell: (r) => <span className="tabular text-xs text-fg-tertiary">{formatDateTime(r.at)}</span> },
  ];

  return (
    <>
      <PageHeader title={t('dq.title')}>
        <span>{t('dq.subtitle')}</span>
      </PageHeader>
      {off ? (
        <HrOffNote />
      ) : (
        <div className="space-y-6">
          <Section title={<span className="flex items-center gap-2"><Link2Off className="size-4 text-warning" aria-hidden />{t('dq.unlinked')}</span>}>
            <p className="mb-3 text-sm text-fg-secondary">{t('dq.unlinkedHelp')}</p>
            <DataTable
              tableId="hr-dq-unlinked"
              caption={t('dq.unlinked')}
              columns={unlinkedCols}
              rows={q.isLoading ? undefined : (q.data?.unlinked ?? [])}
              rowKey={(r) => r.userId}
              loading={q.isLoading}
              error={q.error}
              onRetry={() => q.refetch()}
              empty={<EmptyState icon={CircleCheck} title={t('dq.noneUnlinked')} />}
            />
          </Section>
          <Section title={<span className="flex items-center gap-2"><OctagonX className="size-4 text-danger" aria-hidden />{t('dq.problems')}</span>}>
            <p className="mb-3 text-sm text-fg-secondary">{t('dq.problemsHelp')}</p>
            <DataTable
              tableId="hr-dq-problems"
              caption={t('dq.problems')}
              columns={problemCols}
              rows={q.isLoading ? undefined : (q.data?.problems ?? [])}
              rowKey={(r) => r.id}
              loading={q.isLoading}
              error={q.error}
              onRetry={() => q.refetch()}
              empty={<EmptyState icon={CircleCheck} title={t('dq.noProblems')} />}
            />
          </Section>
        </div>
      )}
    </>
  );
}
