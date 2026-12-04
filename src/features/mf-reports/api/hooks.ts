import { useQuery } from '@tanstack/react-query';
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
