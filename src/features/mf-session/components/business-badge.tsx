'use client';
import { useTranslation } from 'react-i18next';
import { Landmark } from 'lucide-react';
import { useMfSession } from '@/shared/auth/mf-session';

/** Header chip "আশার আলো" on Microfinance pages (design token `biz.mf.*`), so no one mistakes the business. */
export function BusinessBadge() {
  const { t } = useTranslation('mf-session');
  const on = useMfSession((s) => s.status === 'authenticated');
  if (!on) return null;
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-biz-mf-line bg-biz-mf-bg px-2.5 py-1 text-xs font-medium text-biz-mf-fg" data-testid="mf-business-badge">
      <Landmark className="size-3.5" aria-hidden />
      {t('business')}
    </span>
  );
}
