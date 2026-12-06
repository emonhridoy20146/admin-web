import { keepPreviousData, useQueries, useQuery } from '@tanstack/react-query';
import { mfApi, unwrapMf } from '@/shared/api/mf-client';
import type { CustomerFilters, MfCustomerListItem } from './hooks';
import { MF_PAY_STATES } from '../model/pay';

const K = 'mf-customers';

const params = (f: CustomerFilters) => ({ ...f, payState: f.payState?.length ? f.payState : undefined, includeTotal: true });
const fetchPage = (f: CustomerFilters) => unwrapMf(mfApi.GET('/mf/customers', { params: { query: params(f) as never } }));

/** The member list page; the previous page stays on screen while the next one loads. */
export const useCustomerPageQuery = (f: CustomerFilters) =>
  useQuery({ queryKey: [K, 'page', f], queryFn: () => fetchPage(f), placeholderData: keepPreviousData });

export interface CustomerCounts {
  total: number;
  outstandingPoisha: number;
  arrearsPoisha: number;
  noLocation: number;
  overdue: number;
  pay: Record<string, number>;
  loading: boolean;
  error: unknown;
}

/**
 * Counts for the summary strip and the chips. They follow the search, branch, assignee and status but not the chips
 * themselves, so every chip shows how many it would give. One-row requests: only `total` is read.
 * (The list endpoint has no facet counts yet; see the gaps in the PR.)
 */
export function useCustomerCounts(base: CustomerFilters): CustomerCounts {
  const specs = [{}, { noLocation: true }, { overdue: true }, ...MF_PAY_STATES.map((p) => ({ payState: [p] }))] as Partial<CustomerFilters>[];
  const res = useQueries({
    queries: specs.map((s) => ({
      queryKey: [K, 'count', base, s],
      queryFn: () => fetchPage({ ...base, ...s, limit: 1, offset: 0 }),
      placeholderData: keepPreviousData,
      staleTime: 30_000,
    })),
  });
  const n = (i: number) => res[i]?.data?.total ?? 0;
  return {
    total: n(0),
    outstandingPoisha: res[0]?.data?.totals?.outstandingPoisha ?? 0,
    arrearsPoisha: res[0]?.data?.totals?.arrearsPoisha ?? 0,
    noLocation: n(1),
    overdue: n(2),
    pay: Object.fromEntries(MF_PAY_STATES.map((p, i) => [p, n(3 + i)])),
    loading: res[0]?.isLoading ?? true,
    error: res[0]?.error,
  };
}

/** Every member of the current filter (for the CSV), page after page. Capped so a mistake cannot download the world. */
export async function fetchAllCustomers(f: CustomerFilters, cap = 5000): Promise<MfCustomerListItem[]> {
  const out: MfCustomerListItem[] = [];
  const size = 100;
  for (let offset = 0; offset < cap; offset += size) {
    const r = await fetchPage({ ...f, offset, limit: size });
    out.push(...r.items);
    if (!r.nextCursor || r.items.length < size) break;
  }
  return out;
}

export const useFieldStaff = (enabled: boolean) =>
  useQuery({ queryKey: [K, 'staff'], enabled, staleTime: 60_000, queryFn: () => unwrapMf(mfApi.GET('/mf/users', { params: { query: { role: 'mf_field_staff', limit: 100 } as never } })) });
