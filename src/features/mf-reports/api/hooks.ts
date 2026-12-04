import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { newIdempotencyKey } from '@/shared/api/client';
import { mfApi, unwrapMf } from '@/shared/api/mf-client';

const K = 'mf-reports';

export interface Overview {
  date: string;
  collections: { todayPoisha: number; count: number; link: string };
  portfolio: { outstandingPoisha: number; loans: number; link: string };
  promises: { brokenCount: number; link: string };
  pinsWaiting: number;
  conflicts: number;
}
export interface PortfolioReport { totals: { loans: number; outstandingPoisha: number; principalPoisha: number }; branches: { branchId: string; name?: { bn?: string; en?: string } | null; loans: number; outstandingPoisha: number; principalPoisha: number }[] }
export interface CollectionsReport { from: string; to: string; groupBy: string; totals: { count: number; totalPoisha: number }; items: { key: string; name?: { bn?: string; en?: string } | null; count: number; totalPoisha: number }[] }

export const useOverview = () =>
  useQuery({ queryKey: [K, 'overview'], refetchInterval: 60_000, queryFn: async () => (await unwrapMf(mfApi.GET('/mf/dashboard/overview', { params: { query: {} as never } }))) as unknown as Overview });

export const usePortfolio = () =>
  useQuery({ queryKey: [K, 'portfolio'], queryFn: async () => (await unwrapMf(mfApi.GET('/mf/reports/portfolio', { params: { query: {} as never } }))) as unknown as PortfolioReport });

export const useCollectionsReport = (p: { from: string; to: string; groupBy: string }) =>
  useQuery({ queryKey: [K, 'collections', p], queryFn: async () => (await unwrapMf(mfApi.GET('/mf/reports/collections', { params: { query: p as never } }))) as unknown as CollectionsReport });

export interface Notice { id: string; title: { bn?: string; en?: string }; body: { bn?: string; en?: string }; requireAck: boolean; createdAt: string; acked?: boolean }
export const useNotices = () =>
  useQuery({ queryKey: [K, 'notices'], queryFn: async () => (await unwrapMf(mfApi.GET('/mf/notices', {}))) as unknown as { items: Notice[] } });

export function useCreateNotice() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (b: { title: { bn: string; en?: string }; body: { bn: string; en?: string }; requireAck: boolean }) =>
      unwrapMf(mfApi.POST('/mf/notices', { params: { header: { 'Idempotency-Key': newIdempotencyKey() } } as never, body: b as never })),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: [K, 'notices'] }); },
  });
}

export interface InboxItem { id: string; type: string; severity: string; status: string; title?: string; link?: string; createdAt: string }
export const useInbox = (status: string) =>
  useQuery({ queryKey: [K, 'inbox', status], queryFn: async () => (await unwrapMf(mfApi.GET('/mf/inbox', { params: { query: { status } as never } }))) as unknown as { items: InboxItem[] } });

export function useInboxAction() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, action, until }: { id: string; action: 'resolve' | 'snooze'; until?: string }) =>
      action === 'resolve'
        ? unwrapMf(mfApi.POST('/mf/inbox/{id}/resolve', { params: { path: { id }, header: { 'Idempotency-Key': newIdempotencyKey() } } as never }))
        : unwrapMf(mfApi.POST('/mf/inbox/{id}/snooze', { params: { path: { id }, header: { 'Idempotency-Key': newIdempotencyKey() } } as never, body: { until: until! } as never })),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: [K, 'inbox'] }); },
  });
}
