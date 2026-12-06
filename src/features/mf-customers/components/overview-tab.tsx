'use client';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Phone, Pencil, Plus, Trash2, UserRound, Users } from 'lucide-react';
import { mfApi, unwrapMf } from '@/shared/api/mf-client';
import { useMfCan } from '@/shared/auth/mf-session';
import { formatDate, pickText } from '@/shared/lib/format';
import { useUi } from '@/shared/lib/ui-store';
import { Badge } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';
import { Card, CardHeader } from '@/shared/ui/card';
import { DescList } from '@/shared/ui/page';
import { Avatar } from '@/shared/ui/primitives';
import type { MfCustomer } from '../api/hooks';
import { maskPhone, nidView, pickName } from '../model/detail';
import { AssignDialog, EditDialog, PhoneAddDialog, PhoneRemoveDialog } from './member-dialogs';
import { SamityDialog } from './samity-dialog';
import { samityLabel, samityOf } from '../api/samity';

/** The member's photo (a short-lived link from the server); a monogram when there is none or it cannot be loaded. */
function MemberPhoto({ c }: { c: MfCustomer }) {
  const { t } = useTranslation('mf-customers');
  const mediaId = c.photo?.mediaId;
  const q = useQuery({ queryKey: ['mf-customers', 'photo', mediaId], enabled: !!mediaId, retry: false, staleTime: 240_000, queryFn: async () => (await unwrapMf(mfApi.GET('/mf/media/{id}/url', { params: { path: { id: mediaId! } } }))) as unknown as { url?: string } });
  const url = q.data?.url;
  return url
    // eslint-disable-next-line @next/next/no-img-element
    ? <img src={url} alt={t('d.photoAlt', { name: pickText(c.name) })} className="size-20 rounded-md border border-line object-cover" />
    : <Avatar name={pickText(c.name)} className="size-20 text-xl" />;
}

export function PhonesCard({ c }: { c: MfCustomer }) {
  const { t } = useTranslation('mf-customers');
  const canManage = useMfCan('mf.customer.phone.manage');
  const [adding, setAdding] = useState(false);
  const [removing, setRemoving] = useState<string | null>(null);
  const label = (l: string) => t(`d.label.${l}`, { defaultValue: l });
  return (
    <Card>
      <CardHeader title={t('d.contact')} actions={canManage && c.status !== 'closed' ? <Button size="sm" className="[@media(pointer:coarse)]:h-11" variant="secondary" onClick={() => setAdding(true)}><Plus className="size-4" aria-hidden />{t('d.phoneAdd')}</Button> : undefined} />
      <ul className="divide-y divide-line" data-testid="mf-phones">
        {c.phones.map((p) => (
          <li key={p.number} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3">
            <Phone className="size-4 shrink-0 text-fg-tertiary" aria-hidden />
            <a href={`tel:${p.number}`} className="tabular inline-flex items-center font-mono text-base text-fg hover:text-primary [@media(pointer:coarse)]:min-h-11">{p.number}</a>
            <Badge tone={p.of === 'guarantor' ? 'warning' : 'neutral'} icon={false}>{t(`d.of.${p.of}`)}</Badge>
            <span className="text-sm text-fg-secondary">{label(p.label)}</span>
            {p.label !== 'self' && canManage ? <Button className="ms-auto" variant="ghost" size="icon" aria-label={t('d.phoneRemoveAria', { number: maskPhone(p.number) })} onClick={() => setRemoving(p.number)}><Trash2 className="size-4 text-danger" aria-hidden /></Button> : null}
            {p.addedAt ? <span className="basis-full text-xs text-fg-tertiary">{t('d.addedBy', { name: pickName(p.addedBy?.name, useUi.getState().locale) || '—', date: formatDate(p.addedAt) })}</span> : null}
          </li>
        ))}
      </ul>
      {adding ? <PhoneAddDialog c={c} onClose={() => setAdding(false)} /> : null}
      {removing ? <PhoneRemoveDialog c={c} number={removing} masked={maskPhone(removing)} onClose={() => setRemoving(null)} /> : null}
    </Card>
  );
}

export function OverviewTab({ c }: { c: MfCustomer }) {
  const { t } = useTranslation('mf-customers');
  const locale = useUi((s) => s.locale);
  const canEdit = useMfCan('mf.customer.edit');
  const canNid = useMfCan('mf.customer.nid.view');
  const [dlg, setDlg] = useState<'edit' | 'assign' | 'samity' | null>(null);
  const nid = nidView(canNid ? c.nid : null, c.nidLast4);
  const addr = [c.address.line, c.address.village, c.address.union, c.address.upazila, c.address.district].filter(Boolean).join(', ');
  const assignee = pickName(c.assignee?.name, locale);
  const samity = samityOf(c);
  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_380px]">
      <div className="space-y-4">
        <Card>
          <CardHeader title={t('d.personal')} actions={canEdit ? <Button size="sm" className="[@media(pointer:coarse)]:h-11" variant="secondary" onClick={() => setDlg('edit')}><Pencil className="size-4" aria-hidden />{t('d.edit')}</Button> : undefined} />
          <div className="flex flex-col gap-4 p-4 sm:flex-row">
            <MemberPhoto c={c} />
            <DescList className="min-w-0 flex-1" items={[
              { label: t('f.father'), value: c.fatherName || '—' },
              { label: t('f.mother'), value: c.motherName || '—' },
              { label: t('f.nid'), value: <span className="font-mono" data-testid="mf-nid" data-masked={nid.masked}>{nid.text}</span> },
              { label: t('d.memberNo'), value: c.memberNo ?? '—' },
              { label: t('samity.label'), value: <span className="inline-flex flex-wrap items-center gap-2" data-testid="mf-samity">{samity ? samityLabel(samity) : <span className="text-fg-tertiary">{t('samity.notGiven')}</span>}{canEdit && c.status !== 'closed' ? <Button size="sm" className="[@media(pointer:coarse)]:h-11" variant="ghost" onClick={() => setDlg('samity')} data-testid="mf-samity-change"><Users className="size-4" aria-hidden />{t('samity.change')}</Button> : null}</span> },
              { label: t('assignee'), value: <span className="inline-flex flex-wrap items-center gap-2">{assignee || t('unassign')}{canEdit ? <Button size="sm" className="[@media(pointer:coarse)]:h-11" variant="ghost" onClick={() => setDlg('assign')}><UserRound className="size-4" aria-hidden />{t('d.assign')}</Button> : null}</span> },
              { label: t('d.created'), value: `${formatDate(c.createdAt)} · ${pickName(c.createdBy?.name, locale) || '—'}` },
              { label: t('f.address'), value: addr || '—', full: true },
              ...(c.note ? [{ label: t('d.note'), value: c.note, full: true }] : []),
              ...(c.closedReason ? [{ label: t('d.closedReason'), value: c.closedReason, full: true }] : []),
            ]} />
          </div>
        </Card>
        <Card>
          <CardHeader title={t('sections.guarantor')} />
          <DescList className="p-4" items={[
            { label: t('f.gName'), value: c.guarantor.name || '—' },
            { label: t('d.relation'), value: c.guarantor.relation || '—' },
            { label: t('f.gPhone'), value: <span className="font-mono" data-testid="mf-guarantor-phone">{maskPhone(c.guarantor.phone)}</span> },
            { label: t('f.gAddress'), value: c.guarantor.address || '—', full: true },
          ]} />
        </Card>
      </div>
      <div className="space-y-4">
        <PhonesCard c={c} />
      </div>
      {dlg === 'edit' ? <EditDialog c={c} onClose={() => setDlg(null)} /> : null}
      {dlg === 'assign' ? <AssignDialog c={c} onClose={() => setDlg(null)} /> : null}
      {dlg === 'samity' ? <SamityDialog c={c} onClose={() => setDlg(null)} /> : null}
    </div>
  );
}
