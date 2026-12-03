import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, unwrap } from '@/shared/api/client';
import { useBranchId } from '@/shared/lib/ui-store';
import { useCan } from '@/shared/auth/session';
import { emit, EV } from '@/shared/feature/events';
import type { RequestStatus, SecondaryAddressRequestItem } from '../model/secondary-address';

/**
 * FR-W-085 (contract 1.65.0, FR-CUS-025): the secondary address. Never optimistic: the customer's address changes on
 * screen after the server says so, then every customers query reloads (list rows, drawer, page, approvals).
 */
function useRefetchCustomers() {
  const qc = useQueryClient();
  return async () => {
    await qc.invalidateQueries({ queryKey: ['customers'] });
    emit(EV.customerAddressChanged);
  };
}

/** Staff-style add while there is none (`customer.address.request`). `clientId` is made once per dialog opening. */
export function useAddSecondaryAddress(customerId: string) {
  const done = useRefetchCustomers();
  return useMutation({
    mutationFn: (v: { clientId: string; text: string }) => unwrap(api.POST('/customers/{id}/secondary-address', { params: { path: { id: customerId } }, body: v })),
    onSuccess: done,
  });
}

/** Ask a manager to change or remove it (`customer.address.request`). */
export function useRequestSecondaryAddressChange(customerId: string) {
  const done = useRefetchCustomers();
  return useMutation({
    mutationFn: (v: { clientId: string; kind: 'edit' | 'remove'; text?: string; reason: string }) =>
      unwrap(api.POST('/customers/{id}/secondary-address/requests', { params: { path: { id: customerId } }, body: v })),
    onSuccess: done,
  });
}

/** Office add or change at once (`customer.address.manage`); reason required when one exists. */
export function useSetSecondaryAddress(customerId: string) {
  const done = useRefetchCustomers();
  return useMutation({
    mutationFn: (v: { text: string; reason?: string }) => unwrap(api.PUT('/customers/{id}/secondary-address', { params: { path: { id: customerId } }, body: v })),
    onSuccess: done,
  });
}

/** Office removal at once (`customer.address.manage`), reason required. */
export function useRemoveSecondaryAddress(customerId: string) {
  const done = useRefetchCustomers();
  return useMutation({
    mutationFn: (reason: string) => unwrap(api.DELETE('/customers/{id}/secondary-address', { params: { path: { id: customerId }, query: { reason } } })),
    onSuccess: done,
  });
}

/** Every change, newest first (customer.view). */
export function useSecondaryAddressHistory(customerId: string, enabled = true) {
  return useQuery({
    queryKey: ['customers', 'address-history', customerId],
    queryFn: async () => (await unwrap(api.GET('/customers/{id}/secondary-address/history', { params: { path: { id: customerId } } }))).items ?? [],
    enabled: enabled && !!customerId,
    staleTime: 0,
  });
}

/** Approvals list in the header's branch scope (`customer.address.approve`). */
export function useAddressRequests(status: RequestStatus, enabled = true) {
  const branchId = useBranchId();
  return useQuery({
    queryKey: ['customers', 'address-requests', { branchId, status }],
    queryFn: async (): Promise<SecondaryAddressRequestItem[]> => (await unwrap(api.GET('/customers/address-requests', { params: { query: { branchId, status } } }))).items ?? [],
    enabled,
    staleTime: 30_000,
  });
}

/** Nav badge: requests waiting for a decision. */
export function usePendingAddressRequests(): number | undefined {
  const allowed = useCan('customer.address.approve');
  return useAddressRequests('pending', allowed).data?.length || undefined;
}

export function useDecideAddressRequest() {
  const done = useRefetchCustomers();
  return useMutation({
    mutationFn: ({ id, decision, reason }: { id: string; decision: 'approve' | 'reject'; reason?: string }) =>
      decision === 'approve'
        ? unwrap(api.POST('/customers/address-requests/{id}/approve', { params: { path: { id } }, body: {} }))
        : unwrap(api.POST('/customers/address-requests/{id}/reject', { params: { path: { id } }, body: { reason: reason ?? '' } })),
    // a 409 ALREADY_DECIDED also reloads the list, so the decided row leaves it
    onSettled: done,
  });
}
