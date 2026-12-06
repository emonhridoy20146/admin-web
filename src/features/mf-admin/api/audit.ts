import { keepPreviousData, useInfiniteQuery } from '@tanstack/react-query';
import { mfApi, unwrapMf } from '@/shared/api/mf-client';
import type { MfAuditRow } from '../model/audit';

export interface AuditFilter {
  actorId?: string;
  action?: string;
  entity?: string;
  from?: string;
  to?: string;
}
export interface AuditPage {
  items: MfAuditRow[];
  nextCursor?: string | null;
}

/** One page of `GET /mf/audit`. The item is narrowed to `MfAuditRow` (the generated schema is older than the server: `entityName`, `reason`, `ip`, the actor's role). */
export const fetchAuditPage = (f: AuditFilter, cursor: string | undefined, limit: number): Promise<AuditPage> =>
  unwrapMf(mfApi.GET('/mf/audit', { params: { query: { ...f, cursor, limit } } })) as unknown as Promise<AuditPage>;

/** The feed, newest first, a page at a time ("Show more" appends the next page; filters restart it). */
export const useAuditFeed = (f: AuditFilter, limit = 25) =>
  useInfiniteQuery({
    queryKey: ['mf-admin', 'audit', f, limit],
    queryFn: ({ pageParam }) => fetchAuditPage(f, pageParam, limit),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    placeholderData: keepPreviousData,
  });
