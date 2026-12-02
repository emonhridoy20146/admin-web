'use client';
import { useTranslation } from 'react-i18next';
import { Info } from 'lucide-react';

const RULES = ['perDay', 'absent', 'bigLate', 'smallLates', 'offDayDuty', 'overtime', 'target'] as const;

/** The owner's attendance and pay rules as the ERP applies them (owner 2026-11-30), shown next to the ERP's numbers. */
export function OwnerRules({ only }: { only?: readonly (typeof RULES)[number][] }) {
  const { t } = useTranslation('hr');
  return (
    <details className="rounded-md border border-line px-3.5 py-2.5 text-sm" data-testid="hr-rules-help">
      <summary className="flex min-h-11 cursor-pointer items-center gap-2 font-medium text-fg-secondary sm:min-h-0">
        <Info className="size-4 text-info" aria-hidden />
        {t('rules.title')}
      </summary>
      <ul className="mt-2 list-disc space-y-1 ps-5 text-fg-secondary">
        {(only ?? RULES).map((r) => <li key={r}>{t(`rules.${r}`)}</li>)}
      </ul>
    </details>
  );
}
