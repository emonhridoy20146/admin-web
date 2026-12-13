import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, unwrap } from '@/shared/api/client';
import { useBranchId } from '@/shared/lib/ui-store';
import { emit, EV, useInvalidateOn } from '@/shared/feature/events';
import { useCan } from '@/shared/auth/session';
import { useBrokenPromiseCount } from '@/shared/api/promise-broken';
import type { components, operations } from '@/shared/api/schema';

export type PromiseItem = components['schemas']['PromiseListItem'];
export type PromiseStatus = components['schemas']['PromiseStatus'];
export type PromiseQuery = NonNullable<operations['listPromises']['parameters']['query']>;

export function usePromises(params: Omit<PromiseQuery, 'branchId'>) {
  const branchId = useBranchId();
  const query: PromiseQuery = { ...params, branchId };
  return useQuery({
    queryKey: ['promises', 'list', query],
    queryFn: async () => {
      const r = await unwrap(api.GET('/promises', { params: { query } }));
      return { items: r.items ?? [], nextCursor: r.nextCursor ?? null };
    },
    placeholderData: keepPreviousData,
    staleTime: 30_000,
  });
}

export function useCreatePromise() {
  const qc = useQueryClient();
  return useMutation({
    // `clientId` is made once per dialog by the caller, so a retry after a network error cannot make two promises
    mutationFn: ({ clientId, ...body }: { clientId?: string; customerId: string; promisedDate: string; promisedAmountPoisha: number; erpPlanId?: string; note?: string; followUpOf?: string }) =>
      unwrap(api.POST('/promises', { body: { ...body, clientId: clientId ?? crypto.randomUUID() } })),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['promises'] });
      void qc.invalidateQueries({ queryKey: ['customers'] });
      void qc.invalidateQueries({ queryKey: ['promise-broken-count'] });
      emit(EV.promiseCreated);
    },
  });
}

export function useCancelPromise() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) => unwrap(api.POST('/promises/{id}/cancel', { params: { path: { id } }, body: { reason } })),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['promises'] });
      emit(EV.promiseChanged);
    },
  });
}

/** FR-PRM-006: every promise of one customer (newest 100), to draw the follow-up chains. */
export const customerPromisesQuery = (customerId: string) => ({
  queryKey: ['promises', 'customer', customerId],
  queryFn: async () => (await unwrap(api.GET('/promises', { params: { query: { customerId, limit: 100 } } }))).items ?? [],
  staleTime: 30_000,
});

/** One promise by id (contract 1.84.0), for a link whose promise is not on the loaded page; 404 = unknown or out of scope. */
export function usePromise(id: string | null, enabled: boolean) {
  return useQuery({
    queryKey: ['promises', 'one', id],
    queryFn: () => unwrap(api.GET('/promises/{id}', { params: { path: { id: id! } } })) as Promise<PromiseItem>,
    enabled: !!id && enabled,
    retry: false,
    staleTime: 30_000,
  });
}

export function useCustomerPromises(customerId: string | null | undefined) {
  return useQuery({ ...customerPromisesQuery(customerId ?? ''), enabled: !!customerId });
}

export type BrokenCustomer = components['schemas']['CustomerListItem'];
export const BROKEN_PAGE_SIZE = 50;
export const BROKEN_PAGE_SIZES = [50, 100, 500] as const;

/**
 * FR-W-078 (contract 1.54.0, FR-PRM-007): the broken-promise list — customers whose latest promise broke (nothing paid)
 * or was partly kept and not paid since, any month — newest break first (`sort=-promiseBrokenDate`), page `page`
 * (1-based) with the exact total.
 */
export function useBrokenCustomers(page: number, size = BROKEN_PAGE_SIZE) {
  const branchId = useBranchId();
  useInvalidateOn([EV.promiseCreated, EV.promiseChanged, EV.collectionResolved], [['promises', 'broken']]);
  const query = { branchId, filter: ['promise_broken' as const], sort: '-promiseBrokenDate' as const, includeTotal: true, limit: size, offset: (Math.max(1, page) - 1) * size };
  return useQuery({
    queryKey: ['promises', 'broken', query],
    queryFn: async () => {
      const r = await unwrap(api.GET('/customers', { params: { query } }));
      return { items: r.items ?? [], total: r.total, hasNext: !!r.nextCursor };
    },
    placeholderData: keepPreviousData,
    staleTime: 30_000,
  });
}

/** Up to 100 promises of a window, for the count on a tab ("100+" when there are more). */
export function usePromiseCount(params: Omit<PromiseQuery, 'branchId' | 'limit' | 'cursor'>) {
  const q = usePromises({ ...params, limit: 100 });
  return q.data ? { n: q.data.items.length, more: !!q.data.nextCursor } : undefined;
}

export interface HistoryFilter {
  createdBy?: string;
  /** promised date from / to (inclusive) */
  from?: string;
  to?: string;
}

export type PromiseHistoryItem = components['schemas']['PromiseHistoryItem'];
export type PromiseMonth = components['schemas']['PromiseMonthCounters'];
export type PersonRef = components['schemas']['PersonRef'];

/**
 * FR-W-078 / FR-W-084: a customer's full promise history (GET /customers/{id}/promise-history, contract 1.64.0): every
 * status, every month, newest first by creation, paged with the cursor; each promise with who made it and its owner
 * ("name · branch code") and its outcome (field collections with the collector, ERP payments with the field collector
 * and the ERP employee). `months` counts the whole history (filters narrow the items only). 404 = out of scope.
 */
export function useCustomerPromiseHistory(customerId: string, filter: HistoryFilter, cursor: string | null, limit: number) {
  const query = { createdBy: filter.createdBy || undefined, from: filter.from || undefined, to: filter.to || undefined, cursor: cursor || undefined, limit };
  useInvalidateOn([EV.promiseCreated, EV.promiseChanged, EV.collectionResolved], [['promises', 'history']]);
  return useQuery({
    queryKey: ['promises', 'history', customerId, query],
    queryFn: async () => {
      const r = await unwrap(api.GET('/customers/{id}/promise-history', { params: { path: { id: customerId }, query } }));
      return { items: r.items ?? [], nextCursor: r.nextCursor ?? null, months: r.months ?? [], erpFetchedAt: r.erpFetchedAt ?? null };
    },
    placeholderData: keepPreviousData,
    staleTime: 30_000,
  });
}

/** Sidebar badge of Promises (FR-W-078): customers in the broken list (broken + partly kept). */
export function useBrokenPromiseBadge(): number | undefined {
  const allowed = useCan('promise.view');
  return useBrokenPromiseCount(allowed);
}
