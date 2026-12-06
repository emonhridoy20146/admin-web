'use client';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Download, ScrollText, X } from 'lucide-react';
import { MfPage } from '@/features/mf-session';
import { useUi } from '@/shared/lib/ui-store';
import { FEED_PRESETS } from '@/shared/lib/date-range';
import { formatDateTime, formatRelative, formatNumber } from '@/shared/lib/format';
import { todayDhaka } from '@/shared/lib/time';
import { useUrlState } from '@/shared/lib/url-state';
import { PageHeader } from '@/shared/ui/page';
import { PrintButton } from '@/shared/ui/print';
import { Button } from '@/shared/ui/button';
import { DataTable, type Column } from '@/shared/ui/data-table';
import { DateRangeFilter, useDateRange } from '@/shared/ui/date-range-filter';
import { EmptyState, ErrorBanner } from '@/shared/ui/feedback';
import { SearchInput, Select } from '@/shared/ui/form';
import { fetchAuditPage, useAuditFeed, type AuditFilter } from '../api/audit';
import { useUsers } from '../api/hooks';
import { ActionCell, ActorCell, TargetCell, useLook } from '../components/audit-bits';
import { AuditDrawer } from '../components/audit-drawer';
import { actorName, changeSummary, describeAction, entityLabel, entityTitle, KNOWN_ACTIONS, KNOWN_ENTITIES, maskText, toCsv, type Lookup, type MfAuditRow } from '../model/audit';

const PAGE = 25;
const EXPORT_PAGE = 100;
const EXPORT_CAP = 2000;
const CODE = /^[a-z0-9_.]{1,64}$/;
const codeParam = (v: string) => (CODE.test(v) ? v : '');

export function AuditPage() {
  return <MfPage permission="mf.audit.view"><Inner /></MfPage>;
}

/** The words a person can search a row by (the same words the table shows, masked). */
function haystack(r: MfAuditRow, look: Lookup, locale: 'bn' | 'en') {
  return [actorName(r.actor, locale), r.actor?.employeeCode, describeAction(r.action, r.entity, look), entityLabel(r.entity, look), entityTitle(r), r.reason ? maskText(r.reason) : ''].join(' ').toLowerCase();
}

function download(name: string, text: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

function Inner() {
  const { t } = useTranslation('mf-admin');
  const locale = useUi((s) => s.locale);
  useUi((s) => s.bnDigits);
  const look = useLook();
  const url = useUrlState();
  // everything the person chose lives in the address, so a link shows the same screen
  const range = useDateRange({ presets: FEED_PRESETS, fallback: 'all', reset: ['drawer'] });
  const actorId = url.get('actor');
  const entity = codeParam(url.get('entity'));
  const action = codeParam(url.get('action'));
  const drawerId = url.get('drawer');
  const [qText, setQText] = useState(url.get('q'));
  useEffect(() => {
    const id = setTimeout(() => { if (qText !== url.get('q')) url.set({ q: qText || null }); }, 250);
    return () => clearTimeout(id);
  }, [qText, url]);
  const q = url.get('q').trim().toLowerCase();

  const filter: AuditFilter = useMemo(() => ({ actorId: actorId || undefined, entity: entity || undefined, action: action || undefined, from: range.from || undefined, to: range.to || undefined }), [actorId, entity, action, range.from, range.to]);
  const feed = useAuditFeed(filter, PAGE);
  const staff = useUsers({});
  const all = useMemo(() => feed.data?.pages.flatMap((p) => p.items) ?? [], [feed.data]);
  const rows = useMemo(() => (q ? all.filter((r) => haystack(r, look, locale).includes(q)) : all), [all, q, look, locale]);
  const selected = drawerId ? all.find((r) => r.id === drawerId) ?? null : null;
  const filtersActive = !!(actorId || entity || action || q || range.choice !== range.fallback);

  const staffOptions = useMemo(() => (staff.data?.items ?? []).map((u) => ({ id: u.id, label: `${actorName({ name: u.name }, locale)} · ${u.employeeCode}` })).sort((a, b) => a.label.localeCompare(b.label)), [staff.data, locale]);
  const actionOptions = useMemo(() => [...new Set<string>([...KNOWN_ACTIONS, ...(action ? [action] : [])])].map((a) => ({ code: a, label: describeAction(a, '', look) })), [action, look]);
  const entityOptions = useMemo(() => [...new Set<string>([...KNOWN_ENTITIES, ...(entity ? [entity] : [])])].map((e) => ({ code: e, label: entityLabel(e, look) })), [entity, look]);

  const clearFilters = () => { setQText(''); url.set({ actor: null, entity: null, action: null, q: null, drawer: null, range: null, from: null, to: null }); };
  const setFilter = (patch: Record<string, string | null>) => url.set({ ...patch, drawer: null });

  const columns: Column<MfAuditRow>[] = [
    {
      id: 'at', header: t('audit.col.at'), priority: 1, mobile: 'meta', width: '170px',
      cell: (r) => (
        <span className="block whitespace-nowrap" data-testid="audit-at">
          <span className="block text-fg">{formatDateTime(r.at)}</span>
          <span className="block text-xs text-fg-tertiary">{formatRelative(r.at)}</span>
        </span>
      ),
    },
    { id: 'actor', header: t('audit.col.actor'), priority: 1, mobile: 'subtitle', cell: (r) => <ActorCell row={r} look={look} locale={locale} /> },
    { id: 'action', header: t('audit.col.action'), priority: 1, mobile: 'title', cell: (r) => <ActionCell row={r} look={look} /> },
    { id: 'target', header: t('audit.col.target'), priority: 2, cell: (r) => <TargetCell row={r} look={look} /> },
    {
      id: 'reason', header: t('audit.col.reason'), priority: 3, mobile: 'badges',
      cell: (r) => (r.reason ? <span className="line-clamp-2 max-w-[320px] text-fg-secondary">{maskText(r.reason)}</span> : <span className="text-fg-tertiary">{t('audit.noReason')}</span>),
    },
  ];

  // CSV of what the filters ask for (not just the loaded page), masked, searched the same way as the screen
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState<unknown>(null);
  const [exportNote, setExportNote] = useState('');
  const exportCsv = async () => {
    setExporting(true);
    setExportError(null);
    setExportNote('');
    try {
      const got: MfAuditRow[] = [];
      let cursor: string | undefined;
      do {
        const p = await fetchAuditPage(filter, cursor, EXPORT_PAGE);
        got.push(...p.items);
        cursor = p.nextCursor ?? undefined;
      } while (cursor && got.length < EXPORT_CAP);
      const list = q ? got.filter((r) => haystack(r, look, locale).includes(q)) : got;
      if (!list.length) { setExportNote(t('audit.export.none')); return; }
      const head = [t('audit.csv.at'), t('audit.csv.who'), t('audit.csv.code'), t('audit.csv.role'), t('audit.csv.action'), t('audit.csv.entity'), t('audit.csv.name'), t('audit.csv.reason'), t('audit.csv.changes')];
      const body = list.map((r) => [formatDateTime(r.at), actorName(r.actor, locale) || t('audit.system'), r.actor?.employeeCode ?? '', r.actor?.role ? look(`roles.${r.actor.role}`) ?? '' : '', describeAction(r.action, r.entity, look), entityLabel(r.entity, look), entityTitle(r), r.reason ? maskText(r.reason) : '', changeSummary(r, look)]);
      download(`mf-audit-log-${todayDhaka()}.csv`, toCsv([head, ...body]));
      setExportNote(cursor ? t('audit.export.capped', { n: formatNumber(list.length) }) : t('audit.export.done', { n: formatNumber(list.length) }));
    } catch (e) {
      setExportError(e);
    } finally {
      setExporting(false);
    }
  };

  const loadedLabel = t('audit.shown', { n: formatNumber(rows.length) });

  return (
    <>
      <PageHeader title={t('audit.title')} actions={<>
        <Button variant="secondary" size="sm" onClick={() => void exportCsv()} loading={exporting} disabled={!!feed.error || feed.isLoading} data-testid="audit-export"><Download className="size-4" aria-hidden />{t('audit.export.csv')}</Button>
        <PrintButton name={t('audit.title')} />
      </>}><span>{t('audit.subtitle')}</span></PageHeader>

      <div className="mb-4 space-y-3 print:hidden" role="group" aria-label={t('audit.filters.label')}>
        <div className="flex flex-col gap-3 lg:flex-row lg:flex-wrap lg:items-center">
          <DateRangeFilter value={range} onChange={(c, r) => range.set(c, r)} label={t('audit.filters.when')} />
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 lg:flex lg:flex-wrap">
            <Select value={actorId} onChange={(e) => setFilter({ actor: e.target.value || null })} className="w-full lg:w-56" aria-label={t('audit.filters.staff')} data-testid="audit-actor-filter">
              <option value="">{t('audit.filters.allStaff')}</option>
              {staffOptions.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
            </Select>
            <Select value={entity} onChange={(e) => setFilter({ entity: e.target.value || null })} className="w-full lg:w-44" aria-label={t('audit.filters.entity')} data-testid="audit-entity-filter">
              <option value="">{t('audit.filters.allEntities')}</option>
              {entityOptions.map((o) => <option key={o.code} value={o.code}>{o.label}</option>)}
            </Select>
            <Select value={action} onChange={(e) => setFilter({ action: e.target.value || null })} className="w-full lg:w-60" aria-label={t('audit.filters.action')} data-testid="audit-action-filter">
              <option value="">{t('audit.filters.allActions')}</option>
              {actionOptions.map((o) => <option key={o.code} value={o.code}>{o.label}</option>)}
            </Select>
          </div>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <SearchInput value={qText} onChange={(e) => setQText(e.target.value)} placeholder={t('audit.filters.search')} aria-label={t('audit.filters.searchLabel')} className="w-full sm:w-80" data-testid="audit-search" />
          <span className="text-xs text-fg-tertiary">{t('audit.filters.searchHint')}</span>
          {filtersActive ? <Button variant="ghost" size="sm" onClick={clearFilters} className="sm:ms-auto"><X className="size-4" aria-hidden />{t('audit.filters.clear')}</Button> : null}
        </div>
      </div>

      {exportError ? <ErrorBanner error={exportError} message={t('audit.export.failed')} onRetry={() => void exportCsv()} className="mb-3" /> : null}
      {exportNote ? <p className="mb-3 text-sm text-fg-secondary" role="status" data-testid="audit-export-note">{exportNote} · {t('audit.export.note')}</p> : null}

      <div aria-busy={feed.isPlaceholderData} className={feed.isPlaceholderData ? 'opacity-60 transition-opacity' : undefined}>
      <DataTable
        tableId="mf-audit"
        caption={t('audit.title')}
        columns={columns}
        rows={feed.isLoading ? undefined : rows}
        rowKey={(r) => r.id}
        loading={feed.isLoading}
        error={feed.error}
        onRetry={() => void feed.refetch()}
        activeRowKey={drawerId || null}
        onRowClick={(r) => url.set({ drawer: r.id }, { push: true })}
        empty={<EmptyState icon={ScrollText} title={t('audit.emptyTitle')} body={t('audit.emptyBody')} action={filtersActive ? <Button variant="secondary" onClick={clearFilters}>{t('audit.filters.clear')}</Button> : undefined} />}
      />
      </div>

      {!feed.isLoading && !feed.error ? (
        <div className="mt-3 flex flex-col items-center gap-2 print:hidden" data-testid="audit-foot">
          <span className="text-sm text-fg-tertiary" aria-live="polite">{loadedLabel} · {feed.hasNextPage ? t('audit.moreHint') : t('audit.end')}</span>
          {feed.hasNextPage ? <Button variant="secondary" onClick={() => void feed.fetchNextPage()} loading={feed.isFetchingNextPage} data-testid="audit-more">{t('audit.loadMore')}</Button> : null}
        </div>
      ) : null}

      <AuditDrawer row={selected} open={!!drawerId && (!!selected || !feed.isFetching)} onClose={() => url.set({ drawer: null })} look={look} locale={locale} />
    </>
  );
}
