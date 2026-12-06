'use client';
import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useTranslation } from 'react-i18next';
import { CameraOff, ImageOff, MapPinOff, PencilLine, Route as RouteIcon, TriangleAlert } from 'lucide-react';
import { cn } from '@/shared/lib/cn';
import { useUi } from '@/shared/lib/ui-store';
import { formatDate, formatDuration, formatNumber, formatTime, formatWeekday, pickText } from '@/shared/lib/format';
import { boundsOf, DEFAULT_VIEW } from '@/shared/map/geo';
import { MapView, type MapMarker } from '@/shared/map/map-view';
import { Button } from '@/shared/ui/button';
import { Skeleton } from '@/shared/ui/feedback';
import { Dialog, Drawer } from '@/shared/ui/overlay';
import { useMfSelfieUrl } from '../api/hooks';
import { dayFlags, eventFlags, isAbsentAlready, firstIn, lastOut, punches, statusOf, workedMin, type Person, type RawDay, type RawEvent } from '../model/attendance';
import { FlagBadge, OverrideBadge, StatusPill } from './status';

const TOKEN: Record<string, string> = { work_in: '--success-fg', break_start: '--info-fg', break_end: '--info-fg', work_out: '--danger-fg' };

/** Everything about one person's day: times, breaks, late minutes, flags, each punch with its photo, and where the punches were made. */
export function DayDrawer({ person, date, day, today, canEdit, canRoute, onEdit, onAbsent, onClose }: {
  person: Person | null; date: string; day?: RawDay; today: string; canEdit: boolean; canRoute: boolean; onEdit: () => void; onAbsent: () => void; onClose: () => void;
}) {
  const { t } = useTranslation('mf-attendance');
  const locale = useUi((s) => s.locale);
  const [zoom, setZoom] = useState<RawEvent | null>(null);
  const events = punches(day);
  const status = statusOf(day);
  const flags = dayFlags(day);
  const worked = workedMin(day);
  const dayOpen = events.length > 0 && !lastOut(day) && date < today;
  const points = useMemo(() => events.filter((e) => e.geo).map((e) => ({ e, lat: e.geo!.lat, lng: e.geo!.lng })), [events]);
  const markers: MapMarker[] = useMemo(() => points.map(({ e, lat, lng }, i) => ({ id: e.id, lat, lng, token: TOKEN[e.type] ?? '--primary', title: `${i + 1}. ${t(`edit.types.${e.type}`, { defaultValue: e.type })} · ${formatTime(e.at)}`, strong: e.type === 'work_in', label: String(i + 1) })), [points, t]);
  const bounds = useMemo(() => boundsOf(points), [points]);
  const name = person?.name ?? '';
  const eventName = (e: RawEvent) => t(`edit.types.${e.type}`, { defaultValue: e.type });
  return (
    <>
      <Drawer
        open={!!person}
        onOpenChange={(o) => !o && onClose()}
        title={t('drawer.title', { name })}
        subtitle={`${formatWeekday(date)} · ${formatDate(date, { withYear: true })}${person?.code ? ` · ${person.code}` : ''}`}
        headerExtra={person ? (
          <div className="flex flex-wrap items-center gap-1.5">
            <StatusPill status={status} />
            {day?.override ? <OverrideBadge reason={day.override.reason} /> : null}
            {flags.map((f) => <FlagBadge key={f} flag={f} />)}
            {canEdit && !isAbsentAlready(day) ? (
              <Button size="sm" variant="secondary" className="ms-auto border-danger/40 text-danger hover:bg-danger-bg hover:text-danger [@media(pointer:coarse)]:h-11" onClick={onAbsent} data-testid="att-drawer-absent"><TriangleAlert className="size-4" aria-hidden />{t('markAbsent')}</Button>
            ) : null}
          </div>
        ) : undefined}
        footer={person && (canEdit || canRoute) ? (
          <>
            {canRoute ? (
              <Link href={`/mf/routes/?user=${encodeURIComponent(person.id)}&date=${date}`} className="inline-flex h-10 items-center gap-1.5 rounded-sm px-3 text-base font-medium text-primary hover:underline [@media(pointer:coarse)]:min-h-11">
                <RouteIcon className="size-4" aria-hidden />
                {t('drawer.routeLink')}
              </Link>
            ) : null}
            {canEdit ? <Button variant="primary" onClick={onEdit}><PencilLine className="size-4" aria-hidden />{t('correct')}</Button> : null}
          </>
        ) : undefined}
      >
        {person ? (
          <div className="space-y-5" data-testid="att-drawer">
            {day?.override ? (
              <div className="rounded-md border border-line bg-surface-subtle p-3 text-sm">
                <p className="font-medium text-fg">{t('drawer.overrideBy', { status: t(`s.${statusOf({ status: day.override.status ?? '' })}`) })}</p>
                {day.override.reason ? <p className="mt-0.5 text-fg-secondary"><span className="text-fg-tertiary">{t('drawer.overrideReason')}:</span> <span lang={locale}>{day.override.reason}</span></p> : null}
              </div>
            ) : null}

            <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-md border border-line bg-line text-sm [&>div]:bg-surface [&>div]:px-3 [&>div]:py-2.5">
              <Info label={t('drawer.firstIn')} value={firstIn(day) ? formatTime(firstIn(day)!) : null} />
              <Info label={t('drawer.lastOut')} value={lastOut(day) ? formatTime(lastOut(day)!) : dayOpen ? t('drawer.dayOpen') : null} warn={dayOpen} />
              <Info label={t('drawer.worked')} value={worked != null ? formatDuration(worked) : null} />
              <Info label={t('drawer.break')} value={(day?.breakMin ?? 0) > 0 ? formatDuration(day!.breakMin!) : null} sub={(day?.overBreakMin ?? 0) > 0 ? t('badge.overBreak', { d: formatDuration(day!.overBreakMin!) }) : undefined} warn={(day?.overBreakMin ?? 0) > 0} />
              <Info label={t('drawer.late')} value={(day?.lateMin ?? 0) > 0 ? formatDuration(day!.lateMin!) : null} warn={(day?.lateMin ?? 0) > 0} />
              <Info label={t('drawer.branch')} value={person.branchName || null} />
              <Info label={t('drawer.shift')} value={person.shiftName ? `${person.shiftName}${person.shiftTime ? ` · ${person.shiftTime}` : ''}` : (day?.shift ? `${pickText(day.shift.name, locale)}${day.shift.startTime ? ` · ${day.shift.startTime}–${day.shift.endTime ?? ''}` : ''}` : null)} wide hideEmpty />
            </dl>

            <section aria-labelledby="att-punches">
              <h3 id="att-punches" className="mb-2 text-base font-semibold text-fg">{t('drawer.punches')}</h3>
              {events.length === 0 ? (
                <p className="rounded-md border border-dashed border-line px-3 py-6 text-center text-sm text-fg-tertiary">{t('drawer.none')}</p>
              ) : (
                <ol className="space-y-2.5">
                  {events.map((e) => <PunchRow key={e.id} e={e} name={name} label={t('drawer.openPhoto', { event: eventName(e) })} onOpen={() => setZoom(e)} />)}
                </ol>
              )}
            </section>

            {events.length > 0 ? (
              <section aria-labelledby="att-map">
                <h3 id="att-map" className="mb-2 text-base font-semibold text-fg">{t('drawer.map')}</h3>
                {markers.length ? (
                  <div className="h-60 overflow-hidden rounded-md border border-line" data-testid="att-map">
                    <MapView label={t('drawer.map')} center={bounds ? { lat: (bounds.minLat + bounds.maxLat) / 2, lng: (bounds.minLng + bounds.maxLng) / 2 } : DEFAULT_VIEW.center} zoom={15} markers={markers} fit={bounds} className="h-full w-full" />
                  </div>
                ) : (
                  <p className="flex items-center gap-1.5 text-sm text-fg-secondary"><MapPinOff className="size-4" aria-hidden />{t('drawer.mapNone')}</p>
                )}
              </section>
            ) : null}
          </div>
        ) : null}
      </Drawer>

      <Dialog open={!!zoom} onOpenChange={(o) => !o && setZoom(null)} title={zoom ? t('drawer.photoTitle', { name, event: eventName(zoom), time: formatTime(zoom.at) }) : ''}>
        <ZoomPhoto id={zoom?.photoMediaId ?? null} alt={zoom ? t('drawer.photoAlt', { name, event: eventName(zoom) }) : ''} />
      </Dialog>
    </>
  );
}

function Info({ label, value, sub, warn, wide, hideEmpty }: { label: string; value: string | null; sub?: string; warn?: boolean; wide?: boolean; hideEmpty?: boolean }) {
  if (hideEmpty && !value) return null;
  return (
    <div className={cn(wide && 'col-span-2')}>
      <dt className="text-xs font-medium text-fg-tertiary">{label}</dt>
      <dd className={cn('tabular mt-0.5 text-base font-medium', warn ? 'text-warning' : 'text-fg')}>
        {value ?? <span className="text-fg-tertiary">—</span>}
        {sub ? <span className="block text-xs font-normal text-danger">{sub}</span> : null}
      </dd>
    </div>
  );
}

function PunchRow({ e, name, label, onOpen }: { e: RawEvent; name: string; label: string; onOpen: () => void }) {
  const { t } = useTranslation('mf-attendance');
  const flags = eventFlags(e).filter((f) => f !== 'no_location');
  const auto = e.flags?.includes('auto_closed');
  return (
    <li className="flex gap-3 rounded-md border border-line bg-surface p-3" data-testid="att-punch" data-type={e.type}>
      <Photo id={e.photoMediaId} label={label} onOpen={onOpen} skip={!!auto || !!e.flags?.includes('corrected')} />
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex flex-wrap items-baseline justify-between gap-x-2">
          <p className="text-base font-medium text-fg">{t(`edit.types.${e.type}`, { defaultValue: e.type })}</p>
          <p className="tabular text-sm text-fg-secondary">{formatTime(e.at)}</p>
        </div>
        {flags.length ? <div className="flex flex-wrap gap-1.5">{flags.map((f) => <FlagBadge key={f} flag={f} />)}</div> : null}
        {auto ? <p className="text-sm text-fg-secondary">{t('drawer.systemWhy')}</p> : null}
        {e.flags?.includes('corrected') ? <p className="text-sm text-fg-secondary">{t('drawer.correctedNoWho')}</p> : null}
        {e.geo ? (
          typeof e.geo.accuracyM === 'number' ? <p className="tabular text-xs text-fg-tertiary">{t('drawer.accuracy', { n: formatNumber(Math.round(e.geo.accuracyM)) })}</p> : null
        ) : !auto && !e.flags?.includes('corrected') ? (
          <p className="flex items-center gap-1.5 text-sm text-warning"><MapPinOff className="size-4 shrink-0" aria-hidden />{t('flag.no_location')}</p>
        ) : null}
        <span className="sr-only">{name}</span>
      </div>
    </li>
  );
}

function Photo({ id, label, onOpen, skip }: { id?: string; label: string; onOpen: () => void; skip: boolean }) {
  const { t } = useTranslation('mf-attendance');
  const q = useMfSelfieUrl(id);
  const box = 'grid size-20 shrink-0 place-items-center overflow-hidden rounded-md border border-line bg-surface-subtle';
  if (!id) {
    return (
      <div className={cn(box, 'text-fg-tertiary')} data-testid="att-photo-none">
        <span className="flex flex-col items-center gap-1 px-1 text-center text-xs">
          {skip ? null : <CameraOff className="size-5" aria-hidden />}
          {skip ? '—' : t('drawer.noPhoto')}
        </span>
      </div>
    );
  }
  return (
    <button type="button" onClick={onOpen} aria-label={label} className={cn(box, 'hover:border-primary focus-visible:outline-2 focus-visible:outline-primary')} data-testid="att-photo">
      {q.isLoading ? <Skeleton className="size-full" /> : q.data?.url ? (
        // eslint-disable-next-line @next/next/no-img-element -- presigned storage URL, static export has no image optimizer
        <img src={q.data.url} alt="" className="size-full object-cover" />
      ) : <ImageOff className="size-5 text-fg-tertiary" aria-hidden />}
    </button>
  );
}

function ZoomPhoto({ id, alt }: { id: string | null; alt: string }) {
  const { t } = useTranslation('mf-attendance');
  const q = useMfSelfieUrl(id);
  return (
    <div className="grid min-h-64 place-items-center overflow-hidden rounded-md bg-surface-subtle">
      {q.isLoading ? <Skeleton className="h-72 w-full" /> : q.data?.url ? (
        // eslint-disable-next-line @next/next/no-img-element -- presigned storage URL, static export has no image optimizer
        <img src={q.data.url} alt={alt} className="max-h-[70vh] w-auto max-w-full object-contain" />
      ) : (
        <p className="flex flex-col items-center gap-2 py-10 text-sm text-fg-tertiary"><ImageOff className="size-6" aria-hidden />{t('drawer.photoFailed')}</p>
      )}
    </div>
  );
}
