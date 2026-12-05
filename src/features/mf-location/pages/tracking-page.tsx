'use client';
import { useMemo } from 'react';
import Link from 'next/link';
import { useTranslation } from 'react-i18next';
import { BatteryWarning, Coffee, LocateFixed, MapPin, MapPinOff, Navigation, RefreshCw, Satellite, ShieldCheck, Smartphone, type LucideIcon } from 'lucide-react';
import { useMfCan, useMfSession } from '@/shared/auth/mf-session';
import { MfPage } from '@/features/mf-session';
import { cn } from '@/shared/lib/cn';
import { useUi } from '@/shared/lib/ui-store';
import { formatDate, formatDateTime, formatDuration, formatNumber, formatRelative, formatTime, pickText } from '@/shared/lib/format';
import { todayDhaka } from '@/shared/lib/time';
import { listOf, useUrlState } from '@/shared/lib/url-state';
import { PageHeader } from '@/shared/ui/page';
import { DataTable, type Column } from '@/shared/ui/data-table';
import { EmptyState } from '@/shared/ui/feedback';
import { Badge, StatusBadge } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';
import { Select } from '@/shared/ui/form';
import { FilterChip } from '@/shared/ui/primitives';
import { Drawer } from '@/shared/ui/overlay';
import { useMfTrackingRows, type TrackingRow } from '../api/tracking';
import { useMfFieldStaff } from '../api/hooks';
import { countTracking, deviceChecks, filterTracking, isOpen, sortTracking, trackingStatusKey, TRACKING_STATES, type CheckTone, type DeviceCheck } from '../model/tracking';
import { MfGapsPanel } from '../components/gaps-panel';

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const CHECK_ICON: Record<DeviceCheck['key'], LucideIcon> = { gps: Satellite, permission: ShieldCheck, battery: BatteryWarning };
const CHECK_FG: Record<CheckTone, string> = { ok: 'text-success', warn: 'text-warning', danger: 'text-danger', unknown: 'text-fg-tertiary' };

/**
 * FR-W-080 (contract 1.58.0, field-api FR-LOC-015..017, ADR-076): is everyone on duty sending their location? One row
 * per staff member on duty now with the server's state (GPS off, permission denied, nothing arriving, battery
 * optimisation, old app, OK), last point and place, the phone's GPS / permission / battery, app version and the open
 * alert. Asks again every 30 s while the tab is visible. A row (or the inbox link `?userId=…&date=…`) opens that
 * person's day of tracking gaps.
 */
function TrackingInner() {
  const { t } = useTranslation('location');
  const { t: tc } = useTranslation();
  const locale = useUi((s) => s.locale);
  useUi((s) => s.bnDigits);
  const canMap = useMfCan('mf.location.view');
  const canRoute = useMfCan('mf.location.history.view');
  const me = useMfSession((s) => s.me);
  const branches = useMemo(() => ({ data: (me?.branches ?? []).map((b) => ({ id: b.id, code: b.code, name: b.name })) }), [me]);
  const url = useUrlState();
  const today = todayDhaka();
  const show = listOf(url.getList('state'), TRACKING_STATES);
  const branch = url.get('branch');
  const branchOk = !branch || (branches.data ?? []).some((b) => b.id === branch);
  const raw = useMfTrackingRows();
  const q = useMemo(() => ({ ...raw, data: raw.data && branch && branchOk ? raw.data.filter((r) => r.branchId === branch) : raw.data }), [raw, branch, branchOk]);

  const all = useMemo(() => q.data ?? [], [q.data]);
  const n = useMemo(() => countTracking(all), [all]);
  const rows = useMemo(() => sortTracking(filterTracking(all, show)), [all, show]);
  const openId = url.get('userId');
  const dateRaw = url.get('date');
  const date = ISO_DATE.test(dateRaw) && dateRaw <= today ? dateRaw : today;
  const openRow = all.find((r) => r.userId === openId) ?? null;
  // the inbox link may name someone no longer on duty: their name comes from the staff list
  const staff = useMfFieldStaff();
  const openName = openRow?.name ?? ((staff.data ?? []).find((u) => u.id === openId)?.name ?? '');
  const branchName = (id: string | null) => {
    const b = (branches.data ?? []).find((x) => x.id === id);
    return b ? pickText(b.name, locale) : '';
  };

  const columns: Column<TrackingRow>[] = [
    {
      id: 'staff',
      header: t('tracking.col.staff'),
      priority: 1,
      mobile: 'title',
      cell: (r) => (
        <button type="button" onClick={(e) => (e.stopPropagation(), url.set({ userId: r.userId, date: null }, { push: true }))} className="block min-h-11 min-w-0 text-start sm:min-h-0" aria-label={t('tracking.openDay', { name: r.name })}>
          <span className="block max-w-[220px] truncate font-medium text-fg hover:text-primary" lang={locale}>{r.name}</span>
          {r.branchId && (branches.data?.length ?? 0) > 1 ? <span className="block text-xs text-fg-tertiary">{branchName(r.branchId)}</span> : null}
        </button>
      ),
    },
    {
      id: 'state',
      header: t('tracking.col.state'),
      priority: 1,
      mobile: 'badges',
      cell: (r) => (
        <span className="inline-flex flex-wrap items-center gap-1">
          <StatusBadge status={trackingStatusKey(r.state)} testId="tracking-state" />
          {r.onBreak && <Badge tone="info" icon={Coffee}>{t('live.onBreak')}</Badge>}
        </span>
      ),
    },
    {
      id: 'incident',
      header: t('tracking.col.incident'),
      priority: 1,
      mobile: 'meta',
      cell: (r) =>
        isOpen(r) ? (
          <span className="tabular text-sm font-medium text-danger" data-testid="incident-since" title={formatDateTime(r.incident!.since)}>
            {t('tracking.incidentSince', { time: formatTime(r.incident!.since), d: formatRelative(r.incident!.since) })}
          </span>
        ) : (
          <span className="text-fg-tertiary">—</span>
        ),
    },
    {
      id: 'lastPoint',
      header: t('tracking.col.lastPoint'),
      priority: 2,
      mobile: 'meta',
      cell: (r) => (r.lastPointAt ? <span className="tabular" title={formatDateTime(r.lastPointAt)}>{formatRelative(r.lastPointAt)}</span> : <span className="text-fg-tertiary">{t('tracking.never')}</span>),
    },
    {
      id: 'location',
      header: t('tracking.col.location'),
      priority: 2,
      cell: (r) =>
        r.lastLocation && canMap ? (
          <Link
            href={`/mf/live/?staff=${encodeURIComponent(r.userId)}`}
            onClick={(e) => e.stopPropagation()}
            className="inline-flex min-h-9 items-center gap-1 rounded-sm text-sm font-medium text-primary hover:underline"
            aria-label={t('tracking.onMapFor', { name: r.name })}
          >
            <MapPin className="size-4" aria-hidden />
            {t('tracking.onMap')}
          </Link>
        ) : r.lastLocation ? (
          <span className="tabular font-mono text-xs">{r.lastLocation.lat.toFixed(4)}, {r.lastLocation.lng.toFixed(4)}</span>
        ) : (
          <span className="inline-flex items-center gap-1 text-fg-tertiary"><MapPinOff className="size-4" aria-hidden />{t('live.noPosition')}</span>
        ),
    },
    // phone permission, battery and app version are not reported to the Microfinance server: no columns of "unknown"
  ];

  return (
    <>
      <PageHeader
        title={t('tracking.title')}
        actions={
          <div className="flex items-center gap-3">
            <span className="tabular text-sm text-fg-secondary max-sm:hidden" aria-live="polite">{q.dataUpdatedAt ? t('live.updated', { time: formatTime(new Date(q.dataUpdatedAt)) }) : ''}</span>
            <Button onClick={() => q.refetch()} aria-busy={q.isFetching}>
              <RefreshCw className={cn('size-4', q.isFetching && 'animate-spin')} aria-hidden />
              {tc('actions.refresh')}
            </Button>
          </div>
        }
      >
        <span>{t('tracking.subtitle')}</span>
      </PageHeader>

      <div className="mb-3 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="scrollbar-thin -mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0" role="group" aria-label={t('tracking.filter')}>
          {TRACKING_STATES.map((s) => (
            <FilterChip key={s} selected={show.includes(s)} count={n[s]} onClick={() => url.set({ state: show.includes(s) ? show.filter((x) => x !== s) : [...show, s] })}>
              {tc(`status.tracking_${s}`)}
            </FilterChip>
          ))}
        </div>
        {(branches.data?.length ?? 0) > 1 ? (
          <Select aria-label={t('tracking.branch')} value={branchOk ? branch : ''} onChange={(e) => url.set({ branch: e.target.value || null })} className="h-9 lg:w-56">
            <option value="">{t('tracking.allBranches')}</option>
            {(branches.data ?? []).map((b) => <option key={b.id} value={b.id}>{pickText(b.name, locale)}</option>)}
          </Select>
        ) : null}
      </div>

      <p className="mb-3 text-sm text-fg-secondary" data-testid="tracking-summary">
        {q.isLoading ? ' ' : n.incidents > 0 ? t('tracking.summaryAlerts', { n: formatNumber(n.incidents), total: formatNumber(all.length) }) : t('tracking.summaryOk', { total: formatNumber(all.length) })}
      </p>

      <DataTable
        tableId="tracking-status"
        caption={t('tracking.title')}
        columns={columns}
        rows={q.isLoading ? undefined : rows}
        rowKey={(r) => r.userId}
        activeRowKey={openId || null}
        onRowClick={(r) => url.set({ userId: r.userId, date: null }, { push: true })}
        loading={q.isLoading}
        error={q.error}
        onRetry={() => q.refetch()}
        empty={show.length && all.length ? <EmptyState icon={Navigation} title={t('live.noMatch')} /> : <EmptyState icon={Navigation} title={t('tracking.empty')} body={t('tracking.emptyBody')} />}
      />

      <Drawer
        open={!!openId}
        onOpenChange={(o) => !o && url.set({ userId: null, date: null })}
        title={openName ? <span lang={locale}>{openName}</span> : t('tracking.dayTitle')}
        subtitle={formatDate(date, { withYear: true })}
        headerExtra={openRow ? <StatusBadge status={trackingStatusKey(openRow.state)} /> : undefined}
        footer={
          canMap && openId ? (
            <>
              {openRow?.lastLocation && date === today ? (
                <Link href={`/mf/live/?staff=${encodeURIComponent(openId)}`} className="inline-flex min-h-11 items-center gap-1.5 rounded-sm px-3 text-sm font-medium text-primary hover:bg-surface-hover sm:min-h-9">
                  <LocateFixed className="size-4" aria-hidden />
                  {t('tracking.onMap')}
                </Link>
              ) : null}
              {canRoute ? (
                <Link href={`/mf/routes/?user=${encodeURIComponent(openId)}&date=${date}`} className="ms-auto inline-flex min-h-11 items-center gap-1.5 rounded-sm px-3 text-sm font-medium text-primary hover:bg-surface-hover sm:min-h-9">
                  {t('live.seeRoute')}
                </Link>
              ) : null}
            </>
          ) : undefined
        }
      >
        {openId ? (
          <div className="space-y-4">
            {openRow && date === today ? <NowCard r={openRow} /> : null}
            <MfGapsPanel userId={openId} date={date} />
          </div>
        ) : null}
      </Drawer>
    </>
  );
}

function DeviceChecks({ r }: { r: Pick<TrackingRow, 'gpsOn' | 'permission' | 'batteryOptimized'> }) {
  const { t } = useTranslation('location');
  return (
    <span className="inline-flex flex-wrap gap-x-2.5 gap-y-1" data-testid="device-checks">
      {deviceChecks(r).map((c) => {
        const Icon = CHECK_ICON[c.key];
        return (
          <span key={c.key} className={cn('inline-flex items-center gap-1 text-xs', CHECK_FG[c.tone])} data-check={c.key} data-tone={c.tone}>
            <Icon className="size-3.5 shrink-0" aria-hidden />
            {t(`tracking.device.${c.key}.${c.value}`)}
          </span>
        );
      })}
    </span>
  );
}

/** Today's live state on top of the day's gaps: what the board row says, in full. */
function NowCard({ r }: { r: TrackingRow }) {
  const { t } = useTranslation('location');
  return (
    <section className="rounded-md border border-line bg-surface px-3 py-2.5" aria-label={t('tracking.now')}>
      <p className="text-sm text-fg-secondary">{t(`tracking.help.${r.state}`, { defaultValue: '' })}</p>
      <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
        <div>
          <dt className="text-xs text-fg-tertiary">{t('tracking.col.lastPoint')}</dt>
          <dd className="tabular text-fg">{r.lastPointAt ? formatTime(r.lastPointAt) : t('tracking.never')}</dd>
        </div>
        <div>
          <dt className="text-xs text-fg-tertiary">{t('tracking.lastSignal')}</dt>
          <dd className="tabular text-fg">{r.lastSignalAt ? formatTime(r.lastSignalAt) : t('tracking.never')}</dd>
        </div>
        {isOpen(r) ? (
          <div className="col-span-2">
            <dt className="text-xs text-fg-tertiary">{t('tracking.col.incident')}</dt>
            <dd className="tabular font-medium text-danger">
              {t('tracking.incidentFor', { time: formatTime(r.incident!.since), d: formatDuration(Math.max(0, Math.round((Date.now() - Date.parse(r.incident!.since)) / 60_000))) })}
            </dd>
          </div>
        ) : null}
        <div className="col-span-2">
          <dt className="text-xs text-fg-tertiary">{t('tracking.col.device')}</dt>
          <dd className="mt-0.5"><DeviceChecks r={r} /></dd>
        </div>
        <div>
          <dt className="text-xs text-fg-tertiary">{t('tracking.col.app')}</dt>
          <dd className="tabular font-mono text-xs text-fg">{r.appVersion ?? '—'}</dd>
        </div>
        <div>
          <dt className="text-xs text-fg-tertiary">{t('tracking.reportedAt')}</dt>
          <dd className="tabular text-fg">{r.deviceStateAt ? formatTime(r.deviceStateAt) : t('tracking.never')}</dd>
        </div>
      </dl>
      <p className="mt-2 flex items-center gap-1 text-xs text-fg-tertiary"><Smartphone className="size-3.5" aria-hidden />{t('tracking.cannotForce')}</p>
    </section>
  );
}


/** The tracking board: the Howlader page, with Microfinance data and the Microfinance keys. */
export function MfTrackingPage() {
  return <MfPage permission="mf.location.view" flag="mf.module.location"><TrackingInner /></MfPage>;
}
