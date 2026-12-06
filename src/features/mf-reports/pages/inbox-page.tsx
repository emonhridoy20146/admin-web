'use client';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { AlarmClock, CheckCheck, Inbox, OctagonX, SearchX, TriangleAlert, Info } from 'lucide-react';
import { MfPage } from '@/features/mf-session';
import { useMfSession } from '@/shared/auth/mf-session';
import { pickText, formatNumber } from '@/shared/lib/format';
import { oneOf, useUrlState } from '@/shared/lib/url-state';
import { PageHeader } from '@/shared/ui/page';
import { Button } from '@/shared/ui/button';
import { Card } from '@/shared/ui/card';
import { Select } from '@/shared/ui/form';
import { Dialog } from '@/shared/ui/overlay';
import { EmptyState, ErrorBanner, Skeleton } from '@/shared/ui/feedback';
import { FilterChip, Segmented } from '@/shared/ui/primitives';
import { StatStrip } from '@/shared/ui/stat-strip';
import { useInboxMutation, useMfInbox } from '../api/inbox';
import { InboxRow, GROUP_ICON } from '../components/inbox-row';
import { GROUPS, SEVERITIES, STATUSES, applyFilters, countBy, severityOf, sortRows, type Group, type Row, type Severity } from '../model/inbox';

export function MfInboxPage() {
  return <MfPage permission="mf.inbox.view" flag="mf.module.inbox"><Inner /></MfPage>;
}

const SEV_ICON = { critical: OctagonX, warning: TriangleAlert, info: Info } as const;
const oneDay = () => new Date(Date.now() + 24 * 3600_000).toISOString();

function Inner() {
  const { t } = useTranslation('mf-reports');
  const url = useUrlState();
  const branches = useMfSession((s) => s.me?.branches) ?? [];
  const status = oneOf(url.get('status'), STATUSES, 'open');
  const sev = oneOf(url.get('severity'), ['', ...SEVERITIES] as const, '') as Severity | '';
  const group = oneOf(url.get('type'), ['', ...GROUPS] as const, '') as Group | '';
  const branch = branches.some((b) => b.id === url.get('branchId')) ? url.get('branchId') : '';
  const filters = { severity: sev, group };

  // the strip always counts what is open; the list asks for the chosen status (the same request while "open" is chosen)
  const open = useMfInbox('open', branch || undefined);
  const list = useMfInbox(status, branch || undefined);
  const act = useInboxMutation();
  const [resolving, setResolving] = useState<Row | null>(null);

  const rows = list.data?.rows;
  const counts = useMemo(() => countBy(rows ?? [], filters), [rows, sev, group]); // eslint-disable-line react-hooks/exhaustive-deps
  const shown = useMemo(() => sortRows(applyFilters(rows ?? [], filters)), [rows, sev, group]); // eslint-disable-line react-hooks/exhaustive-deps
  const openRows = open.data?.rows ?? [];
  const sum = (s: Severity) => openRows.filter((i) => severityOf(i.severity) === s).length;
  const more = (q: { hasNextPage: boolean }) => (q.hasNextPage ? '+' : '');
  const filtered = !!sev || !!group;
  const branchName = (id?: string) => (id ? pickText(branches.find((b) => b.id === id)?.name) || undefined : undefined);

  const strip = [
    { key: 'open', label: t('inbox.sumOpen'), value: `${formatNumber(openRows.length)}${more(open)}`, icon: <Inbox className="size-3.5" aria-hidden />, onClick: () => url.set({ status: null, severity: null }), active: status === 'open' && !sev },
    ...SEVERITIES.map((s) => {
      const I = SEV_ICON[s];
      return { key: s, label: t(`inbox.sev.${s}`), value: formatNumber(sum(s)), tone: ({ critical: 'danger', warning: 'warning', info: 'notice' } as const)[s], icon: <I className="size-3.5" aria-hidden />, onClick: () => url.set({ status: null, severity: sev === s && status === 'open' ? null : s }), active: status === 'open' && sev === s };
    }),
  ];

  const groups = GROUPS.filter((g) => counts.group[g] > 0 || g === group);
  const emptyKey = status === 'open' ? 'open' : status;

  return (
    <>
      <PageHeader
        title={t('inbox.title')}
        actions={branches.length > 1 ? (
          <Select value={branch} onChange={(e) => url.set({ branchId: e.target.value || null })} aria-label={t('inbox.branch')} className="w-full max-sm:h-11 sm:w-44">
            <option value="">{t('inbox.allBranches')}</option>
            {branches.map((b) => <option key={b.id} value={b.id}>{pickText(b.name)}</option>)}
          </Select>
        ) : undefined}
      >
        <span>{t('inbox.subtitle')}</span>
      </PageHeader>

      <StatStrip label={t('inbox.summary')} stats={strip} loading={open.isLoading} />

      <div className="mb-4 space-y-3">
        <Segmented
          label={t('inbox.status')}
          value={status}
          onChange={(v) => url.set({ status: v === 'open' ? null : v })}
          options={STATUSES.map((s) => ({ value: s, label: t(`inbox.s.${s}`), count: s === 'open' ? openRows.length : undefined }))}
        />
        <div className="scrollbar-thin -mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0" role="group" aria-label={t('inbox.severityFilter')}>
          <FilterChip selected={!sev} onClick={() => url.set({ severity: null })} count={formatNumber(counts.severity.critical + counts.severity.warning + counts.severity.info)}>{t('inbox.all')}</FilterChip>
          {SEVERITIES.map((s) => (
            <FilterChip key={s} selected={sev === s} onClick={() => url.set({ severity: sev === s ? null : s })} count={formatNumber(counts.severity[s])}>{t(`inbox.sev.${s}`)}</FilterChip>
          ))}
        </div>
        <div className="scrollbar-thin -mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0" role="group" aria-label={t('inbox.typeFilter')}>
          <FilterChip selected={!group} onClick={() => url.set({ type: null })}>{t('inbox.all')}</FilterChip>
          {groups.map((g) => {
            const I = GROUP_ICON[g];
            return <FilterChip key={g} selected={group === g} onClick={() => url.set({ type: group === g ? null : g })} count={formatNumber(counts.group[g])}><I className="size-3.5" aria-hidden />{t(`inbox.group.${g}`)}</FilterChip>;
          })}
        </div>
      </div>

      {list.error ? <ErrorBanner error={list.error} onRetry={() => void list.refetch()} className="mb-4" /> : null}
      {act.error ? <ErrorBanner error={act.error} onRetry={() => act.reset()} className="mb-4" /> : null}

      {list.isLoading ? (
        <Card className="overflow-hidden" aria-busy="true">
          <ul className="divide-y divide-line">
            {Array.from({ length: 5 }).map((_, i) => (
              <li key={i} className="flex items-start gap-3 px-5 py-4">
                <Skeleton className="size-9 shrink-0 rounded-md" />
                <div className="flex-1 space-y-2"><Skeleton className="h-3 w-40" /><Skeleton className="h-4 w-4/5" /><Skeleton className="h-3 w-24" /></div>
              </li>
            ))}
          </ul>
        </Card>
      ) : list.error && !rows ? null : shown.length === 0 ? (
        <Card>
          {filtered ? (
            <EmptyState icon={SearchX} title={t('inbox.empty.filteredTitle')} body={t('inbox.empty.filteredBody')} action={<Button variant="secondary" onClick={() => url.set({ severity: null, type: null })}>{t('inbox.clear')}</Button>} />
          ) : (
            <EmptyState icon={status === 'open' ? CheckCheck : AlarmClock} title={t(`inbox.empty.${emptyKey}Title`)} body={t(`inbox.empty.${emptyKey}Body`)} />
          )}
        </Card>
      ) : (
        <Card className="overflow-hidden">
          {SEVERITIES.filter((s) => shown.some((i) => severityOf(i.severity) === s)).map((s) => {
            const part = shown.filter((i) => severityOf(i.severity) === s);
            return (
              <section key={s} aria-label={t(`inbox.sev.${s}`)}>
                <h2 className="flex items-center gap-2 border-b border-line bg-surface-subtle px-5 py-2 text-xs font-semibold text-fg-secondary">
                  {t(`inbox.sev.${s}`)}<span className="tabular text-fg-tertiary">{formatNumber(part.length)}</span>
                </h2>
                <ul className="divide-y divide-line border-b border-line last:border-b-0">
                  {part.map((i) => (
                    <InboxRow
                      key={i.id}
                      item={i}
                      branchName={branches.length > 1 ? branchName(i.branchId) : undefined}
                      busy={act.isPending}
                      onSnooze={status === 'open' ? () => act.mutate({ id: i.id, action: 'snooze', until: oneDay() }, { onSuccess: () => toast.success(t('inbox.snoozedToast')) }) : undefined}
                      onResolve={status !== 'resolved' ? () => setResolving(i) : undefined}
                    />
                  ))}
                </ul>
              </section>
            );
          })}
          {list.hasNextPage && (
            <div className="flex flex-col items-center gap-1 border-t border-line p-3">
              <Button variant="secondary" onClick={() => void list.fetchNextPage()} loading={list.isFetchingNextPage}>{t('inbox.more')}</Button>
              <span className="text-xs text-fg-tertiary">{t('inbox.loadedNote')}</span>
            </div>
          )}
        </Card>
      )}

      <Dialog
        open={!!resolving}
        onOpenChange={(o) => !o && setResolving(null)}
        title={t('inbox.resolveTitle')}
        description={t('inbox.resolveBody')}
        footer={(
          <>
            <Button variant="secondary" onClick={() => setResolving(null)}>{t('inbox.cancel')}</Button>
            <Button variant="primary" loading={act.isPending} onClick={() => act.mutate({ id: resolving!.id, action: 'resolve' }, { onSuccess: () => { setResolving(null); toast.success(t('inbox.resolvedToast')); }, onError: () => setResolving(null) })}>{t('inbox.resolve')}</Button>
          </>
        )}
      />
    </>
  );
}
