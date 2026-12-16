'use client';
import { useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { Check, Link2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { cn } from '../lib/cn';
import { Button } from './button';

/**
 * "Copy link" for a filtered page (audit list B): the filters live in the link, so the whole address is the view.
 * Shown only when the page has something in its query; a manager can paste it into a chat and the reader lands on the same view.
 */
export function CopyLinkButton({ className }: { className?: string }) {
  const { t } = useTranslation();
  const sp = useSearchParams();
  const [copied, setCopied] = useState(false);
  useEffect(() => { if (!copied) return; const h = setTimeout(() => setCopied(false), 2000); return () => clearTimeout(h); }, [copied]);
  if (!sp || sp.toString() === '') return null;
  const copy = () => { void navigator.clipboard?.writeText(window.location.href).then(() => setCopied(true), () => undefined); };
  return (
    <Button variant="secondary" size="sm" onClick={copy} className={cn('print:hidden', className)} title={t('copyLink.help')} aria-label={copied ? t('copyLink.done') : t('copyLink.button')}>
      {copied ? <Check className="size-4 text-success" aria-hidden /> : <Link2 className="size-4" aria-hidden />}
      <span className="max-sm:sr-only" aria-hidden>{copied ? t('copyLink.done') : t('copyLink.button')}</span>
      <span className="sr-only" role="status">{copied ? t('copyLink.done') : ''}</span>
    </Button>
  );
}
