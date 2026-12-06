'use client';
import { useTranslation } from 'react-i18next';
import { TriangleAlert } from 'lucide-react';
import { cn } from '@/shared/lib/cn';
import { Field, Textarea } from '@/shared/ui/form';

export const REASON_MIN = 5;
export const STATUS_REASONS = ['noNotice', 'sick', 'phoneBroken', 'approvedLeave'] as const;
export const PUNCH_REASONS = ['phoneOff', 'noNetwork', 'forgot', 'appProblem'] as const;

/** A quick reason fills the box; a text the person already wrote is kept and the chip is added after it. */
export function addReason(current: string, chip: string, chips: readonly string[]): string {
  const c = current.trim();
  if (!c || chips.includes(c)) return chip;
  return c.includes(chip) ? current : `${c}। ${chip}`;
}

/** The reason box with one-tap reasons. The reason is required (5+ characters) and goes to the audit log. */
export function ReasonField({ value, onChange, kind, error }: { value: string; onChange: (v: string) => void; kind: 'status' | 'punch'; error?: string }) {
  const { t } = useTranslation('mf-attendance');
  const keys = kind === 'status' ? STATUS_REASONS : PUNCH_REASONS;
  const texts = keys.map((k) => t(`edit.reasons.${k}`));
  return (
    <div className="space-y-2">
      <div role="group" aria-label={t('edit.quickReasons')} className="flex flex-wrap gap-2">
        {keys.map((k, i) => (
          <button
            key={k}
            type="button"
            aria-pressed={value.trim() === texts[i]}
            data-testid={`att-reason-${k}`}
            onClick={() => onChange(addReason(value, texts[i]!, texts))}
            className={cn('inline-flex min-h-11 items-center rounded-full border px-3.5 text-sm font-medium', value.trim() === texts[i] ? 'border-primary bg-primary-subtle text-primary-subtle-fg' : 'border-line bg-surface text-fg-secondary hover:bg-surface-hover hover:text-fg')}
          >
            {texts[i]}
          </button>
        ))}
      </div>
      <Field label={t('edit.reason')} required help={t('edit.reasonHelp')} error={error}>
        {(id, d) => <Textarea id={id} aria-describedby={d} aria-invalid={!!error} rows={2} maxLength={500} value={value} onChange={(e) => onChange(e.target.value)} />}
      </Field>
    </div>
  );
}

/** Today's shift may still be running, or the person may not have clocked in yet. */
export function TodayAbsentWarning() {
  const { t } = useTranslation('mf-attendance');
  return (
    <p role="note" data-testid="att-absent-warning" className="flex items-start gap-2 rounded-md border border-warning/40 bg-warning-bg px-3 py-2.5 text-sm text-warning">
      <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
      <span className="font-medium">{t('edit.todayWarning')}</span>
    </p>
  );
}
