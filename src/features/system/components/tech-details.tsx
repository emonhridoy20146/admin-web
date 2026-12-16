'use client';
import { useTranslation } from 'react-i18next';

/** The raw error or code behind a plain sentence, folded away (audit list B: no raw technical text up front). */
export function TechDetails({ text }: { text: string }) {
  const { t } = useTranslation('system');
  return (
    <details className="mt-1 text-xs text-fg-secondary">
      <summary className="inline-flex min-h-6 cursor-pointer items-center rounded-sm hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 [@media(pointer:coarse)]:min-h-11">{t('details')}</summary>
      <span className="mt-1 block break-words font-mono">{text}</span>
    </details>
  );
}
