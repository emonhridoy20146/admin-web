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
export const fetchAuditPage = async (f: AuditFilter, cursor: string | undefined, limit: number): Promise<AuditPage> => {
  const page = (await unwrapMf(mfApi.GET('/mf/audit', { params: { query: { ...f, cursor, limit } } }))) as unknown as Partial<AuditPage> | null;
  return { items: (page?.items ?? []).filter((r): r is MfAuditRow => !!r && typeof r === 'object').map(tidyRow), nextCursor: page?.nextCursor ?? null };
};

const isRec = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
/** The real server leaves out what a row does not have (a sign-in has no record kind; `before`/`after` can be absent or not an object): never let that reach the page as a hole. */
const str = (v: unknown): string => (v == null ? '' : String(v));
const tidyRow = (r: MfAuditRow): MfAuditRow => ({
  ...r,
  id: String(r.id ?? `${r.at}-${r.action}`),
  at: str(r.at),
  action: str(r.action),
  entity: str(r.entity),
  entityName: r.entityName != null ? str(r.entityName) : undefined,
  reason: r.reason != null ? str(r.reason) : undefined,
  ip: r.ip != null ? str(r.ip) : undefined,
  before: isRec(r.before) ? r.before : undefined,
  after: isRec(r.after) ? r.after : undefined,
});

/** The feed, newest first, a page at a time ("Show more" appends the next page; filters restart it). */
export const useAuditFeed = (f: AuditFilter, limit = 25) =>
  useInfiniteQuery({
    queryKey: ['mf-admin', 'audit', f, limit],
    queryFn: ({ pageParam }) => fetchAuditPage(f, pageParam, limit),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    placeholderData: keepPreviousData,
  });
