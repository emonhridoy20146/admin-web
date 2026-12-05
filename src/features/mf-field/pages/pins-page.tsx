'use client';
import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Check, Clock3, MapPinned, MoveRight, Ruler, TriangleAlert, X } from 'lucide-react';
import { cn } from '@/shared/lib/cn';
import { useUi } from '@/shared/lib/ui-store';
import { useMfCan } from '@/shared/auth/mf-session';
import { formatNumber, formatRelative, pickText } from '@/shared/lib/format';
import { oneOf, useUrlState } from '@/shared/lib/url-state';
import { pageCountOf, parsePage } from '@/shared/lib/pages';
import { boundsOf, haversineM } from '@/shared/map/geo';
import { MapView, type MapMarker } from '@/shared/map/map-view';
import { MfPage } from '@/features/mf-session';
import { PageHeader } from '@/shared/ui/page';
import { Card } from '@/shared/ui/card';
import { PagerBar } from '@/shared/ui/data-table';
import { EmptyState, ErrorBanner, Skeleton } from '@/shared/ui/feedback';
import { Badge } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';
import { Dialog } from '@/shared/ui/overlay';
import { Segmented } from '@/shared/ui/primitives';
import { ReasonDialog } from '@/shared/ui/reason-dialog';
import { pendingPinsKpi } from '../lib/pin-kpi';
import { usePinDecision, usePins, type MfPinRow } from '../api/hooks';
import { BranchFilter, StaffFilter } from '../components/mf-filters';
import { StatStrip, StatTile } from '../components/stat-tile';

export function PinsPage() {
  return <MfPage permission="mf.pin.approve" flag="mf.module.customers"><Inner /></MfPage>;
}

const TABS = ['pending', 'approved', 'rejected', 'superseded'] as const;
type Tab = (typeof TABS)[number];
export const PIN_PAGE = 20;
const FAR_M = 500;

/** How far the new spot is from the old one; the server's number when it sent one, else worked out here. */
const movedM = (p: MfPinRow) => (p.distanceM != null ? Math.round(p.distanceM) : p.currentPoint ? Math.round(haversineM(p.currentPoint, p.point)) : null);

function Inner() {
  const { t } = useTranslation('mf-field');
  useUi((s) => s.bnDigits);
  const locale = useUi((s) => s.locale);
  const url = useUrlState();
  const tab = oneOf(url.get('status'), TABS, 'pending') as Tab;
  const branch = url.get('branch');
  const staff = url.get('staff');
  const q = usePins({ status: tab, branchId: branch || undefined, userId: staff || undefined });
  const canDecide = useMfCan('mf.pin.approve');
  const decide = usePinDecision();
  const [approve, setApprove] = useState<MfPinRow | null>(null);
  const [reject, setReject] = useState<MfPinRow | null>(null);
  const all = q.data?.items ?? [];
  const counts = q.data?.counts;
  const kpi = pendingPinsKpi(tab === 'pending' && !q.isLoading ? all : undefined);
  const pages = pageCountOf(all.length, PIN_PAGE);
  const page = Math.min(parsePage(url.get('page')), pages);
  const shown = all.slice((page - 1) * PIN_PAGE, page * PIN_PAGE);
  const goPage = (n: number) => { url.set({ page: n > 1 ? String(n) : null }, { push: true }); window.scrollTo({ top: 0, behavior: 'smooth' }); };
  const nameOf = (p: MfPinRow) => pickText(p.customer?.name, locale);

  return (
    <>
      <PageHeader title={t('pins.title')}><span>{t('pins.subtitle')}</span></PageHeader>

      <StatStrip label={t('pins.title')}>
        <StatTile testId="kpi-pins-pending" label={t('pins.kpi.pending')} icon={MapPinned} tone={(counts?.pending ?? 0) > 0 ? 'info' : 'default'} loading={!counts} value={counts ? formatNumber(counts.pending ?? 0) : ''} onClick={() => url.set({ status: null, page: null })} active={tab === 'pending'} />
        <StatTile testId="kpi-pins-far" label={t('pins.kpi.far')} icon={Ruler} tone={kpi.far > 0 ? 'warning' : 'default'} value={kpi.known ? formatNumber(kpi.far) : '—'} />
        <StatTile testId="kpi-pins-oldest" label={t('pins.kpi.oldest')} icon={Clock3} value={kpi.oldest ? formatRelative(kpi.oldest) : '—'} />
      </StatStrip>

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Segmented
          label={t('pins.status')}
          value={tab}
          onChange={(v) => url.set({ status: v === 'pending' ? null : v, page: null })}
          options={TABS.map((s) => ({ value: s, label: t(`pins.tab.${s}`), count: counts?.[s] }))}
        />
        <BranchFilter value={branch} onChange={(id) => url.set({ branch: id, page: null })} />
        <StaffFilter value={staff} branchId={branch} onChange={(id) => url.set({ staff: id, page: null })} label={t('pins.by')} />
      </div>

      {q.error ? <ErrorBanner error={q.error} onRetry={() => q.refetch()} /> : null}
      {q.isLoading ? (
        <div className="grid gap-4 xl:grid-cols-2">{[0, 1].map((i) => <Skeleton key={i} className="h-72 rounded-md" />)}</div>
      ) : q.error ? null : !all.length ? (
        <Card><EmptyState icon={MapPinned} title={t(`pins.empty.${tab}`)} body={tab === 'pending' ? t('pins.emptyBody') : undefined} /></Card>
      ) : (
        <>
          <ul className="grid gap-4 xl:grid-cols-2" aria-label={t(`pins.tab.${tab}`)}>
            {shown.map((p) => <ProposalCard key={p.id} p={p} canDecide={canDecide && tab === 'pending'} onApprove={() => setApprove(p)} onReject={() => setReject(p)} />)}
          </ul>
          {all.length > PIN_PAGE && (
            <div className="mt-4 overflow-hidden rounded-md border border-line bg-surface shadow-e1 [&>nav]:border-t-0">
              <PagerBar pager={{ page, hasPrev: page > 1, hasNext: page < pages, onPrev: () => goPage(page - 1), onNext: () => goPage(page + 1), onPage: goPage, pageCount: pages, pageSize: PIN_PAGE, pageSizes: [PIN_PAGE], onPageSize: () => undefined, total: all.length, rowsOnPage: shown.length }} />
            </div>
          )}
        </>
      )}

      <Dialog
        open={!!approve}
        onOpenChange={(o) => !o && !decide.isPending && setApprove(null)}
        title={t('pins.approveTitle')}
        description={approve ? t('pins.approveDesc', { name: nameOf(approve) }) : undefined}
        footer={<><Button variant="secondary" onClick={() => setApprove(null)} disabled={decide.isPending}>{t('pins.back')}</Button><Button variant="primary" loading={decide.isPending} data-testid="pin-approve-confirm" onClick={() => decide.mutate({ id: approve!.id, decision: 'approve' }, { onSuccess: () => { toast.success(t('pins.approved')); setApprove(null); } })}>{t('pins.approve')}</Button></>}
      >
        {decide.error ? <ErrorBanner error={decide.error} /> : null}
      </Dialog>
      <ReasonDialog
        open={!!reject}
        onOpenChange={(o) => !o && setReject(null)}
        title={t('pins.rejectTitle')}
        description={reject ? t('pins.rejectDesc', { name: nameOf(reject) }) : undefined}
        minLength={5}
        destructive
        confirmLabel={t('pins.reject')}
        onSubmit={async ({ reason }) => { await decide.mutateAsync({ id: reject!.id, decision: 'reject', reason }); toast.success(t('pins.rejected')); }}
      />
    </>
  );
}

function ProposalCard({ p, canDecide, onApprove, onReject }: { p: MfPinRow; canDecide: boolean; onApprove: () => void; onReject: () => void }) {
  const { t } = useTranslation('mf-field');
  const locale = useUi((s) => s.locale);
  const moved = movedM(p);
  const far = (moved ?? 0) > FAR_M;
  const name = pickText(p.customer?.name, locale);
  const markers: MapMarker[] = useMemo(
    () => [
      ...(p.currentPoint ? [{ id: 'current', ...p.currentPoint, token: '--fg-secondary', title: t('pins.current'), hollow: true, strong: true }] : []),
      { id: 'proposed', ...p.point, token: '--primary', title: t('pins.proposed'), strong: true },
    ],
    [p, t],
  );
  const fit = useMemo(() => boundsOf([p.currentPoint, p.point].filter((x): x is { lat: number; lng: number } => !!x), 0.0015), [p]);
  const lines = useMemo(() => (p.currentPoint ? [[p.currentPoint, p.point] as [{ lat: number; lng: number }, { lat: number; lng: number }]] : []), [p]);
  const decided = p.status !== 'pending';
  return (
    <li className="overflow-hidden rounded-md border border-line bg-surface shadow-e1" data-testid="pin-card">
      <div className="flex flex-wrap items-start justify-between gap-3 px-4 py-3.5">
        <div className="min-w-0">
          <Link href={`/mf/customers/view/?id=${p.customerId}`} className="block truncate text-md font-semibold text-fg hover:text-primary" lang={locale}>{name}</Link>
          <p className="text-xs text-fg-tertiary"><span className="font-mono">{p.customer?.code}</span>{p.branch ? ` · ${pickText(p.branch.name, locale) || p.branch.code}` : ''}</p>
        </div>
        <div className="flex flex-wrap items-center justify-end gap-1.5">
          {p.status === 'approved' && <Badge tone="success">{t('pins.tab.approved')}</Badge>}
          {p.status === 'rejected' && <Badge tone="danger">{t('pins.tab.rejected')}</Badge>}
          {p.status === 'superseded' && <Badge tone="neutral">{t('pins.tab.superseded')}</Badge>}
          {p.mock && <Badge tone="danger" icon={TriangleAlert}>{t('pins.mock')}</Badge>}
          {far && !decided && <Badge tone="warning" icon={TriangleAlert}>{t('pins.far')}</Badge>}
        </div>
      </div>
      <div className="h-52 overflow-hidden border-y border-line">
        <MapView label={t('pins.mapOf', { name })} center={p.point} zoom={16} markers={markers} lines={lines} fit={fit} className="min-h-0 rounded-none border-0" />
      </div>
      <dl className="grid grid-cols-3 gap-px bg-line [&>*]:bg-surface">
        <Fact label={t('pins.moved')} value={moved == null ? t('pins.noPin') : t('pins.metres', { n: formatNumber(moved) })} warn={far} />
        <Fact label={p.method === 'gps' ? t('pins.accuracy') : t('pins.method.map')} value={p.method === 'gps' ? t('pins.plusMinus', { n: formatNumber(Math.round(p.accuracyM ?? 0)) }) : t('pins.method.map')} warn={p.method === 'gps' && (p.accuracyM ?? 0) > 50} />
        <Fact label={t('pins.by')} value={pickText(p.proposedBy?.name, locale) || '—'} sub={p.createdAt ? formatRelative(p.createdAt) : undefined} />
      </dl>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-line px-4 py-2 text-xs text-fg-secondary">
        <span className="inline-flex items-center gap-1.5"><span className="size-2.5 rounded-full border-2 border-fg-secondary" aria-hidden />{t('pins.current')}</span>
        <MoveRight className="size-3.5 text-fg-tertiary rtl:rotate-180" aria-hidden />
        <span className="inline-flex items-center gap-1.5"><span className="size-2.5 rounded-full bg-primary" aria-hidden />{t('pins.proposed')}</span>
      </div>
      {decided && (p.decidedBy || p.reason) && (
        <p className="border-t border-line px-4 py-2.5 text-sm text-fg-secondary">
          {p.decidedBy ? t('pins.decidedBy', { name: pickText(p.decidedBy.name, locale), when: p.decidedAt ? formatRelative(p.decidedAt) : '' }) : ''}
          {p.reason ? <span className="block text-fg" lang={/[ঀ-৿]/.test(p.reason) ? 'bn' : 'en'}>{t('pins.reasonIs', { reason: p.reason })}</span> : null}
        </p>
      )}
      {canDecide && (
        <div className="flex justify-end gap-2 border-t border-line px-4 py-3">
          <Button variant="destructive" onClick={onReject} aria-label={t('pins.rejectFor', { name })} data-testid="pin-reject"><X className="size-4" aria-hidden />{t('pins.reject')}</Button>
          <Button variant="primary" onClick={onApprove} aria-label={t('pins.approveFor', { name })} data-testid="pin-approve"><Check className="size-4" aria-hidden />{t('pins.approve')}</Button>
        </div>
      )}
    </li>
  );
}

function Fact({ label, value, sub, warn }: { label: string; value: string; sub?: string; warn?: boolean }) {
  return (
    <div className="min-w-0 px-4 py-2.5">
      <dt className="text-xs text-fg-tertiary">{label}</dt>
      <dd>
        <span className={cn('tabular flex items-center gap-1 truncate text-sm font-medium', warn ? 'text-warning' : 'text-fg')}>{warn && <TriangleAlert className="size-3.5 shrink-0" aria-hidden />}{value}</span>
        {sub && <span className="block text-xs text-fg-tertiary">{sub}</span>}
      </dd>
    </div>
  );
}
