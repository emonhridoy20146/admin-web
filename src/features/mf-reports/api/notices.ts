import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { newIdempotencyKey } from '@/shared/api/client';
import { mfApi, unwrapMf } from '@/shared/api/mf-client';

/**
 * The notices page's data (FR-MF-185/186). The contract's `MfNotice` is the phone's view of one notice; the office list also
 * needs sender, priority, expiry, audience and read counts. Those fields are typed locally (field-api does not send all of
 * them yet, see the PR notes); every one is optional so the page still works with what the server sends today.
 */
export type Priority = 'normal' | 'important' | 'urgent';
export interface Text { bn?: string; en?: string }
export interface SentNotice {
  id: string;
  title: Text;
  body: Text;
  branchIds?: string[];
  roles?: string[];
  /** specific staff (not in the contract yet) */
  userIds?: string[];
  requireAck: boolean;
  priority?: Priority;
  expiresAt?: string | null;
  createdBy?: { id: string; name?: Text | null } | null;
  createdAt: string;
  recipientCount?: number;
  ackCount?: number;
}
export interface NoticeRecipient { userId: string; name?: Text | null; employeeCode?: string; role?: string; acked: boolean; ackedAt?: string }
export interface StaffRow { id: string; name: Text; role: string; branchIds: string[]; employeeCode: string; active: boolean }
export interface BranchRow { id: string; code?: string; name: Text }
export interface NoticeCreate {
  title: { bn: string; en?: string };
  body: { bn: string; en?: string };
  branchIds?: string[];
  roles?: string[];
  userIds?: string[];
  requireAck: boolean;
  priority: Priority;
  expiresAt?: string;
}

const K = 'mf-notices';

export const useSentNotices = () =>
  useQuery({ queryKey: [K, 'list'], staleTime: 30_000, queryFn: async () => (await unwrapMf(mfApi.GET('/mf/notices', {}))) as unknown as { items: SentNotice[] } });

export const useNoticeRecipients = (id: string | null) =>
  useQuery({
    queryKey: [K, 'recipients', id],
    enabled: !!id,
    staleTime: 30_000,
    queryFn: async () => (await unwrapMf(mfApi.GET('/mf/notices/{id}/recipients', { params: { path: { id: id! } } }))) as unknown as { items: NoticeRecipient[] },
  });

/** Everyone who could be addressed (for the live recipient count and the staff picker). */
export const useAudienceStaff = (enabled: boolean) =>
  useQuery({
    queryKey: [K, 'staff'],
    enabled,
    staleTime: 60_000,
    queryFn: async () => (await unwrapMf(mfApi.GET('/mf/users', { params: { query: { limit: 500 } as never } }))) as unknown as { items: StaffRow[] },
  });

export const useAudienceBranches = (enabled: boolean) =>
  useQuery({ queryKey: [K, 'branches'], enabled, staleTime: 60_000, queryFn: async () => (await unwrapMf(mfApi.GET('/mf/branches'))) as unknown as { items: BranchRow[] } });

/** Sending reaches every phone in the audience and cannot be taken back: never optimistic. */
export function useSendNotice() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (b: NoticeCreate) =>
      unwrapMf(mfApi.POST('/mf/notices', { params: { header: { 'Idempotency-Key': newIdempotencyKey() } } as never, body: b as never })) as unknown as Promise<SentNotice>,
    onSuccess: () => { void qc.invalidateQueries({ queryKey: [K] }); void qc.invalidateQueries({ queryKey: ['mf-reports', 'notices'] }); },
  });
}
