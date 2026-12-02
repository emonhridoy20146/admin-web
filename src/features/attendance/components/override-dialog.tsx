'use client';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Info } from 'lucide-react';
import { formatDate, formatNumber } from '@/shared/lib/format';
import { ReasonDialog } from '@/shared/ui/reason-dialog';
import { useOverrideDay } from '../api/attendance';
import { OVERRIDE_REASON_MIN, overrideChoices, overrideError, type OverrideChoice, type OverrideStatus } from '../model/override';

export interface OverrideTarget {
  userId: string;
  name: string;
  date: string;
  /** the override in force, if any (offers "auto") */
  current?: OverrideStatus | null;
}

/**
 * FR-W-082 (contract 1.60.0, FR-ATT-017): a super admin sets a staff member's day to absent / present / half day /
 * leave / holiday / weekly off, or back to auto, with a required reason. The sentence above the reason names the
 * staff member, the date and the result, so the confirm is the save. Not optimistic.
 */
export function OverrideDialog({ target, onClose }: { target: OverrideTarget | null; onClose: () => void }) {
  const { t } = useTranslation('attendance');
  const save = useOverrideDay();
  const choices = overrideChoices(target?.current ?? null);
  const date = target ? formatDate(target.date, { withYear: true }) : '';

  return (
    <ReasonDialog
      open={!!target}
      onOpenChange={(o) => !o && onClose()}
      title={t('override.title')}
      description={target ? t('override.desc', { name: target.name, date }) : undefined}
      codeLabel={t('override.newStatus')}
      codes={choices.map((c) => [c, t(`override.status.${c}`)])}
      minLength={OVERRIDE_REASON_MIN}
      confirmLabel={t('override.confirm')}
      afterCodes={(code) =>
        target ? (
          <p className="rounded-md border border-line bg-surface-subtle px-3 py-2 text-sm text-fg" data-testid="override-preview" aria-live="polite">
            {code === 'auto'
              ? t('override.preview.auto', { name: target.name, date })
              : t('override.preview.set', { name: target.name, date, status: t(`override.status.${code}`) })}
          </p>
        ) : null
      }
      onSubmit={async (v) => {
        if (!target) return;
        const status = v.reasonCode as OverrideChoice;
        try {
          await save.mutateAsync({ userId: target.userId, date: target.date, body: { status, reason: v.reason } });
        } catch (e) {
          throw overrideError(e);
        }
        toast.success(status === 'auto' ? t('override.removed', { name: target.name, date }) : t('override.saved', { name: target.name, date }));
        onClose();
      }}
    >
      <p className="flex gap-2 text-sm text-fg-secondary">
        <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
        <span>{target ? t('override.evidence', { name: target.name, min: formatNumber(OVERRIDE_REASON_MIN) }) : null}</span>
      </p>
    </ReasonDialog>
  );
}
