'use client';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { RefreshCw } from 'lucide-react';
import { Button } from '@/shared/ui/button';
import { ErrorBanner } from '@/shared/ui/feedback';
import { useRefreshCustomer } from '../api/customers';

/**
 * "ERP থেকে আবার আনো" (FR-W-077): fetches this one customer from the ERP now and refetches what the page shows.
 * Success is a toast; a failure is an inline banner with a retry (errors are never toasts, FR-W-011).
 */
export function ErpRefetchButton({ id, className }: { id: string; className?: string }) {
  const { t } = useTranslation('customers');
  const refresh = useRefreshCustomer(id);
  const run = () => refresh.mutate(undefined, { onSuccess: () => toast.success(t('refreshed')) });
  return (
    <>
      <Button variant="secondary" size="sm" className={className} loading={refresh.isPending} onClick={run} data-testid="customer-erp-refetch">
        <RefreshCw className="size-3.5" aria-hidden />
        {t('refresh')}
      </Button>
      {refresh.error && !refresh.isPending ? <ErrorBanner error={refresh.error} onRetry={run} className="basis-full" /> : null}
    </>
  );
}
