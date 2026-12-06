import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { mfApi, unwrapMf } from '@/shared/api/mf-client';
import { newIdempotencyKey } from '@/shared/api/client';
import type { components } from '@/shared/api/schema';

type S = components['schemas'];
export type MfCustomerListItem = S['MfCustomerListItem'];
export type MfCustomer = S['MfCustomer'];
export type MfCustomerCreate = S['MfCustomerCreate'];
export type MfLoanCreate = S['MfLoanCreate'];
const K = 'mf-customers';

export interface CustomerFilters {
  q?: string;
  branchId?: string;
  status?: string;
  payState?: string[];
  dueToday?: boolean;
  overdue?: boolean;
  maturedUnpaid?: boolean;
  noLocation?: boolean;
  assigneeId?: string;
  /** Samity ids, comma-separated; `none` = members without a samity (contract 1.77.0). */
  samityId?: string;
  sort?: string;
  offset?: number;
  limit?: number;
}

export function useCustomers(f: CustomerFilters) {
  return useQuery({
    queryKey: [K, 'list', f],
    queryFn: () =>
      unwrapMf(
        mfApi.GET('/mf/customers', {
          params: { query: { ...f, payState: f.payState?.length ? f.payState : undefined, includeTotal: true, limit: f.limit ?? 100 } as never },
        }),
      ),
  });
}
export const useCustomer = (id: string | null) =>
  useQuery({ queryKey: [K, 'one', id], enabled: !!id, queryFn: () => unwrapMf(mfApi.GET('/mf/customers/{id}', { params: { path: { id: id! } } })) });
export const useTimeline = (id: string | null) =>
  useQuery({ queryKey: [K, 'timeline', id], enabled: !!id, queryFn: () => unwrapMf(mfApi.GET('/mf/customers/{id}/timeline', { params: { path: { id: id! } } })) });
export const useHistory = (id: string | null) =>
  useQuery({ queryKey: [K, 'history', id], enabled: !!id, queryFn: () => unwrapMf(mfApi.GET('/mf/customers/{id}/history', { params: { path: { id: id! } } })) });

export function useCustomerMutations() {
  const qc = useQueryClient();
  const done = () => void qc.invalidateQueries({ queryKey: [K] });
  return {
    close: useMutation({ mutationFn: ({ id, body }: { id: string; body: S['MfCustomerClose'] }) => unwrapMf(mfApi.POST('/mf/customers/{id}/close', { params: { path: { id } }, body })), onSuccess: done }),
    reopen: useMutation({ mutationFn: ({ id, reason }: { id: string; reason: string }) => unwrapMf(mfApi.POST('/mf/customers/{id}/reopen', { params: { path: { id } }, body: { reason } })), onSuccess: done }),
    transfer: useMutation({ mutationFn: ({ id, body }: { id: string; body: S['MfTransfer'] }) => unwrapMf(mfApi.POST('/mf/customers/{id}/transfer', { params: { path: { id } }, body })), onSuccess: done }),
    assignBulk: useMutation({ mutationFn: (body: S['MfBulkAssign']) => unwrapMf(mfApi.POST('/mf/customers/assign', { body })), onSuccess: done }),
    patch: useMutation({
      mutationFn: ({ id, body, version }: { id: string; body: S['MfCustomerPatch']; version?: number }) =>
        unwrapMf(mfApi.PATCH('/mf/customers/{id}', { params: { path: { id }, header: version ? { 'If-Match': `W/"${version}"` } : {} }, body })),
      onSuccess: done,
    }),
  };
}

/** One Idempotency-Key per form opening, reused on retry so a double click never creates two customers (FR-MF-040). */
export function useCreateCustomer(key: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: MfCustomerCreate) => unwrapMf(mfApi.POST('/mf/customers', { params: { header: { 'Idempotency-Key': key } }, body })),
    onSuccess: () => void qc.invalidateQueries({ queryKey: [K] }),
  });
}
/** A new loan for a member who already exists. One Idempotency-Key per dialog opening (FR-MF-040). */
export function useCreateLoan(key: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: MfLoanCreate) => unwrapMf(mfApi.POST('/mf/loans', { params: { header: { 'Idempotency-Key': key } }, body })),
    onSuccess: () => void qc.invalidateQueries({ queryKey: [K] }),
  });
}
export const useDuplicatesCheck = () => useMutation({ mutationFn: (body: S['MfDuplicatesCheck']) => unwrapMf(mfApi.POST('/mf/customers/duplicates-check', { body })) });
export { newIdempotencyKey };

export interface MfMapPin { id: string; point: { lat: number; lng: number }; payState: string; name: string; outstandingPoisha: number }
/** Every member of my branches that has a pin on the map (the server caps it at 2000). */
export const useCustomerMap = (branchId?: string) =>
  useQuery({
    queryKey: [K, 'map', branchId ?? 'all'],
    queryFn: async () => (await unwrapMf(mfApi.GET('/mf/customers/map', { params: { query: { ...(branchId ? { branchId } : {}) } as never } }))) as unknown as { pins: MfMapPin[] },
  });
