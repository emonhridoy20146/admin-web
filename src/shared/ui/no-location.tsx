'use client';
import { useTranslation } from 'react-i18next';
import { MapPinOff } from 'lucide-react';
import { cn } from '../lib/cn';
import { Badge } from './badge';

/**
 * FR-W-080 (contract 1.58.0, field-api FR-LOC-018): a promise or prospect made in the staff app without a location
 * carries the flag `no_location` and `geoUnavailableReason` (the app's permission_denied / location_off / timeout /
 * no_fix, or no reason). The record is kept, never refused; this says so. Nothing when the flag is absent.
 */
export function hasNoLocation(flags: readonly string[] | null | undefined): boolean {
  return !!flags?.includes('no_location');
}

/** The reason as a label key under common `geoReason.*`; an unknown or missing reason reads "the app gave no reason". */
export function geoReasonKey(reason: string | null | undefined): string {
  return reason && ['permission_denied', 'location_off', 'timeout', 'no_fix'].includes(reason) ? reason : 'not_reported';
}

/** Badge for a list row: colour + icon + "No location", the reason as its title. */
export function NoLocationBadge({ flags, reason, className }: { flags: readonly string[] | null | undefined; reason?: string | null; className?: string }) {
  const { t } = useTranslation();
  if (!hasNoLocation(flags)) return null;
  return (
    <Badge tone="warning" icon={MapPinOff} className={className} testId="no-location" title={t('noLocation.reason', { reason: t(`geoReason.${geoReasonKey(reason)}`) })}>
      {t('flags.no_location')}
    </Badge>
  );
}

/** One-paragraph note for a drawer: "No location: Location was off" and why the record was still kept. */
export function NoLocationNote({ flags, reason, className }: { flags: readonly string[] | null | undefined; reason?: string | null; className?: string }) {
  const { t } = useTranslation();
  if (!hasNoLocation(flags)) return null;
  return (
    <div className={cn('flex gap-2 rounded-sm bg-warning-bg px-3 py-2 text-sm text-warning', className)} data-testid="no-location-note" data-reason={geoReasonKey(reason)}>
      <MapPinOff className="mt-0.5 size-4 shrink-0" aria-hidden />
      <p>
        <span className="font-medium">{t('noLocation.reason', { reason: t(`geoReason.${geoReasonKey(reason)}`) })}</span>
        <span className="block text-xs">{t('noLocation.help')}</span>
      </p>
    </div>
  );
}
