'use client';
import { useTranslation } from 'react-i18next';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/shared/ui/button';
import { formatMonth } from '@/shared/lib/format';
import { WEEK, monthWeeks, shiftMonth } from '../model/calendar';

/**
 * One month as a grid, Saturday first. The caller draws each day (`day`) and decides what a press does; the header has the
 * month name and the previous/next buttons. Used for the holiday calendar and, in the add dialog, to pick the date.
 */
export function MonthGrid({ month, onMonth, day, label, className }: { month: string; onMonth: (m: string) => void; day: (date: string) => React.ReactNode; label: string; className?: string }) {
  const { t } = useTranslation('mf-admin');
  const weeks = monthWeeks(month);
  return (
    <div className={className} role="group" aria-label={label}>
      <div className="mb-2 flex items-center justify-between gap-2">
        <Button variant="secondary" size="icon" aria-label={t('calendar.prev')} onClick={() => onMonth(shiftMonth(month, -1))}><ChevronLeft className="size-4" /></Button>
        <div className="text-center text-base font-semibold" aria-live="polite" data-testid="month-title">{formatMonth(month)}</div>
        <Button variant="secondary" size="icon" aria-label={t('calendar.next')} onClick={() => onMonth(shiftMonth(month, 1))}><ChevronRight className="size-4" /></Button>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center text-xs font-medium text-fg-tertiary" aria-hidden>
        {WEEK.map((d) => <div key={d} className="py-1">{t(`daysShort.${d}`)}</div>)}
      </div>
      <div className="mt-1 grid grid-cols-7 gap-1">
        {weeks.flat().map((d, i) => (d ? <div key={d}>{day(d)}</div> : <div key={`e${i}`} aria-hidden />))}
      </div>
    </div>
  );
}
