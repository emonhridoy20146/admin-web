'use client';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Bot, CameraOff, CloudUpload, ImageOff, MapPinOff, Minus, PencilLine, ShieldAlert, Smartphone, TimerReset, Trash2, TriangleAlert, UploadCloud, type LucideIcon } from 'lucide-react';
import { cn } from '@/shared/lib/cn';
import { useUi } from '@/shared/lib/ui-store';
import { formatDate, formatDateTime, formatDuration, formatNumber, formatTime, pickText } from '@/shared/lib/format';
import { ErrorBanner, Skeleton } from '@/shared/ui/feedback';
import { Badge } from '@/shared/ui/badge';
import { Dialog, Drawer } from '@/shared/ui/overlay';
import { Button } from '@/shared/ui/button';
import { Can } from '@/shared/ui/can';
import { ConfirmTypeDialog } from '@/shared/ui/confirm-type-dialog';
import { useDeleteDayPhotos, useEvents, useMinAppVersion, useSelfieUrl, useUserName, type AttendanceDay, type AttendanceEvent } from '../api/attendance';
import { deletablePhotos, eventFlags, summariseEvents, type EventFlag } from '../model/attendance';
import { arrivalDelayMin, geoReasonOf, isOldApp, selfieStateOf, sourceOf, uploadStuck } from '../model/diagnostics';
import { DeviceHealthPanel } from './device-health-panel';
import { OverridePanel } from './override-panel';
import { TrackingGapsPanel } from '@/features/location';

const FLAG_ICON: Record<EventFlag, LucideIcon> = { no_selfie: CameraOff, no_location: MapPinOff, mock_location: ShieldAlert, clock_skew: TimerReset, late_sync: UploadCloud };
const FLAG_TONE: Record<EventFlag, 'danger' | 'warning' | 'neutral'> = { no_selfie: 'danger', no_location: 'warning', mock_location: 'danger', clock_skew: 'warning', late_sync: 'neutral' };
/** FR-W-079: "no photo" and "no location" are said in words on the event (why), so their flag chips are not repeated. */
const SAID_IN_WORDS: ReadonlySet<EventFlag> = new Set(['no_selfie', 'no_location']);

/** FR-ATT-001: every attendance event of one staff member on one day, each with the photo taken at that moment. */
export function DayDrawer({ target, onClose }: { target: { userId: string; name: string; date: string; day?: AttendanceDay } | null; onClose: () => void }) {
  const { t } = useTranslation('attendance');
  useUi((s) => s.locale);
  useUi((s) => s.bnDigits);
  const q = useEvents(target?.userId ?? null, target?.date ?? '');
  const [zoom, setZoom] = useState<AttendanceEvent | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const del = useDeleteDayPhotos();
  const sum = summariseEvents(q.data);
  const photos = deletablePhotos(q.data);

  return (
    <>
      <Drawer open={!!target} onOpenChange={(o) => !o && onClose()} title={target?.name ?? ''} subtitle={target ? formatDate(target.date, { withYear: true }) : undefined}>
        {/* FR-W-082: an admin override is shown over the recorded punches, which stay as evidence */}
        {target ? <OverridePanel userId={target.userId} name={target.name} date={target.date} day={target.day ?? (q.data?.[0]?.override ? ({ override: q.data[0].override } as AttendanceDay) : undefined)} className="mb-4" /> : null}
        {q.error ? <ErrorBanner error={q.error} onRetry={() => q.refetch()} /> : null}
        {q.isLoading ? (
          <div className="space-y-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-24 rounded-md" />)}</div>
        ) : q.data && !q.data.length ? (
          <p className="py-10 text-center text-sm text-fg-tertiary">{t('events.empty')}</p>
        ) : q.data ? (
          <>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <p className={cn('text-sm', sum.noPhoto > 0 ? 'text-danger' : 'text-fg-secondary')}>
                {sum.noPhoto > 0 ? t('events.summaryMissing', { n: formatNumber(sum.noPhoto), total: formatNumber(sum.total) }) : t('events.summary', { n: formatNumber(sum.withPhoto), total: formatNumber(sum.total) })}
                {sum.deleted > 0 ? ` ${t('events.summaryDeleted', { n: formatNumber(sum.deleted) })}` : ''}
              </p>
              {photos > 0 ? (
                <Can permission="media.delete">
                  <Button variant="secondary" size="sm" className="text-danger [@media(pointer:coarse)]:h-11" onClick={() => setConfirmDelete(true)}>
                    <Trash2 className="size-4" aria-hidden />
                    {t('events.deletePhotos.button')}
                  </Button>
                </Can>
              ) : null}
            </div>
            <ol className="space-y-3">
              {q.data.map((e) => (
                <EventRow key={e.id} e={e} label={t('events.openPhoto', { event: t(`event.${e.type}`) })} onOpen={() => setZoom(e)} />
              ))}
            </ol>
            {/* FR-W-080: when GPS was off or nothing arrived from the phone that day */}
            <TrackingGapsPanel userId={target?.userId ?? null} date={target?.date ?? ''} className="mt-4" />
            {/* FR-W-079: the phone as it last reported, next to the records it sent */}
            <DeviceHealthPanel userId={target?.userId ?? null} className="mt-4" />
          </>
        ) : null}
      </Drawer>

      {target ? (
        <ConfirmTypeDialog
          open={confirmDelete}
          onOpenChange={setConfirmDelete}
          title={t('events.deletePhotos.title')}
          word="DELETE"
          confirmLabel={t('events.deletePhotos.confirm', { n: formatNumber(photos) })}
          onConfirm={() => del.mutateAsync({ userId: target.userId, date: target.date })}
        >
          <p className="text-sm text-fg">{t('events.deletePhotos.body', { n: formatNumber(photos), name: target.name, date: formatDate(target.date, { withYear: true }) })}</p>
          <p className="text-sm text-fg-secondary">{t('events.deletePhotos.where')}</p>
        </ConfirmTypeDialog>
      ) : null}

      <Dialog open={!!zoom} onOpenChange={(o) => !o && setZoom(null)} title={zoom && target ? t('events.photoTitle', { name: target.name, event: t(`event.${zoom.type}`), time: formatTime(zoom.at) }) : ''}>
        <ZoomPhoto id={zoom?.selfieMediaId ?? null} alt={zoom && target ? t('events.photoAlt', { name: target.name, event: t(`event.${zoom.type}`) }) : ''} />
      </Dialog>
    </>
  );
}

/** One attendance record with why it has no location or photo (05-api-contract §3.9r). */
function EventRow({ e, label, onOpen }: { e: AttendanceEvent; label: string; onOpen: () => void }) {
  const { t } = useTranslation('attendance');
  const locale = useUi((s) => s.locale);
  const min = useMinAppVersion();
  const src = sourceOf(e);
  const by = useUserName(src === 'correction' ? e.correction?.by : null);
  const byName = pickText(by.data ?? undefined, locale);
  const geo = geoReasonOf(e);
  const photo = selfieStateOf(e);
  const stuck = uploadStuck(e);
  const delay = arrivalDelayMin(e);
  const sameDay = !!e.receivedAt && formatDate(e.receivedAt) === formatDate(e.at);
  const old = isOldApp(e.appVersion, min);
  return (
    <li className={cn('flex gap-3 rounded-md border border-line bg-surface p-3', e.replaced && 'opacity-60')} data-testid="attendance-event" data-event={e.type}>
      <Selfie event={e} state={photo} stuck={stuck} label={label} onOpen={onOpen} />
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex flex-wrap items-baseline justify-between gap-x-2">
          <p className={cn('text-base font-medium text-fg', e.replaced && 'line-through')}>{t(`event.${e.type}`)}</p>
          <p className="tabular text-sm text-fg-secondary">{formatTime(e.at)}</p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {src === 'app' && <Badge tone="neutral" icon={Smartphone} testId="event-source">{t('diag.source.app')}</Badge>}
          {src === 'system' && <Badge tone="warning" icon={Bot} testId="event-source">{t('diag.source.system')}</Badge>}
          {src === 'correction' && (
            <Badge tone="neutral" icon={PencilLine} testId="event-source">{byName ? t('diag.source.correctionBy', { name: byName }) : t('diag.source.correction')}</Badge>
          )}
          {e.replaced && <Badge tone="neutral" icon={false}>{t('events.replaced')}</Badge>}
          {eventFlags(e).filter((f) => !SAID_IN_WORDS.has(f)).map((f) => <Badge key={f} tone={FLAG_TONE[f]} icon={FLAG_ICON[f]}>{t(`events.flag.${f}`)}</Badge>)}
        </div>
        {src === 'system' && <p className="text-sm text-fg-secondary">{t('diag.systemWhy')}</p>}
        {src === 'correction' && (
          <p className="text-sm text-fg-secondary">
            {e.correction?.reason ? <><span className="text-fg-tertiary">{t('diag.reason')}:</span> <span lang={locale}>{e.correction.reason}</span> · </> : null}
            {t('diag.correctionWhy')}
          </p>
        )}
        {/* photo */}
        {photo === 'deleted' && e.selfieDeleted ? (
          <p className="text-sm text-fg-secondary" data-testid="selfie-deleted">
            {t('events.deletedBy', { name: e.selfieDeleted.byName })} · <span className="tabular">{formatDateTime(e.selfieDeleted.at)}</span>
          </p>
        ) : photo === 'pending_on_phone' ? (
          <p className={cn('flex flex-wrap items-center gap-1.5 text-sm', stuck ? 'text-danger' : 'text-fg-secondary')} data-testid="selfie-state" data-state={photo}>
            <CloudUpload className="size-4 shrink-0" aria-hidden />
            {e.selfiePendingSince ? t('diag.photo.pendingSince', { time: formatDateTime(e.selfiePendingSince) }) : t('diag.photo.pending')}
            {stuck && <Badge tone="danger" icon={TriangleAlert} testId="upload-stuck">{t('diag.photo.stuck')}</Badge>}
          </p>
        ) : photo === 'missing' ? (
          <p className="flex items-center gap-1.5 text-sm text-danger" data-testid="selfie-state" data-state={photo}>
            <CameraOff className="size-4 shrink-0" aria-hidden />
            {t('diag.photo.missing')}
          </p>
        ) : null}
        {/* location */}
        {geo ? (
          <p className="flex items-center gap-1.5 text-sm text-warning" data-testid="geo-reason" data-reason={geo}>
            <MapPinOff className="size-4 shrink-0" aria-hidden />
            {t(`diag.geo.${geo}`)}
          </p>
        ) : e.geo && typeof e.geo.accuracyM === 'number' ? (
          <p className="tabular text-xs text-fg-tertiary">{t('events.accuracy', { n: formatNumber(Math.round(e.geo.accuracyM)) })}</p>
        ) : null}
        {/* sent late: the phone was offline */}
        {delay != null && e.receivedAt ? (
          <p className="tabular text-sm text-fg-secondary" data-testid="arrival-delay">
            {t('diag.delay', { done: formatTime(e.at), received: sameDay ? formatTime(e.receivedAt) : formatDateTime(e.receivedAt), d: formatDuration(delay) })}
          </p>
        ) : null}
        {e.appVersion ? (
          <p className="flex flex-wrap items-center gap-1.5 text-xs text-fg-tertiary" data-testid="app-version">
            <span>{t('diag.appVersion', { v: e.appVersion })}</span>
            {old && <Badge tone="warning" icon={TriangleAlert} testId="old-app">{t('diag.oldApp', { min })}</Badge>}
          </p>
        ) : null}
      </div>
    </li>
  );
}

function Selfie({ event, state, stuck, label, onOpen }: { event: AttendanceEvent; state: ReturnType<typeof selfieStateOf>; stuck: boolean; label: string; onOpen: () => void }) {
  const { t } = useTranslation('attendance');
  const q = useSelfieUrl(state === 'attached' ? event.selfieMediaId : null);
  const box = 'grid size-20 shrink-0 place-items-center overflow-hidden rounded-md border border-line bg-surface-subtle';
  const slot = (Icon: LucideIcon, text: string, tone: string) => (
    <div className={cn(box, tone)} data-testid="photo-slot" data-state={state}>
      <span className="flex flex-col items-center gap-1 px-1 text-center text-xs">
        <Icon className="size-5" aria-hidden />
        {text}
      </span>
    </div>
  );
  // FR-MED-004: the log stays where the photo was
  if (state === 'deleted') return slot(Trash2, t('events.photoDeleted'), 'text-fg-tertiary');
  // FR-W-079: why there is no photo, in the photo's place
  if (state === 'pending_on_phone') return slot(stuck ? TriangleAlert : CloudUpload, stuck ? t('diag.slot.stuck') : t('diag.slot.onPhone'), stuck ? 'border-danger text-danger' : 'text-fg-secondary');
  if (state === 'missing') return slot(CameraOff, t('diag.slot.missing'), 'text-danger');
  if (state === 'none_required' || !event.selfieMediaId) return slot(Minus, t('diag.slot.notNeeded'), 'text-fg-tertiary');
  return (
    <button type="button" onClick={onOpen} aria-label={label} className={cn(box, 'hover:border-primary focus-visible:outline-2 focus-visible:outline-primary')}>
      {q.isLoading ? (
        <Skeleton className="size-full" />
      ) : q.data?.url ? (
        // eslint-disable-next-line @next/next/no-img-element -- presigned storage URL, static export has no image optimizer
        <img src={q.data.url} alt="" className="size-full object-cover" />
      ) : (
        <ImageOff className="size-5 text-fg-tertiary" aria-hidden />
      )}
    </button>
  );
}

function ZoomPhoto({ id, alt }: { id: string | null; alt: string }) {
  const { t } = useTranslation('attendance');
  const q = useSelfieUrl(id);
  return (
    <div className="grid min-h-64 place-items-center overflow-hidden rounded-md bg-surface-subtle">
      {q.isLoading ? (
        <Skeleton className="h-72 w-full" />
      ) : q.data?.url ? (
        // eslint-disable-next-line @next/next/no-img-element -- presigned storage URL, static export has no image optimizer
        <img src={q.data.url} alt={alt} className="max-h-[70vh] w-auto max-w-full object-contain" />
      ) : (
        <p className="flex flex-col items-center gap-2 py-10 text-sm text-fg-tertiary">
          <ImageOff className="size-6" aria-hidden />
          {t('events.photoFailed')}
        </p>
      )}
    </div>
  );
}
