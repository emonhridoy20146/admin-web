import { useQueries, useQuery } from '@tanstack/react-query';
import { mfApi, unwrapMf } from '@/shared/api/mf-client';
import { prepareImage, sha256Hex } from '@/shared/media/upload';
import { viaApiProxy } from '@/shared/api/config';
import type { MfCollection } from './hooks';

/** The receipt as field-api sends it for printing (`additionalProperties: true` in the contract, so typed here). */
export interface MfReceipt {
  collection: MfCollection;
  org?: { nameBn?: string };
  branch: { id: string; code: string; name: { bn: string; en?: string } };
  customer: { id: string; name: { bn: string; en?: string }; code: string };
  loan: { id: string; loanNo: string } | null;
}
export const useReceipt = (id: string | null) =>
  useQuery({ queryKey: ['mf-collections', 'receipt', id], enabled: !!id, queryFn: async () => (await unwrapMf(mfApi.GET('/mf/collections/{id}/receipt', { params: { path: { id: id! } } }))) as unknown as MfReceipt });

/**
 * The collection DTO carries the member's id only, so the queue looks the names (and the loans, for "apply to another loan")
 * up once per member. (Gap: a `customer` ref on the DTO would save these calls.)
 */
export function useMembersOf(ids: string[]) {
  const unique = [...new Set(ids)];
  const res = useQueries({
    queries: unique.map((id) => ({ queryKey: ['mf-customers', 'one', id], staleTime: 60_000, queryFn: () => unwrapMf(mfApi.GET('/mf/customers/{id}', { params: { path: { id } } })) })),
  });
  const map = new Map(unique.map((id, i) => [id, res[i]?.data] as const));
  return { byId: map, loading: res.some((r) => r.isLoading) };
}

/** Uploads a refund proof photo (kind `refund_proof`) through the MF presigned flow and returns the media id. */
export async function uploadRefundProof(file: File): Promise<string> {
  const p = await prepareImage(file);
  if ('error' in p) throw new Error(p.error);
  const sha256 = await sha256Hex(await p.blob.arrayBuffer());
  const contentType = p.blob.type || 'image/jpeg';
  const slot = await unwrapMf(mfApi.POST('/mf/media/upload-url', { body: { kind: 'refund_proof', contentType, sizeBytes: p.blob.size, sha256, capturedAt: new Date().toISOString() } as never }));
  const put = await fetch(viaApiProxy(slot.url), { method: 'PUT', body: p.blob, headers: { 'Content-Type': contentType, ...(slot.headers ?? {}) } });
  if (!put.ok) throw new Error(`upload failed: ${put.status}`);
  await unwrapMf(mfApi.POST('/mf/media/{id}/confirm', { params: { path: { id: slot.mediaId } } }));
  return slot.mediaId;
}
