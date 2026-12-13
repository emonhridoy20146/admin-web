import { keepPreviousData, useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, unwrap } from '@/shared/api/client';
import { autoRefresh, SLOW_LIST_REFRESH_MS, type AutoRefreshOptions } from '@/shared/api/auto-refresh';
import { listOrItems } from '@/shared/api/list';
import { useBranchId } from '@/shared/lib/ui-store';
import { emit, EV, useInvalidateOn, type ErpSyncedEvent } from '@/shared/feature/events';
import { useCan } from '@/shared/auth/session';
import type { components, operations } from '@/shared/api/schema';

export type CustomerListItem = components['schemas']['CustomerListItem'];
export type CustomerDetail = components['schemas']['CustomerDetail'];
export type ContactAttempt = components['schemas']['ContactAttempt'];
export type CustomerQuery = NonNullable<operations['listCustomers']['parameters']['query']>;

/**
 * Page sizes of the customers list (owner 2026-11-23): 100 by default, 500 and 1000 for working through a list; 25 and
 * 50 (coordinator 2026-12-13) for a phone, where 100 customer cards made a 25,000 px page.
 */
export const CUSTOMER_PAGE_SIZES = [25, 50, 100, 500, 1000] as const;
export type CustomerPageSize = (typeof CUSTOMER_PAGE_SIZES)[number];

type CustomerPage = components['schemas']['CustomerPage'];
export interface CustomerPageView {
  items: CustomerListItem[];
  total?: number;
  invoiceTotals?: CustomerPage['invoiceTotals'];
  hasNext: boolean;
}

/**
 * FR-W-060: page `page` (1-based) of `size` rows in one request: `offset=(page-1)*size`, `limit` up to 1000
 * (contract 1.46.0), with the exact `total` for the numbered pager.
 * `refresh` (FR-W-088): reloads every two minutes while nothing is open; the page turns it off for the large page sizes.
 */
export function useCustomerPage(params: Omit<CustomerQuery, 'branchId' | 'cursor' | 'limit' | 'offset'>, page: number, size: CustomerPageSize, refresh: AutoRefreshOptions = { live: false }) {
  const branchId = useBranchId();
  useInvalidateOn([EV.customerTagged, EV.collectionResolved, EV.assignmentChanged, EV.erpSynced], [['customers']]);
  const query: CustomerQuery = { ...params, branchId, includeTotal: true, limit: size, offset: (Math.max(1, page) - 1) * size };
  return useQuery({
    queryKey: ['customers', 'list', query],
    queryFn: async (): Promise<CustomerPageView> => {
      const r = await unwrap(api.GET('/customers', { params: { query } }));
      return { items: r.items ?? [], total: r.total, invoiceTotals: r.invoiceTotals ?? undefined, hasNext: !!r.nextCursor };
    },
    placeholderData: keepPreviousData,
    staleTime: 30_000,
    ...autoRefresh({ ms: SLOW_LIST_REFRESH_MS, ...refresh }),
  });
}

/** How many customers match a filter (the total only, one row asked): e.g. those with no pin, for the map's note. */
export function useCustomerCount(filter: NonNullable<CustomerQuery['filter']>) {
  const branchId = useBranchId();
  const query: CustomerQuery = { filter, branchId, includeTotal: true, limit: 1, offset: 0 };
  return useQuery({
    queryKey: ['customers', 'count', query],
    queryFn: async () => (await unwrap(api.GET('/customers', { params: { query } }))).total ?? null,
    staleTime: 60_000,
  });
}

export function useCustomer(id: string | null | undefined) {
  useInvalidateOn([EV.customerTagged, EV.collectionResolved, EV.assignmentChanged, EV.erpSynced], [['customers', 'detail'], ['customers', 'timeline']]);
  return useQuery({
    queryKey: ['customers', 'detail', id],
    queryFn: () => unwrap(api.GET('/customers/{id}', { params: { path: { id: id! } } })),
    enabled: !!id,
    staleTime: 30_000,
  });
}

export function useTimeline(id: string) {
  return useInfiniteQuery({
    queryKey: ['customers', 'timeline', id],
    queryFn: ({ pageParam }) => unwrap(api.GET('/customers/{id}/timeline', { params: { path: { id }, query: { limit: 20, cursor: pageParam || undefined } } })),
    initialPageParam: '',
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });
}

/**
 * "ERP থেকে আবার আনো" on the customer page and drawer (FR-W-077, FR-ERP-005). With `erp.sync` (contract 1.56.0):
 * `POST /system/erp-sync { customerId, wait: true }` fetches this customer live; without it the older
 * `POST /customers/{id}/refresh`. Then this customer's queries are refetched and `EV.erpSynced` (scope customer)
 * tells other features (dashboard, collections). Never optimistic.
 */
export function useRefreshCustomer(id: string) {
  const qc = useQueryClient();
  const canSync = useCan('erp.sync');
  return useMutation({
    mutationKey: ['customers', 'erp-refresh', id],
    mutationFn: async () => {
      if (canSync) {
        await unwrap(api.POST('/system/erp-sync', { body: { customerId: id, wait: true } }));
        return null;
      }
      return unwrap(api.POST('/customers/{id}/refresh', { params: { path: { id } } }));
    },
    onSuccess: async (data) => {
      if (data) qc.setQueryData(['customers', 'detail', id], data);
      await Promise.all(
        [['customers', 'detail', id], ['customers', 'timeline', id], ['customers', 'contact-attempts', id], ['customers', 'list']].map((queryKey) => qc.invalidateQueries({ queryKey })),
      );
      emit(EV.erpSynced, { scope: 'customer', customerId: id, source: 'sync' } satisfies ErpSyncedEvent);
    },
  });
}

/** FR-M-014 call/SMS attempts logged from the staff app (contract 1.2.0). Never contains phone numbers. */
export function useContactAttempts(id: string) {
  return useQuery({
    queryKey: ['customers', 'contact-attempts', id],
    queryFn: () => unwrap(api.GET('/customers/{id}/contact-attempts', { params: { path: { id } } })),
    staleTime: 60_000,
  });
}

export type MapPin = components['schemas']['MapPin'];
export type LocationProposal = components['schemas']['LocationProposal'];

export type MapQuery = NonNullable<operations['customerMap']['parameters']['query']>;
export type MapCluster = NonNullable<Awaited<ReturnType<typeof fetchMap>>['clusters']>[number];
const fetchMap = (query: MapQuery) => unwrap(api.GET('/customers/map', { params: { query } }));

/**
 * FR-CUS-008: pins in the visible box (max 2000) or clusters when zoomed out. 1.14.0: `payState` (pin colours, OR)
 * and `invoiceKind` (customers with an open installment or credit invoice) narrow it on the server.
 */
export function useCustomerMap(bbox: string | null, zoom: number, opts: { filter?: string[]; payState?: MapQuery['payState']; invoiceKind?: MapQuery['invoiceKind'] } = {}) {
  const branchId = useBranchId();
  useInvalidateOn([EV.customerTagged, EV.erpSynced], [['customers', 'map']]);
  const filter = opts.filter?.length ? opts.filter.join(',') : undefined;
  const payState = opts.payState?.length ? opts.payState : undefined;
  const invoiceKind = opts.invoiceKind;
  return useQuery({
    queryKey: ['customers', 'map', { branchId, bbox, zoom, filter, payState, invoiceKind }],
    queryFn: () => fetchMap({ bbox: bbox!, zoom, filter, payState, invoiceKind, branchId }),
    enabled: !!bbox,
    placeholderData: keepPreviousData,
    staleTime: 60_000,
  });
}

/** FR-CUS-010: pin corrections proposed from the field, waiting for a manager. */
export function useProposals(status: 'pending' | 'approved' | 'rejected') {
  const branchId = useBranchId();
  return useQuery({
    queryKey: ['customers', 'location-proposals', { branchId, status }],
    // the contract declares a plain array; servers before field-api 1.7.0 wrapped it in { items }
    queryFn: async () => listOrItems<LocationProposal>(await unwrap(api.GET('/location-proposals', { params: { query: { branchId, status } } }))),
    staleTime: 30_000,
  });
}

export function useDecideProposal() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, decision, reason }: { id: string; decision: 'approve' | 'reject'; reason?: string }) =>
      unwrap(api.POST('/location-proposals/{id}/decision', { params: { path: { id } }, body: { decision, reason } })),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['customers'] }),
  });
}

/**
 * FR-CUS-011 (contract 1.11.0): a manager drops the pin on the map. `clientId` is made once per dialog, so a retry
 * after a network error cannot set the pin twice. Not optimistic: the pin changes on screen after the server says so.
 */
export function useSetLocation(customerId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { clientId: string; lat: number; lng: number; note?: string }) =>
      unwrap(api.POST('/customers/{id}/location', { params: { path: { id: customerId } }, body: { ...v, method: 'map' } })),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['customers'] }),
  });
}

/**
 * FR-CUS-014 (contract 1.17.0): a manager deletes the customer's pin, whatever its source. Not optimistic: the pin leaves
 * the screen after the server says so. Deleting twice is harmless (`removed: false`).
 */
export function useDeleteLocation(customerId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => unwrap(api.DELETE('/customers/{id}/location', { params: { path: { id: customerId } } })),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['customers'] }),
  });
}

/**
 * FR-CUS-016 (contract 1.23.0): add one to five phone numbers at once. They are kept in the field system only (never
 * sent to the ERP). A number the customer already has is skipped by the server, so a retry is harmless.
 */
export function useAddPhones(customerId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (phones: { number: string; label?: string }[]) => unwrap(api.POST('/customers/{id}/phones', { params: { path: { id: customerId } }, body: { phones } })),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['customers'] }),
  });
}

/** FR-CUS-016: remove a number that was added in the field system (an ERP number cannot be removed here). */
export function useRemovePhone(customerId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (number: string) => unwrap(api.DELETE('/customers/{id}/phones/{number}', { params: { path: { id: customerId, number } } })),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['customers'] }),
  });
}

/** FR-CUS-016 (contract 1.70.0): change a number added in the field system, in place. The key is made once per form. */
export function useEditPhone(customerId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { oldNumber: string; newNumber: string; idempotencyKey: string }) =>
      unwrap(api.PATCH('/customers/{id}/phones/{number}', { params: { path: { id: customerId, number: v.oldNumber } }, body: { newNumber: v.newNumber, idempotencyKey: v.idempotencyKey } })),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['customers'] }),
  });
}
