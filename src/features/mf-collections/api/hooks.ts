import { keepPreviousData, useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { mfApi, unwrapMf } from '@/shared/api/mf-client';
import { newIdempotencyKey } from '@/shared/api/client';
import type { components } from '@/shared/api/schema';
import type { Row, RowDetail } from '../model/collections';

type S = components['schemas'];
export type MfCollection = S['MfCollection'];
const K = 'mf-collections';

export interface CollectionFilters { from?: string; to?: string; branchId?: string; collectorId?: string; method?: string; status?: string; flag?: string; cursor?: string; limit?: number }
export interface CollectionTotals { countedPoisha?: number; byMethod?: Record<string, number>; byCollector?: Record<string, number> }
export interface CollectionPage { items: Row[]; nextCursor?: string | null; totals?: CollectionTotals }

/** The contract has no member name on a collection yet (`customer` is optional); the page looks the member up when it is missing. */
const asPage = (r: unknown) => r as CollectionPage;

export const useCollections = (f: CollectionFilters) =>
  useQuery({
    queryKey: [K, 'list', f],
    placeholderData: keepPreviousData,
    queryFn: async () => asPage(await unwrapMf(mfApi.GET('/mf/collections', { params: { query: { ...f, limit: f.limit ?? 25 } as never } }))),
  });

/** Every counted-or-not row of the filter, up to the cap (the server pages by 100): feeds the KPI strip, the staff view and the by-day view. */
export const ALL_CAP = 2000;
export interface AllRows { rows: Row[]; truncated: boolean; totals?: CollectionTotals }
export const useAllCollections = (f: Omit<CollectionFilters, 'cursor' | 'limit'>) =>
  useQuery({
    queryKey: [K, 'all', f],
    placeholderData: keepPreviousData,
    queryFn: async (): Promise<AllRows> => {
      const rows: Row[] = [];
      let cursor: string | undefined;
      let totals: CollectionTotals | undefined;
      for (;;) {
        const p = asPage(await unwrapMf(mfApi.GET('/mf/collections', { params: { query: { ...f, cursor, limit: 100 } as never } })));
        rows.push(...p.items);
        totals ??= p.totals;
        if (!p.nextCursor) return { rows, truncated: false, totals };
        if (rows.length >= ALL_CAP) return { rows, truncated: true, totals };
        cursor = p.nextCursor;
      }
    },
  });

/** Server report by staff / day (date range and branch only): the fallback when a period has more rows than the cap. */
export interface ReportItem { key: string; name?: { bn?: string; en?: string } | null; count: number; totalPoisha: number }
export const useCollectionsReport = (p: { from?: string; to?: string; branchId?: string; groupBy: 'staff' | 'day' }, enabled: boolean) =>
  useQuery({
    queryKey: [K, 'report', p],
    enabled,
    queryFn: async () => (await unwrapMf(mfApi.GET('/mf/reports/collections', { params: { query: p as never } }))) as unknown as { items: ReportItem[]; totals: { count: number; totalPoisha: number } },
  });

export const useCollection = (id: string | null) =>
  useQuery({ queryKey: [K, 'detail', id], enabled: !!id, queryFn: async () => (await unwrapMf(mfApi.GET('/mf/collections/{id}', { params: { path: { id: id! } } }))) as unknown as RowDetail });

export interface Person { id: string; name: { bn?: string; en?: string }; employeeCode?: string; branchIds?: string[]; active?: boolean }
export const useFieldStaff = () =>
  useQuery({
    queryKey: [K, 'field-staff'],
    staleTime: 60_000,
    queryFn: async () => ((await unwrapMf(mfApi.GET('/mf/users', { params: { query: { role: 'mf_field_staff', limit: 100 } as never } }))) as unknown as { items: Person[] }).items,
  });

export interface Member { id: string; code?: string; name: { bn?: string; en?: string }; phone?: string; branch?: { code?: string } }
/** Members of the collections on the page, one cached lookup each (the list has only their ids). */
export function useMembers(rows: Row[] | undefined) {
  const ids = [...new Set((rows ?? []).filter((r) => !r.customer?.name).map((r) => r.customerId))];
  const qs = useQueries({
    queries: ids.map((id) => ({
      queryKey: ['mf-customers', 'brief', id],
      staleTime: 10 * 60_000,
      retry: false,
      queryFn: async () => (await unwrapMf(mfApi.GET('/mf/customers/{id}', { params: { path: { id } } }))) as unknown as Member,
    })),
  });
  const map = new Map<string, Member>();
  qs.forEach((q, i) => { if (q.data) map.set(ids[i]!, q.data); });
  return map;
}

export const useLoanNo = (loanId: string | undefined) =>
  useQuery({ queryKey: ['mf-loans', 'brief', loanId], enabled: !!loanId, staleTime: 10 * 60_000, retry: false, queryFn: async () => (await unwrapMf(mfApi.GET('/mf/loans/{id}', { params: { path: { id: loanId! } } }))) as unknown as { id: string; loanNo?: string } });

export const useConflicts = () =>
  useQuery({ queryKey: [K, 'conflicts'], queryFn: () => unwrapMf(mfApi.GET('/mf/collections/conflicts', { params: { query: { limit: 100 } as never } })) });

export function useCollectionMutations() {
  const qc = useQueryClient();
  const done = () => {
    void qc.invalidateQueries({ queryKey: [K] });
    void qc.invalidateQueries({ queryKey: ['mf-loans'] });
    void qc.invalidateQueries({ queryKey: ['mf-customers'] });
  };
  return {
    // Money actions are not optimistic (CLAUDE.md §2.6): the lists show the server's answer.
    void: useMutation({
      mutationFn: ({ id, reason }: { id: string; reason: string }) => unwrapMf(mfApi.POST('/mf/collections/{id}/void', { params: { path: { id }, header: { 'Idempotency-Key': newIdempotencyKey() } }, body: { reason } })),
      onSuccess: done,
    }),
    resolve: useMutation({
      mutationFn: ({ id, body }: { id: string; body: S['MfCollectionResolve'] }) => unwrapMf(mfApi.POST('/mf/collections/{id}/resolve', { params: { path: { id }, header: { 'Idempotency-Key': newIdempotencyKey() } }, body })),
      onSuccess: done,
    }),
  };
}

/** Resolves members for the CSV (cached lookups, a few at a time); a member that cannot be read stays out of the map. */
export function useMemberResolver() {
  const qc = useQueryClient();
  return async (ids: string[]): Promise<Map<string, Member>> => {
    const out = new Map<string, Member>();
    const todo = [...new Set(ids)];
    for (let i = 0; i < todo.length; i += 8) {
      await Promise.all(todo.slice(i, i + 8).map(async (id) => {
        try {
          out.set(id, await qc.fetchQuery({ queryKey: ['mf-customers', 'brief', id], staleTime: 10 * 60_000, queryFn: async () => (await unwrapMf(mfApi.GET('/mf/customers/{id}', { params: { path: { id } } }))) as unknown as Member }));
        } catch { /* out of scope or gone: the cell stays empty */ }
      }));
    }
    return out;
  };
}
