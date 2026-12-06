import { useMutation, useQueries, useQueryClient } from '@tanstack/react-query';
import type { Client } from 'openapi-fetch';
import { mfApi, unwrapMf } from '@/shared/api/mf-client';
import type { MfSamity } from '../model/samity';

/**
 * `/mf/samities` is not in the pinned `openapi.yaml` yet (the field-api change is not merged), so its types live here and
 * the generated client is narrowed to them. When the contract is regenerated, replace this block with `components['schemas']`.
 */
export interface SamityList { items: MfSamity[]; nextCursor?: string | null }
export interface SamityCreate { branchId: string; code: string; name: { bn: string; en?: string }; note?: string }
export interface SamityPatch { name?: { bn: string; en?: string }; note?: string | null; active?: boolean }
interface Json<T> { content: { 'application/json': T } }
interface SamityPaths {
  '/mf/samities': {
    get: { parameters: { query?: { branchId?: string; active?: boolean; q?: string; limit?: number; cursor?: string }; header?: never; path?: never; cookie?: never }; responses: { 200: Json<SamityList> } };
    post: { parameters: { query?: never; header?: never; path?: never; cookie?: never }; requestBody: Json<SamityCreate>; responses: { 201: Json<MfSamity> } };
  };
  '/mf/samities/{id}': {
    patch: { parameters: { query?: never; header?: never; path: { id: string }; cookie?: never }; requestBody: Json<SamityPatch>; responses: { 200: Json<MfSamity> } };
  };
}
const api = mfApi as unknown as Client<SamityPaths>;

const K = 'mf-samities';
const LIMIT = 200;

async function fetchAll(f: { branchId?: string; active?: boolean; q?: string }): Promise<MfSamity[]> {
  const out: MfSamity[] = [];
  let cursor: string | undefined;
  do {
    const page = await unwrapMf(api.GET('/mf/samities', { params: { query: { ...f, limit: LIMIT, ...(cursor ? { cursor } : {}) } } }));
    out.push(...page.items);
    cursor = page.nextCursor ?? undefined;
  } while (cursor);
  return out;
}

/**
 * The samities of some branches, merged and sorted by branch then code. Shared by the samity page, the staff form and
 * (next) the new-member wizard and the member list.
 * `branchIds` undefined = every branch the user can see; `[]` = none (nothing is fetched); otherwise one request per branch.
 */
export function useSamities(opts: { branchIds?: string[]; active?: boolean; q?: string; enabled?: boolean } = {}) {
  const { branchIds, active, q, enabled = true } = opts;
  const scopes: (string | undefined)[] = branchIds === undefined ? [undefined] : [...branchIds].sort();
  return useQueries({
    queries: scopes.map((branchId) => ({
      queryKey: [K, 'list', { branchId: branchId ?? null, active: active ?? null, q: q ?? null }],
      enabled,
      queryFn: () => fetchAll({ branchId, active, q }),
    })),
    combine: (rs) => {
      const loaded = rs.every((r) => r.data !== undefined);
      const items = loaded ? rs.flatMap((r) => r.data!).sort((a, b) => a.branch.code.localeCompare(b.branch.code) || a.code.localeCompare(b.code)) : undefined;
      return {
        data: scopes.length === 0 ? ([] as MfSamity[]) : items,
        isLoading: scopes.length > 0 && rs.some((r) => r.isLoading),
        error: rs.find((r) => r.error)?.error ?? null,
        refetch: () => rs.forEach((r) => void r.refetch()),
      };
    },
  });
}

export function useSamityMutations() {
  const qc = useQueryClient();
  const done = () => void qc.invalidateQueries({ queryKey: [K] });
  return {
    create: useMutation({ mutationFn: (body: SamityCreate) => unwrapMf(api.POST('/mf/samities', { body })), onSuccess: done }),
    patch: useMutation({ mutationFn: ({ id, body }: { id: string; body: SamityPatch }) => unwrapMf(api.PATCH('/mf/samities/{id}', { params: { path: { id } }, body })), onSuccess: done }),
  };
}
