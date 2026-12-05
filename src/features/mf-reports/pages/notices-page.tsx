'use client';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Gauge, Hourglass, Megaphone, OctagonAlert, Plus, Send, type LucideIcon } from 'lucide-react';
import { MfPage } from '@/features/mf-session';
import { useMfCan } from '@/shared/auth/mf-session';
import { cn } from '@/shared/lib/cn';
import { FEED_PRESETS } from '@/shared/lib/date-range';
import { formatDateTime, formatNumber, formatPercent, formatRelative, pickText } from '@/shared/lib/format';
import { todayDhaka } from '@/shared/lib/time';
import { useUi } from '@/shared/lib/ui-store';
import { useUrlState } from '@/shared/lib/url-state';
import { Button } from '@/shared/ui/button';
import { DataTable, type Column } from '@/shared/ui/data-table';
import { DateRangeFilter, useDateRange } from '@/shared/ui/date-range-filter';
import { EmptyState } from '@/shared/ui/feedback';
import { Select, SearchInput } from '@/shared/ui/form';
import { PageHeader } from '@/shared/ui/page';
import { FilterChip } from '@/shared/ui/primitives';
import { useSentNotices, type Priority, type SentNotice } from '../api/notices';
import { NoticeComposer } from '../components/notice-composer';
import { NoticeDrawer } from '../components/notice-drawer';
import { PriorityBadge, ReadMeter, StateBadge, useAudienceText } from '../components/notice-parts';
import { AUDIENCE_MODES, filterNotices, PRIORITIES, priorityOf, stateOf, type AudienceMode } from '../model/notices';

export function MfNoticesPage() {
  return <MfPage permission="mf.notice.broadcast"><Inner /></MfPage>;
}

function Stat({ icon: Icon, label, value, tone, hint }: { icon: LucideIcon; label: string; value: string; tone: 'brand' | 'warning' | 'danger' | 'success'; hint?: string }) {
  const chip = { brand: 'bg-primary-subtle text-primary-subtle-fg', warning: 'bg-warning-bg text-warning', danger: 'bg-danger-bg text-danger', success: 'bg-success-bg text-success' }[tone];
  return (
    <div className="flex items-center gap-3 rounded-md border border-line bg-surface p-3 shadow-e1">
      <span className={cn('grid size-10 shrink-0 place-items-center rounded-md', chip)}><Icon className="size-5" aria-hidden /></span>
      <div className="min-w-0">
        <p className="truncate text-sm text-fg-secondary">{label}</p>
        <p className="tabular text-xl font-semibold text-fg">{value}</p>
        {hint ? <p className="sr-only">{hint}</p> : null}
      </div>
    </div>
  );
}

function Inner() {
  const { t } = useTranslation('mf-reports');
  const locale = useUi((s) => s.locale);
  useUi((s) => s.bnDigits);
  const canSend = useMfCan('mf.notice.broadcast');
  const url = useUrlState();
  const res = useSentNotices();
  const audienceText = useAudienceText();
  const range = useDateRange({ presets: FEED_PRESETS, fallback: 'all', reset: ['drawer'] });
  const prio: Priority | '' = (PRIORITIES as readonly string[]).includes(url.get('priority')) ? (url.get('priority') as Priority) : '';
  const aud: AudienceMode | '' = (AUDIENCE_MODES as readonly string[]).includes(url.get('audience')) ? (url.get('audience') as AudienceMode) : '';
  const q = url.get('q');
  const [text, setText] = useState(q);
  useEffect(() => { setText(q); }, [q]);
  useEffect(() => {
    if (text === q) return;
    const id = setTimeout(() => url.set({ q: text || null, drawer: null }), 250);
    return () => clearTimeout(id);
  }, [text, q, url]);
  const [composing, setComposing] = useState(false);
  const openId = url.get('drawer');

  const all = res.data?.items;
  const rows = useMemo(
    () => (all ? filterNotices(all, { q, priority: prio, audience: aud, from: range.from, to: range.to }, (iso) => todayDhaka(new Date(iso)), (x) => pickText(x, locale)) : undefined),
    [all, q, prio, aud, range.from, range.to, locale],
  );
  const open = all?.find((n) => n.id === openId) ?? null;
  const now = Date.now();
  const filtered = !!(q || prio || aud || range.from);
  const counts = useMemo(() => {
    const list = rows ?? [];
    const recipients = list.reduce((s, n) => s + (n.recipientCount ?? 0), 0);
    const read = list.reduce((s, n) => s + (n.ackCount ?? 0), 0);
    return {
      sent: list.length,
      waiting: list.filter((n) => stateOf(n, now) === 'waiting').length,
      urgent: list.filter((n) => priorityOf(n) === 'urgent' && stateOf(n, now) !== 'expired').length,
      share: recipients ? read / recipients : 0,
    };
  }, [rows, now]);

  const columns: Column<SentNotice>[] = [
    {
      id: 'title',
      header: t('notices.col.title'),
      priority: 1,
      mobile: 'title',
      cell: (n) => (
        <button type="button" data-testid="notice-open" onClick={() => url.set({ drawer: n.id }, { push: true })} className="block max-w-[300px] min-h-11 text-start [@media(pointer:fine)]:min-h-0">
          <span className="block truncate font-medium text-fg hover:text-primary" lang={locale}>{pickText(n.title, locale)}</span>
          <span className="block truncate text-xs text-fg-tertiary" lang={locale}>{pickText(n.body, locale)}</span>
        </button>
      ),
    },
    { id: 'priority', header: t('notices.col.priority'), priority: 1, mobile: 'badges', cell: (n) => <PriorityBadge n={n} /> },
    { id: 'audience', header: t('notices.col.audience'), priority: 3, cell: (n) => <span className="block max-w-[180px] truncate text-fg-secondary" title={audienceText(n)}>{audienceText(n)}</span> },
    { id: 'at', header: t('notices.col.at'), priority: 2, mobile: 'subtitle', cell: (n) => (
      <span className="block whitespace-nowrap" title={formatDateTime(n.createdAt)}>
        <span className="block text-fg">{formatRelative(n.createdAt)}</span>
        <span className="block text-xs text-fg-tertiary">{t('notices.byName', { name: pickText(n.createdBy?.name, locale) || t('notices.unknownSender') })}</span>
      </span>
    ) },
    { id: 'read', header: t('notices.col.read'), priority: 1, mobile: 'meta', cell: (n) => <ReadMeter n={n} /> },
    { id: 'status', header: t('notices.col.status'), priority: 2, mobile: 'meta', cell: (n) => <StateBadge state={stateOf(n, now)} /> },
  ];

  const empty = filtered ? (
    <EmptyState icon={Megaphone} title={t('notices.emptyFiltered')} body={t('notices.emptyFilteredBody')} action={<Button onClick={() => { setText(''); url.set({ q: null, priority: null, audience: null, range: null, from: null, to: null }); }}>{t('notices.clear')}</Button>} />
  ) : (
    <EmptyState icon={Megaphone} title={t('notices.empty')} body={t('notices.emptyBody')} action={canSend ? <Button variant="primary" onClick={() => setComposing(true)}><Plus className="size-4" aria-hidden />{t('notices.new')}</Button> : undefined} />
  );

  return (
    <>
      <PageHeader title={t('notices.title')} actions={canSend ? <Button variant="primary" onClick={() => setComposing(true)}><Send className="size-4" aria-hidden />{t('notices.new')}</Button> : undefined}>
        <span>{t('notices.subtitle')}</span>
      </PageHeader>

      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat icon={Megaphone} tone="brand" label={t('notices.stat.sent')} value={formatNumber(counts.sent)} />
        <Stat icon={Hourglass} tone="warning" label={t('notices.stat.waiting')} value={formatNumber(counts.waiting)} />
        <Stat icon={OctagonAlert} tone="danger" label={t('notices.stat.urgent')} value={formatNumber(counts.urgent)} />
        <Stat icon={Gauge} tone="success" label={t('notices.stat.share')} value={formatPercent(counts.share)} />
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <SearchInput value={text} onChange={(e) => setText(e.target.value)} placeholder={t('notices.search')} aria-label={t('notices.search')} className="w-full sm:w-64" />
        <div className="scrollbar-thin -mx-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:px-0" role="group" aria-label={t('notices.col.priority')}>
          <FilterChip selected={!prio} onClick={() => url.set({ priority: null, drawer: null })}>{t('notices.allPriorities')}</FilterChip>
          {PRIORITIES.map((p) => <FilterChip key={p} selected={prio === p} onClick={() => url.set({ priority: prio === p ? null : p, drawer: null })}>{t(`notices.priority.${p}`)}</FilterChip>)}
        </div>
        <div className="flex flex-wrap items-center gap-2 lg:ms-auto">
          <Select value={aud} onChange={(e) => url.set({ audience: e.target.value || null, drawer: null })} aria-label={t('notices.col.audience')} className="w-auto">
            <option value="">{t('notices.allAudiences')}</option>
            {AUDIENCE_MODES.map((m) => <option key={m} value={m}>{t(`notices.mode.${m}`)}</option>)}
          </Select>
          <DateRangeFilter value={range} onChange={range.set} label={t('notices.col.at')} />
        </div>
      </div>

      <DataTable
        tableId="mf-notices"
        caption={t('notices.title')}
        columns={columns}
        rows={rows}
        rowKey={(n) => n.id}
        loading={res.isLoading}
        error={res.error}
        onRetry={() => res.refetch()}
        onRowClick={(n) => url.set({ drawer: n.id }, { push: true })}
        activeRowKey={openId || undefined}
        empty={empty}
      />

      <NoticeDrawer n={open} onClose={() => url.set({ drawer: null })} />
      {canSend && <NoticeComposer open={composing} onOpenChange={setComposing} onSent={(n) => url.set({ range: null, from: null, to: null, priority: null, audience: null, q: null, drawer: n.id }, { push: true })} />}
    </>
  );
}
