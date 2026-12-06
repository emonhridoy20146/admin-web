import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { mfApi, unwrapMf } from '@/shared/api/mf-client';
import { useMfCan } from '@/shared/auth/mf-session';
import { pickText } from '@/shared/lib/format';
import type { MfCustomer } from './hooks';

/**
 * Samity (cluster) of a member, contract 1.77.0. The pinned `openapi.yaml` is not regenerated here, so the few types this
 * feature needs are local and the calls are narrowed to them. When the contract is regenerated, swap these for `components['schemas']`.
 */
export interface MemberSamity { id: string; code: string; name: { bn: string; en?: string } }
/** A samity as the picker needs it (`GET /mf/samities`). */
export interface SamityOption { id: string; branchId: string; code: string; name: { bn: string; en?: string }; active: boolean }
/** What a member list item / detail carries since 1.77.0. */
export interface WithSamity { samityId?: string | null; samity?: MemberSamity | null }

export const samityOf = (c: unknown): MemberSamity | null => (c as WithSamity).samity ?? null;
/** "GLC-01 · Galachipa Bazar" (the language of the page picks the name). */
export const samityLabel = (s: { code: string; name: { bn: string; en?: string } } | null | undefined): string => (s ? `${s.code} · ${pickText(s.name)}` : '');

const K = 'mf-customers';
interface Page { items: SamityOption[]; nextCursor?: string | null }
const api = mfApi as unknown as { GET: (path: '/mf/samities', init: { params: { query: Record<string, unknown> } }) => Promise<{ data?: Page; error?: unknown; response: Response }> };

async function fetchSamities(branchId: string | undefined, activeOnly = true): Promise<SamityOption[]> {
  const out: SamityOption[] = [];
  let cursor: string | undefined;
  do {
    const page = await unwrapMf(api.GET('/mf/samities', { params: { query: { ...(branchId ? { branchId } : {}), ...(activeOnly ? { active: true } : {}), limit: 200, ...(cursor ? { cursor } : {}) } } }));
    out.push(...page.items);
    cursor = page.nextCursor ?? undefined;
  } while (cursor);
  return out.sort((a, b) => a.code.localeCompare(b.code));
}

/**
 * The active samities of one branch (all branches in scope when `branchId` is empty), sorted by code.
 * Only for people who may see samities (`mf.samity.view`); the server narrows the list to a restricted user's own samities.
 */
export function useBranchSamities(branchId: string | null | undefined, enabled = true) {
  const can = useMfCan('mf.samity.view');
  return useQuery({ queryKey: [K, 'samities', branchId || 'all'], enabled: can && enabled, staleTime: 60_000, queryFn: () => fetchSamities(branchId || undefined) });
}

/** `mf.customers.samityRequired` from the settings the server shows this user; unreadable settings count as "not required" (the server's 400 still shows). */
export function useSamityRequired(): boolean {
  const q = useQuery({
    queryKey: [K, 'samity-required'], retry: false, staleTime: 300_000,
    queryFn: async () => {
      const s = (await unwrapMf(mfApi.GET('/mf/settings'))) as unknown as { values?: Record<string, unknown> };
      return s.values?.['mf.customers.samityRequired'] === true;
    },
  });
  return q.data === true;
}

/** Move a member to another samity, or out of any (`null`). `reason` is optional. */
export function useSetSamity() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ c, samityId, reason }: { c: MfCustomer; samityId: string | null; reason?: string }) =>
      unwrapMf(mfApi.PATCH('/mf/customers/{id}', { params: { path: { id: c.id }, header: c.version ? { 'If-Match': `W/"${c.version}"` } : {} }, body: { samityId, ...(reason ? { reason } : {}) } as never })),
    onSuccess: () => void qc.invalidateQueries({ queryKey: [K] }),
  });
}

/** "code · name" of any samity by id, also a deactivated one, for the change history; null while unknown (or when I may not see samities). */
export function useSamityNames(): (id: string) => string | null {
  const can = useMfCan('mf.samity.view');
  const q = useQuery({ queryKey: [K, 'samity-names'], enabled: can, retry: false, staleTime: 300_000, queryFn: () => fetchSamities(undefined, false) });
  return (id) => samityLabel(q.data?.find((s) => s.id === id));
}
