'use client';
import Link from 'next/link';
import { forwardRef } from 'react';
import { Check, ExternalLink, LoaderCircle } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { pickText } from '@/shared/lib/format';
import { Button } from '@/shared/ui/button';
import { Notice } from './wizard-ui';
import type { MfCustomerListItem } from '../api/hooks';

export type DupState = 'idle' | 'checking' | 'clear' | 'match' | 'error';

/** One line under a field while the duplicate check runs / found nothing: calm, small, with an icon (never colour alone). */
export function DupHint({ state }: { state: DupState }) {
  const { t } = useTranslation('mf-customers');
  if (state === 'checking') return <p role="status" className="flex items-center gap-1.5 text-xs text-fg-tertiary"><LoaderCircle className="size-3.5 animate-spin" aria-hidden />{t('wiz.dup.checking')}</p>;
  if (state === 'clear') return <p role="status" className="flex items-center gap-1.5 text-xs text-success"><Check className="size-3.5" aria-hidden />{t('wiz.dup.clear')}</p>;
  if (state === 'error') return <p role="status" className="text-xs text-fg-tertiary">{t('wiz.dup.failed')}</p>;
  return null;
}

/**
 * The friendly duplicate warning: names the member(s) it matched (name, code, branch, a link to their page), never an id.
 * A mobile match can be accepted ("continue anyway"); an NID match cannot, the server refuses a second member with the same NID.
 */
export const DupCard = forwardRef<HTMLDivElement, { kind: 'phone' | 'gPhone' | 'nid'; matches: MfCustomerListItem[]; acked?: boolean; onAck?: () => void; onUndo?: () => void }>(function DupCard({ kind, matches, acked, onAck, onUndo }, ref) {
  const { t } = useTranslation('mf-customers');
  if (kind === 'nid') {
    return <Notice noticeRef={ref} tabIndex={-1} tone="danger" role="alert" title={t('wiz.dup.nidTitle')}>{t('wiz.dup.nidBody')}</Notice>;
  }
  if (acked) {
    return (
      <Notice noticeRef={ref} tabIndex={-1} tone="neutral" role="status" title={t('wiz.dup.acked')} actions={<Button variant="ghost" onClick={onUndo}>{t('wiz.dup.undo')}</Button>}>
        <Names matches={matches} />
      </Notice>
    );
  }
  return (
    <Notice noticeRef={ref} tabIndex={-1} tone="warning" role="status" title={t(kind === 'phone' ? 'wiz.dup.phoneTitle' : 'wiz.dup.gPhoneTitle')} actions={<Button variant="secondary" onClick={onAck}>{t('wiz.dup.continue')}</Button>}>
      <Names matches={matches} />
      <p className="mt-1 text-fg-secondary">{t('wiz.dup.phoneBody')}</p>
    </Notice>
  );
});

function Names({ matches }: { matches: MfCustomerListItem[] }) {
  const { t } = useTranslation('mf-customers');
  return (
    <ul className="space-y-1">
      {matches.slice(0, 3).map((c) => (
        <li key={c.id} className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
          <span className="font-semibold">{pickText(c.name)}</span>
          <span className="tabular font-mono text-xs text-fg-secondary">{c.code}</span>
          <span className="text-fg-secondary">· {t('wiz.dup.inBranch', { branch: pickText(c.branch?.name) })}</span>
          <Link href={`/mf/customers/view/?id=${c.id}`} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-8 items-center gap-1 text-primary underline-offset-2 hover:underline"><ExternalLink className="size-3.5" aria-hidden />{t('wiz.dup.openMember', { name: pickText(c.name) })}</Link>
        </li>
      ))}
    </ul>
  );
}
