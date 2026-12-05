'use client';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { MfPage } from '@/features/mf-session';
import { PageHeader } from '@/shared/ui/page';
import { Button } from '@/shared/ui/button';
import { Input, Textarea } from '@/shared/ui/form';
import { Badge } from '@/shared/ui/badge';
import { Dialog } from '@/shared/ui/overlay';
import { ErrorBanner, Skeleton } from '@/shared/ui/feedback';
import { formatDate, pickText } from '@/shared/lib/format';
import { useCreateNotice, useNotices, useRecipients } from '../api/hooks';

export function MfNoticesPage() {
  return <MfPage permission="mf.notice.broadcast"><Inner /></MfPage>;
}

function Inner() {
  const { t } = useTranslation('mf-reports');
  const res = useNotices();
  const create = useCreateNotice();
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [ack, setAck] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);
  const rec = useRecipients(open);
  // The dialog names what will happen: the notice goes to every staff member of your branches.
  const send = () => {
    if (!title.trim() || !body.trim()) return;
    create.mutate({ title: { bn: title.trim() }, body: { bn: body.trim() }, requireAck: ack }, {
      onSuccess: () => { setTitle(''); setBody(''); setAck(false); setConfirm(false); toast.success(t('notices.sent')); },
      onError: () => setConfirm(false),
    });
  };
  return (
    <>
      <PageHeader title={t('notices.title')}><span>{t('notices.subtitle')}</span></PageHeader>
      <div className="mb-6 grid max-w-xl gap-2 rounded-md border border-line bg-surface p-3 shadow-e1">
        <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder={t('notices.titleField')} aria-label={t('notices.titleField')} maxLength={200} />
        <Textarea value={body} onChange={(e) => setBody(e.target.value)} placeholder={t('notices.bodyField')} aria-label={t('notices.bodyField')} rows={4} maxLength={4000} />
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={ack} onChange={(e) => setAck(e.target.checked)} />{t('notices.requireAck')}</label>
        {create.error ? <ErrorBanner error={create.error} /> : null}
        <div><Button onClick={() => setConfirm(true)} disabled={create.isPending || !title.trim() || !body.trim()}>{t('notices.send')}</Button></div>
      </div>
      {res.error ? <ErrorBanner error={res.error} onRetry={() => res.refetch()} /> : null}
      {res.isLoading ? <Skeleton className="h-32 w-full" /> : (
        <ul className="divide-y divide-line rounded-md border border-line bg-surface shadow-e1">
          {(res.data?.items ?? []).map((n) => (
            <li key={n.id} className="px-3 py-2 text-sm">
              <div className="flex items-center gap-2"><span className="font-medium">{pickText(n.title)}</span>{n.requireAck ? <Badge tone="warning">{t('notices.ack')}</Badge> : null}<span className="ml-auto text-xs text-fg-tertiary">{formatDate(n.createdAt)}</span></div>
              <p className="mt-1 text-fg-secondary">{pickText(n.body)}</p>
              <Button size="sm" variant="secondary" className="mt-2" onClick={() => setOpen(open === n.id ? null : n.id)}>{t('notices.whoRead')}</Button>
              {open === n.id ? (
                <ul className="mt-2 text-xs">
                  {(rec.data?.items ?? []).map((r) => <li key={r.userId} className="flex gap-2"><span>{pickText(r.name ?? undefined)} {r.employeeCode}</span><span className="ml-auto">{r.acked ? t('notices.acked') : t('notices.notAcked')}</span></li>)}
                </ul>
              ) : null}
            </li>
          ))}
          {res.data?.items.length ? null : <li className="p-4 text-sm text-fg-tertiary">{t('notices.empty')}</li>}
        </ul>
      )}
      <Dialog
        open={confirm}
        onOpenChange={setConfirm}
        title={t('notices.confirmTitle')}
        description={t('notices.confirm')}
        footer={<><Button variant="secondary" onClick={() => setConfirm(false)}>{t('notices.cancel')}</Button><Button loading={create.isPending} onClick={send}>{t('notices.send')}</Button></>}
      >
        <div className="space-y-1 text-sm"><p className="font-medium">{title}</p><p className="whitespace-pre-wrap text-fg-secondary">{body}</p></div>
      </Dialog>
    </>
  );
}
