import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, unwrap } from '@/shared/api/client';
import { viaApiProxy } from '@/shared/api/config';
import { autoRefresh, type AutoRefreshOptions } from '@/shared/api/auto-refresh';
import { useBranchId } from '@/shared/lib/ui-store';
import { emit, EV } from '@/shared/feature/events';
import type { components, operations } from '@/shared/api/schema';

export type Visit = components['schemas']['VisitListItem'];
export type VisitOutcome = components['schemas']['VisitOutcome'];
export type VisitQuery = NonNullable<operations['listVisits']['parameters']['query']>;

/** `refresh` (FR-W-088): reloads every minute while nothing is open on the page. */
export function useVisits(params: Omit<VisitQuery, 'branchId'>, refresh: AutoRefreshOptions = { live: false }) {
  const branchId = useBranchId();
  const query: VisitQuery = { ...params, branchId };
  return useQuery({
    queryKey: ['visits', 'list', query],
    queryFn: async () => {
      const r = await unwrap(api.GET('/visits', { params: { query } }));
      return { items: r.items ?? [], nextCursor: r.nextCursor ?? null };
    },
    placeholderData: keepPreviousData,
    staleTime: 30_000,
    ...autoRefresh(refresh),
  });
}

/**
 * One visit by id (contract 1.84.0), for a link whose visit is not on the loaded page (inbox, customer timeline,
 * a shared link). Only asked when `enabled`; 404 = unknown or outside the caller's branches.
 */
export function useVisit(id: string | null, enabled: boolean) {
  return useQuery({
    queryKey: ['visits', 'one', id],
    queryFn: () => unwrap(api.GET('/visits/{id}', { params: { path: { id: id! } } })) as Promise<Visit>,
    enabled: !!id && enabled,
    retry: false,
    staleTime: 30_000,
  });
}

export function useCreateVisit() {
  const qc = useQueryClient();
  return useMutation({
    // `clientId` comes from the dialog: the same on a retry, so a lost answer does not record the visit twice
    mutationFn: (body: { clientId: string; customerId: string; outcome: VisitOutcome; note?: string }) =>
      unwrap(api.POST('/visits', {
        body: {
          clientId: body.clientId,
          customerId: body.customerId,
          checkInAt: new Date().toISOString(),
          outcome: body.outcome,
          // contract 1.84.0: optional, max 500 characters
          ...(body.note ? { note: body.note } : {}),
          geo: null,
          geoUnavailableReason: 'permission_denied',
        },
      })),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['visits'] });
      emit(EV.visitCreated);
    },
  });
}

/** Short-lived presigned URL for one photo (FR-VIS-003). Never cached beyond its expiry; never stored. */
export function useMediaUrl(id: string | null) {
  return useQuery({
    queryKey: ['visits', 'media', id],
    queryFn: () => unwrap(api.GET('/media/{id}/url', { params: { path: { id: id! } } })).then((r) => ({ ...r, url: viaApiProxy(r.url) })),
    enabled: !!id,
    staleTime: 4 * 60_000,
    gcTime: 5 * 60_000,
  });
}
