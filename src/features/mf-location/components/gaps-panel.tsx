'use client';
import { useTranslation } from 'react-i18next';
import { CircleCheck, Timer } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { mfApi, unwrapMf } from '@/shared/api/mf-client';
import { formatDuration, formatTime } from '@/shared/lib/format';
import { Badge } from '@/shared/ui/badge';
import { Skeleton } from '@/shared/ui/feedback';

/** The silent gaps of one day (no point from the phone for longer than `mf.tracking.silentAlertMin`). A 403 or 404 is a quiet blank. */
export function MfGapsPanel({ userId, date }: { userId: string | null; date: string }) {
  const { t } = useTranslation('location');
  const q = useQuery({
    queryKey: ['mf-location', 'gaps', { userId, date }],
    enabled: !!userId,
    retry: false,
    refetchInterval: 30_000,
    queryFn: async () => (await unwrapMf(mfApi.GET('/mf/tracking/gaps', { params: { query: { userId: userId!, date } as never } }))) as unknown as { gaps: { from: string; to: string; minutes: number }[] },
  });
  if (!userId || q.isError) return null;
  const gaps = q.data?.gaps ?? [];
  return (
    <section className="mt-3 rounded-md border border-line bg-surface" data-testid="tracking-gaps">
      <div className="flex items-center justify-between gap-2 border-b border-line px-3 py-2.5">
        <h3 className="flex items-center gap-1.5 text-sm font-semibold text-fg"><Timer className="size-4 text-fg-tertiary" aria-hidden />{t('tracking.gaps.title')}</h3>
        {q.data && !gaps.length ? <Badge tone="success" icon={CircleCheck}>{t('tracking.gaps.noneShort')}</Badge> : null}
      </div>
      <div className="px-3 py-2.5">
        {q.isLoading ? <Skeleton className="h-10" /> : (
          <ul className="space-y-1.5 text-sm">
            {gaps.map((g) => (
              <li key={g.from} className="flex items-center justify-between gap-2">
                <span className="tabular text-fg-secondary">{formatTime(g.from)} – {formatTime(g.to)}</span>
                <Badge tone="warning">{formatDuration(g.minutes)}</Badge>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
