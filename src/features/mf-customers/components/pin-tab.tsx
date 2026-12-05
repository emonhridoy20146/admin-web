'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Check, Crosshair, LocateFixed, MapPin, MapPinOff, MapPinPlus, X } from 'lucide-react';
import { useMfCan } from '@/shared/auth/mf-session';
import { formatDateTime, formatNumber, pickText } from '@/shared/lib/format';
import { useUi } from '@/shared/lib/ui-store';
import { DEFAULT_POINT, formatCoords, haversineM, inBangladesh, parseCoords, readLatLng, type LatLng } from '@/shared/map/geo';
import { MapPicker } from '@/shared/map/map-picker';
import { MapView, type MapMarker } from '@/shared/map/map-view';
import { Badge } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';
import { Card, CardHeader } from '@/shared/ui/card';
import { EmptyState, ErrorBanner, Skeleton } from '@/shared/ui/feedback';
import { Field, Input } from '@/shared/ui/form';
import { Dialog } from '@/shared/ui/overlay';
import { ReasonDialog } from '@/shared/ui/reason-dialog';
import type { MfCustomer } from '../api/hooks';
import { useMemberMutations, useMemberPinProposals, type MfHistoryRow } from '../api/detail-hooks';
import { PIN_TONE, pickName, type Lookups } from '../model/detail';
import { payLookOf } from './pay-pin-badge';

function SetPinDialog({ c, current, onClose }: { c: MfCustomer; current: LatLng | null; onClose: () => void }) {
  const { t } = useTranslation('mf-customers');
  const m = useMemberMutations(c.id);
  const [point, setPoint] = useState<LatLng>(current ?? DEFAULT_POINT);
  const [typed, setTyped] = useState('');
  const [typedBad, setTypedBad] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const outside = !inBangladesh(point);
  const moved = current ? haversineM(current, point) : null;
  return (
    <Dialog open wide onOpenChange={(o) => !o && onClose()} title={current ? t('d.pinMoveTitle') : t('d.pinSetTitle')} description={`${pickText(c.name)} · ${c.code}`}
      footer={<><Button variant="secondary" onClick={onClose}>{t('cancel')}</Button><Button variant="primary" disabled={outside} loading={m.setPin.isPending} onClick={() => m.setPin.mutateAsync({ lat: Number(point.lat.toFixed(6)), lng: Number(point.lng.toFixed(6)) }).then(onClose, setError)}>{t('d.pinSave')}</Button></>}>
      <div className="space-y-3">
        {error ? <ErrorBanner error={error} /> : null}
        <MapPicker value={point} onChange={setPoint} zoom={current ? 17 : 14} reference={current} referenceLabel={t('d.pinCurrent')} label={t('d.pinMapLabel', { name: pickText(c.name) })} className="h-[44dvh] min-h-56 sm:h-[340px]" />
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm" aria-live="polite">
          <span className="inline-flex items-center gap-1.5"><Crosshair className="size-4 text-primary" aria-hidden /><span className="tabular font-mono">{formatCoords(point)}</span></span>
          {moved != null ? <span className={moved > 500 ? 'text-warning' : 'text-fg-secondary'}>{t('d.pinMoved', { n: formatNumber(Math.round(moved)) })}</span> : null}
        </div>
        {outside ? <p role="alert" className="text-sm text-danger">{t('d.pinOutside')}</p> : null}
        <form onSubmit={(e) => { e.preventDefault(); const p = parseCoords(typed); setTypedBad(!p); if (p) setPoint(p); }}>
          <Field label={t('d.pinPaste')} error={typedBad ? t('d.pinPasteBad') : undefined}>
            {(id, d) => <div className="flex gap-2"><Input id={id} aria-describedby={d} dir="ltr" autoComplete="off" value={typed} onChange={(e) => { setTyped(e.target.value); setTypedBad(false); }} placeholder="22.16123, 90.42310" className="min-w-0 flex-1" /><Button type="submit" disabled={!typed.trim()}><LocateFixed className="size-4" aria-hidden />{t('d.pinGo')}</Button></div>}
          </Field>
        </form>
      </div>
    </Dialog>
  );
}

export function PinTab({ c, history, lookups }: { c: MfCustomer; history: MfHistoryRow[]; lookups: Lookups }) {
  const { t } = useTranslation('mf-customers');
  const locale = useUi((s) => s.locale);
  useUi((s) => s.bnDigits);
  const canPin = useMfCan('mf.pin.approve');
  const canPropose = useMfCan('mf.pin.propose');
  const props = useMemberPinProposals(c.id, canPin || canPropose);
  const m = useMemberMutations(c.id);
  const [dlg, setDlg] = useState<'set' | 'delete' | { reject: string } | null>(null);
  // Leaflet keeps its centre in pixels: a map made while its box was still being laid out (a tab opening) would stay
  // off-centre when the box grows, so the map is made (and remade) whenever the box has a settled width.
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = box.current;
    if (!el || typeof ResizeObserver === 'undefined') return setWidth(1);
    let t = 0;
    const ro = new ResizeObserver(() => { window.clearTimeout(t); t = window.setTimeout(() => setWidth(Math.round(el.getBoundingClientRect().width)), 120); });
    ro.observe(el);
    return () => { window.clearTimeout(t); ro.disconnect(); };
  }, []);
  const pin = c.location?.status === 'ok' ? readLatLng((c.location as { point?: unknown }).point) : null;
  const markers: MapMarker[] = useMemo(() => (pin ? [{ id: 'pin', lat: pin.lat, lng: pin.lng, token: '--ps-on-track-pin', title: pickText(c.name), pin: payLookOf(c.payState), strong: true }] : []), [pin?.lat, pin?.lng, c.payState]); // eslint-disable-line react-hooks/exhaustive-deps
  const pinHist = history.filter((h) => h.action === 'field.location');
  const list = props.data ?? [];
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <Card className="overflow-hidden lg:col-span-2">
        <CardHeader title={t('d.pinTitle')} subtitle={pin ? <span className="tabular font-mono" data-testid="mf-pin-coords">{formatCoords(pin)}</span> : t('d.noPin')}
          actions={canPin ? <>
            <Button size="sm" className="[@media(pointer:coarse)]:h-11" variant="primary" onClick={() => setDlg('set')}><MapPinPlus className="size-4" aria-hidden />{pin ? t('d.pinMove') : t('d.pinSet')}</Button>
            {pin ? <Button size="sm" className="[@media(pointer:coarse)]:h-11" variant="destructive" onClick={() => setDlg('delete')}><MapPinOff className="size-4" aria-hidden />{t('d.pinDelete')}</Button> : null}
          </> : undefined} />
        {pin ? <div ref={box} className="h-64 w-full sm:h-72">{width > 0 ? <MapView key={`${pin.lat},${pin.lng},${width}`} center={pin} zoom={16} markers={markers} label={t('d.pinMapLabel', { name: pickText(c.name) })} className="h-full w-full" /> : null}</div> : <EmptyState icon={MapPinOff} title={t('d.noPin')} body={t('d.noPinBody')} className="py-10" />}
      </Card>
      <Card className="overflow-hidden">
        <CardHeader title={t('d.proposals')} />
        {props.isLoading ? <div className="p-4"><Skeleton className="h-16" /></div> : props.error ? <div className="p-4"><ErrorBanner error={props.error} /></div> : list.length === 0 ? <EmptyState icon={MapPin} title={t('d.noProposals')} className="py-10" /> : (
          <ul className="divide-y divide-line" data-testid="mf-pin-proposals">
            {list.map((p) => (
              <li key={p.id} className="px-4 py-3">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone={PIN_TONE[p.status]} testId={`mf-proposal-${p.status}`}>{t(`d.proposal.${p.status}`)}</Badge>
                  <span className="text-sm text-fg-secondary">{t(`d.method.${p.method}`)}</span>
                  <span className="tabular font-mono text-sm">{formatCoords(p.point)}</span>
                </div>
                <p className="mt-0.5 text-sm text-fg-tertiary">
                  {pickName(p.proposedBy?.name, locale) || '—'} · {p.createdAt ? formatDateTime(p.createdAt) : '—'}
                  {p.distanceM != null ? ` · ${t('d.pinMoved', { n: formatNumber(Math.round(p.distanceM)) })}` : ''}
                </p>
                {p.status !== 'pending' && p.decidedBy ? <p className="text-sm text-fg-tertiary">{t('d.decidedBy', { name: pickName(p.decidedBy.name, locale) || '—', date: p.decidedAt ? formatDateTime(p.decidedAt) : '—' })}</p> : null}
                {p.reason ? <p className="text-sm text-fg-secondary">{p.reason}</p> : null}
                {p.status === 'pending' && canPin ? (
                  <div className="mt-2 flex flex-wrap gap-2">
                    <Button size="sm" variant="primary" className="[@media(pointer:coarse)]:h-11 bg-success hover:opacity-90" loading={m.decide.isPending} onClick={() => m.decide.mutate({ proposalId: p.id, decision: 'approve' })}><Check className="size-4" aria-hidden />{t('d.approve')}</Button>
                    <Button size="sm" className="[@media(pointer:coarse)]:h-11" variant="secondary" onClick={() => setDlg({ reject: p.id })}><X className="size-4 text-danger" aria-hidden />{t('d.reject')}</Button>
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </Card>
      <Card className="overflow-hidden">
        <CardHeader title={t('d.pinHistory')} />
        {pinHist.length === 0 ? <EmptyState icon={MapPin} title={t('d.noPinHistory')} className="py-10" /> : (
          <ul className="divide-y divide-line" data-testid="mf-pin-history">
            {pinHist.map((h) => {
              const b = readLatLng(h.before), a = readLatLng(h.after);
              return (
                <li key={h.id} className="px-4 py-3 text-sm">
                  <div className="flex flex-wrap items-center gap-2"><Badge tone={a ? 'info' : 'danger'} icon={a ? MapPinPlus : MapPinOff}>{a ? (b ? t('d.pinMoved2') : t('d.pinSet2')) : t('d.pinRemoved')}</Badge>{a ? <span className="tabular font-mono">{formatCoords(a)}</span> : null}</div>
                  <p className="mt-0.5 text-fg-tertiary">{(h.actor?.id && lookups.user(h.actor.id)) || t('d.someone')} · {formatDateTime(h.at)}</p>
                </li>
              );
            })}
          </ul>
        )}
      </Card>
      {dlg === 'set' ? <SetPinDialog c={c} current={pin} onClose={() => setDlg(null)} /> : null}
      <ReasonDialog open={dlg === 'delete'} onOpenChange={(o) => !o && setDlg(null)} title={t('d.pinDeleteTitle')} description={`${pickText(c.name)} · ${c.code}`} minLength={5} destructive confirmLabel={t('d.pinDelete')} onSubmit={(v) => m.deletePin.mutateAsync(v.reason)} />
      <ReasonDialog open={typeof dlg === 'object' && !!dlg} onOpenChange={(o) => !o && setDlg(null)} title={t('d.rejectTitle')} minLength={5} destructive confirmLabel={t('d.reject')} onSubmit={(v) => m.decide.mutateAsync({ proposalId: (dlg as { reject: string }).reject, decision: 'reject', reason: v.reason })} />
    </div>
  );
}
