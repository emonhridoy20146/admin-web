'use client';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { DEFAULT_POINT, inBangladesh, type LatLng } from '@/shared/map/geo';
import { MapPicker } from '@/shared/map/map-picker';
import { useMfSession } from '@/shared/auth/mf-session';
import { Button } from '@/shared/ui/button';
import { ErrorBanner } from '@/shared/ui/feedback';
import { Field, Input, Textarea } from '@/shared/ui/form';
import { Dialog } from '@/shared/ui/overlay';
import { PLACE_ICONS, PlaceGlyph } from '@/features/places';
import { usePlaceMutations, type MfPlace } from '../api/hooks';

/** Put a place on the map, or change one. The spot is picked by moving the map under a fixed pin; only the office (`mf.place.manage`) can move an existing place. */
export function MfPlaceDialog({ place, canMove, onClose }: { place: MfPlace | null; canMove: boolean; onClose: () => void }) {
  const { t } = useTranslation('mf-places');
  const m = usePlaceMutations();
  const home = useMfSession((s) => s.me?.branches[0]);
  const [name, setName] = useState(place?.name ?? '');
  const [icon, setIcon] = useState<string>(place?.icon ?? 'shop');
  const [note, setNote] = useState(place?.note ?? '');
  const [point, setPoint] = useState<LatLng>(place?.location ?? (home ? DEFAULT_POINT : DEFAULT_POINT));
  const [touched, setTouched] = useState(false);
  const err = m.create.error ?? m.edit.error;
  const nameErr = touched && (!name.trim() ? t('errors.required') : name.trim().length > 80 ? t('errors.tooLong') : undefined);
  const pointOk = inBangladesh(point);
  const save = async () => {
    setTouched(true);
    if (!name.trim() || name.trim().length > 80 || !pointOk) return;
    if (place) await m.edit.mutateAsync({ id: place.id, body: { name: name.trim(), icon, note: note.trim() || null, ...(canMove && (point.lat !== place.location.lat || point.lng !== place.location.lng) ? { location: point } : {}) } });
    else await m.create.mutateAsync({ clientId: crypto.randomUUID(), name: name.trim(), icon, note: note.trim() || null, location: point });
    toast.success(t(place ? 'saved' : 'added'));
    onClose();
  };
  const spotEditable = !place || canMove;
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()} title={place ? t('editTitle') : t('addTitle')} description={t('hint')}
      footer={<><Button variant="secondary" onClick={onClose}>{t('cancel')}</Button><Button loading={m.create.isPending || m.edit.isPending} onClick={() => void save()}>{t('save')}</Button></>}>
      <div className="space-y-3">
        {err ? <ErrorBanner error={err} /> : null}
        <Field label={t('name')} error={nameErr} required>{(id) => <Input id={id} value={name} maxLength={80} onChange={(e) => setName(e.target.value)} />}</Field>
        <div role="radiogroup" aria-label={t('icon')} className="flex flex-wrap gap-1.5">
          {PLACE_ICONS.map((i) => (
            <button key={i} type="button" role="radio" aria-checked={icon === i} onClick={() => setIcon(i)}
              className={`flex min-h-10 items-center gap-1.5 rounded-md border px-2.5 text-sm ${icon === i ? 'border-primary bg-primary-subtle text-primary-subtle-fg' : 'border-line bg-surface text-fg-secondary hover:bg-surface-hover'}`}>
              <PlaceGlyph icon={i} />{t(`icons.${i}`)}
            </button>
          ))}
        </div>
        <Field label={t('note')}>{(id) => <Textarea id={id} rows={2} maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} />}</Field>
        {spotEditable ? (
          <div>
            <p className="mb-1 text-sm font-medium text-fg">{t('spot')}</p>
            <div className="h-64 overflow-hidden rounded-md border border-line"><MapPicker label={t('spot')} value={point} onChange={setPoint} zoom={place ? 17 : 15} className="h-full" /></div>
            {!pointOk ? <p role="alert" className="mt-1 text-xs text-danger">{t('errors.outside')}</p> : <p className="mt-1 font-mono text-xs text-fg-tertiary">{point.lat.toFixed(5)}, {point.lng.toFixed(5)}</p>}
          </div>
        ) : <p className="text-sm text-fg-secondary">{t('staffNoMove')}</p>}
      </div>
    </Dialog>
  );
}
