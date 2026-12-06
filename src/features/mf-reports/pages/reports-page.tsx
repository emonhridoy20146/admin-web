'use client';
import Link from 'next/link';
import { useTranslation } from 'react-i18next';
import { BarChart3, CalendarCheck, CalendarClock, CalendarRange, Handshake, HandCoins, Landmark, Layers, UserRoundCheck, Users, type LucideIcon } from 'lucide-react';
import { MfPage } from '@/features/mf-session';
import { useMfSession } from '@/shared/auth/mf-session';
import { useUrlState } from '@/shared/lib/url-state';
import { PageHeader } from '@/shared/ui/page';
import { ReportView } from '../components/report-view';
import { GROUPS, reportOf, visibleReports, type ReportId } from '../model/reports';

const ICON: Record<ReportId, LucideIcon> = {
  'collections-day': CalendarRange, 'collections-staff': Users, 'collections-method': HandCoins, 'collections-branch': Landmark,
  portfolio: Layers, arrears: CalendarClock, maturity: CalendarClock, staff: UserRoundCheck, promises: Handshake, attendance: CalendarCheck,
};

export function MfReportsPage() {
  return <MfPage permission="mf.report.view"><Inner /></MfPage>;
}

function Inner() {
  const { t } = useTranslation('mf-reports');
  const url = useUrlState();
  const perms = useMfSession((s) => s.permissions);
  const flags = useMfSession((s) => s.flags);
  const list = visibleReports((k) => perms.has(k), (k) => flags[k] === true);
  const open = reportOf(url.get('report'));
  const def = open ? list.find((r) => r.id === open.id) : undefined;
  if (def) return <ReportView key={def.id} def={def} />;

  return (
    <>
      <PageHeader title={t('reports.title')}><span>{t('reports.subtitle')}</span></PageHeader>
      <div className="space-y-8" data-testid="rep-catalog">
        {GROUPS.map((g) => {
          const items = list.filter((r) => r.group === g);
          if (!items.length) return null;
          return (
            <section key={g} aria-labelledby={`rep-g-${g}`}>
              <h2 id={`rep-g-${g}`} className="mb-3 flex items-center gap-2 text-base font-semibold text-fg"><BarChart3 className="size-4 text-primary" aria-hidden />{t(`rep.group.${g}`)}</h2>
              <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {items.map((r) => {
                  const Icon = ICON[r.id];
                  return (
                    <li key={r.id}>
                      <Link href={`/mf/reports/?report=${r.id}`} data-testid={`rep-card-${r.id}`} className="group flex h-full min-h-24 gap-3 rounded-md border border-line bg-surface p-4 shadow-e1 transition-[box-shadow,border-color] duration-[var(--dur-base)] hover:border-line-strong hover:shadow-e2">
                        <span className="grid size-10 shrink-0 place-items-center rounded-sm bg-primary-subtle text-primary-subtle-fg"><Icon className="size-5" aria-hidden /></span>
                        <span className="min-w-0">
                          <span className="block text-base font-semibold text-fg group-hover:text-primary">{t(`rep.r.${r.id}.title`)}</span>
                          <span className="mt-0.5 block text-sm text-fg-secondary">{t(`rep.r.${r.id}.desc`)}</span>
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })}
        {!list.length ? <p className="text-sm text-fg-tertiary">{t('rep.catalog.none')}</p> : null}
      </div>
    </>
  );
}
