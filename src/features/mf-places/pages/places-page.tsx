'use client';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { MapPin, Pencil, Plus, Trash2 } from 'lucide-react';
import { MfPage } from '@/features/mf-session';
import { useMfCan, useMfSession } from '@/shared/auth/mf-session';
import { boundsOf } from '@/shared/map/geo';
import { MapView, type MapMarker } from '@/shared/map/map-view';
import { PageHeader } from '@/shared/ui/page';
import { Badge } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';
import { DataTable, type Column } from '@/shared/ui/data-table';
import { EmptyState } from '@/shared/ui/feedback';
import { SearchInput } from '@/shared/ui/form';
import { ReasonDialog } from '@/shared/ui/reason-dialog';
import { formatDate } from '@/shared/lib/format';
import { PlaceGlyph, placeLook } from '@/features/places';
import { usePlaceMutations, usePlaces, type MfPlace } from '../api/hooks';
import { MfPlaceDialog } from '../components/place-dialog';

export function MfPlacesPage() {
  return <MfPage permission="mf.place.view"><Inner /></MfPage>;
}

function Inner() {
  const { t } = useTranslation('mf-places');
  const me = useMfSession((s) => s.me);
  const canCreate = useMfCan('mf.place.create');
  const canManage = useMfCan('mf.place.manage');
  const [q, setQ] = useState('');
  const res = usePlaces(q);
  const m = usePlaceMutations();
  const [edit, setEdit] = useState<MfPlace | 'new' | null>(null);
  const [del, setDel] = useState<MfPlace | null>(null);
  const [focus, setFocus] = useState<string | null>(null);
  const rows = res.data?.items;
  const markers: MapMarker[] = useMemo(() => (rows ?? []).map((p) => { const l = placeLook({ icon: p.icon as never, pendingMove: null as never }); return { id: p.id, lat: p.location.lat, lng: p.location.lng, token: l.fill, title: p.name, label: p.name, tile: l, strong: p.id === focus, z: p.id === focus ? 3 : 1 }; }), [rows, focus]);
  const fit = useMemo(() => boundsOf(focus ? (rows ?? []).filter((p) => p.id === focus).map((p) => p.location) : (rows ?? []).map((p) => p.location), focus ? 0.003 : 0.01), [rows, focus]);
  const mine = (p: MfPlace) => p.source === 'mf' && (canManage || (canCreate && p.createdBy === me?.id));
  const columns: Column<MfPlace>[] = [
    { id: 'name', header: t('cols.name'), priority: 1, mobile: 'title', cell: (p) => <span className="flex min-w-0 items-center gap-2"><PlaceGlyph icon={p.icon as never} className="text-info" /><span className="truncate font-medium text-fg">{p.name}</span></span> },
    { id: 'icon', header: t('cols.kind'), priority: 2, mobile: 'subtitle', cell: (p) => t(`icons.${p.icon}`) },
    { id: 'source', header: t('cols.source'), priority: 2, mobile: 'badges', cell: (p) => (p.source === 'howlader' ? <Badge tone="neutral">{t('fromHowlader')}</Badge> : <Badge tone="info">{t('ours')}</Badge>) },
    { id: 'note', header: t('cols.note'), priority: 5, cell: (p) => <span className="line-clamp-1 text-fg-secondary">{p.note ?? '—'}</span> },
    { id: 'updated', header: t('cols.updated'), priority: 5, mobile: 'meta', cell: (p) => (p.updatedAt ? formatDate(p.updatedAt) : '—') },
    {
      id: 'actions', header: '', priority: 1, align: 'end',
      cell: (p) => (
        <span className="flex justify-end gap-1" onClick={(e) => e.stopPropagation()}>
          {mine(p) ? <Button size="sm" variant="ghost" aria-label={t('edit')} onClick={() => setEdit(p)}><Pencil className="size-4" /></Button> : null}
          {canManage && p.source === 'mf' ? <Button size="sm" variant="ghost" aria-label={t('remove')} onClick={() => setDel(p)}><Trash2 className="size-4" /></Button> : null}
        </span>
      ),
    },
  ];
  return (
    <>
      <PageHeader title={t('title')} actions={canCreate ? <Button onClick={() => setEdit('new')}><Plus className="size-4" aria-hidden />{t('add')}</Button> : undefined}><span>{t('subtitle')}</span></PageHeader>
      <div className="mb-3 grid gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <div>
          <SearchInput value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('search')} aria-label={t('search')} className="mb-3 w-full" />
          <DataTable tableId="mf-places" caption={t('title')} columns={columns} rows={rows} rowKey={(p) => p.id} loading={res.isLoading} error={res.error} onRetry={() => res.refetch()} onRowClick={(p) => setFocus(p.id)} activeRowKey={focus}
            empty={<EmptyState icon={MapPin} title={t('empty')} body={t('emptyBody')} action={canCreate ? <Button onClick={() => setEdit('new')}><Plus className="size-4" aria-hidden />{t('add')}</Button> : undefined} />} />
        </div>
        <div className="h-[60vh] min-h-80 overflow-hidden rounded-md border border-line shadow-e1 lg:sticky lg:top-20">
          <MapView label={t('title')} center={{ lat: 22.35, lng: 90.35 }} zoom={11} markers={markers} fit={fit} onMarkerClick={(id) => setFocus(id)} className="h-full" />
        </div>
      </div>
      {edit ? <MfPlaceDialog key={edit === 'new' ? 'new' : edit.id} place={edit === 'new' ? null : edit} canMove={canManage} onClose={() => setEdit(null)} /> : null}
      <ReasonDialog open={!!del} onOpenChange={(o) => !o && setDel(null)} title={t('removeTitle')} description={del?.name} minLength={0} destructive confirmLabel={t('remove')}
        onSubmit={async ({ reason }) => { if (!del) return; await m.remove.mutateAsync({ id: del.id, reason }); toast.success(t('removed')); }} />
    </>
  );
}
