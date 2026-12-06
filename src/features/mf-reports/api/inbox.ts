import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { newIdempotencyKey } from '@/shared/api/client';
import { mfApi, unwrapMf } from '@/shared/api/mf-client';
import type { InboxStatus, Row } from '../model/inbox';

const K = 'mf-reports';
const PAGE = 100;

/** `GET /mf/inbox`: one status, optionally one branch; the server scopes it to the user's branches. Pages by cursor. */
export function useMfInbox(status: InboxStatus, branchId: string | undefined) {
  return useInfiniteQuery({
    queryKey: [K, 'inbox', status, branchId ?? ''],
    initialPageParam: '',
    getNextPageParam: (last: { nextCursor?: string | null }) => last.nextCursor || undefined,
    queryFn: async ({ pageParam }) => (await unwrapMf(mfApi.GET('/mf/inbox', { params: { query: { status, branchId: branchId || undefined, limit: PAGE, cursor: pageParam || undefined } as never } }))) as unknown as { items: Row[]; nextCursor?: string | null },
    select: (d) => ({ rows: d.pages.flatMap((p) => p.items) }),
  });
}

/** Resolve or snooze (one day) an item. Keyed by a fresh idempotency key per click. */
export function useInboxMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, action, until }: { id: string; action: 'resolve' | 'snooze'; until?: string }) =>
      action === 'resolve'
        ? unwrapMf(mfApi.POST('/mf/inbox/{id}/resolve', { params: { path: { id }, header: { 'Idempotency-Key': newIdempotencyKey() } } as never }))
        : unwrapMf(mfApi.POST('/mf/inbox/{id}/snooze', { params: { path: { id }, header: { 'Idempotency-Key': newIdempotencyKey() } } as never, body: { until: until! } as never })),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: [K, 'inbox'] }); },
  });
}
