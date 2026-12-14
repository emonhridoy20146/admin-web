'use client';
import { useTranslation } from 'react-i18next';
import { BellRing } from 'lucide-react';
import { formatDateTime } from '@/shared/lib/format';

const KNOWN = ['manager_review', 'office_fix', 'sent_for_approval'];

/**
 * FR-SYNC-007 (contract 1.100.0): what happens next with a collection the ERP stopped, and when the office was alerted.
 * In every case the receipt stays valid and the money is not collected again. An unknown hint is shown as its key.
 */
export function ConflictNext({ hint, notifiedAt }: { hint?: string | null; notifiedAt?: string | null }) {
  const { t } = useTranslation('collections');
  if (!hint && !notifiedAt) return null;
  return (
    <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-fg-secondary" data-testid="conflict-next">
      {hint && <span data-hint={hint}><span className="font-medium text-fg">{t('conflictNext.label')}</span> {KNOWN.includes(hint) ? t(`conflictNext.${hint}`) : hint}</span>}
      {notifiedAt && (
        <span className="inline-flex items-center gap-1 text-fg-tertiary">
          <BellRing className="size-3.5" aria-hidden />
          {t('conflictNext.notified', { time: formatDateTime(notifiedAt) })}
        </span>
      )}
    </p>
  );
}
