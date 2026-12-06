import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { mfApi, unwrapMf } from '@/shared/api/mf-client';
import type { components } from '@/shared/api/schema';
import type { SamityRef } from '@/features/mf-samities';

type S = components['schemas'];
export type MfBranch = S['MfBranch'];
/** `samityIds` / `samities` come with the samity change of field-api (not in the pinned openapi.yaml yet): empty = every samity of the user's branches. */
export type MfUser = S['MfUser'] & { samityIds?: string[]; samities?: SamityRef[] };
export type MfDevice = S['MfDevice'];
export type MfHoliday = S['MfHoliday'];
export type MfShift = S['MfShift'];
export type MfFlag = S['MfFlag'];

const K = 'mf-admin';

// ---- branches
export const useBranches = () => useQuery({ queryKey: [K, 'branches'], queryFn: () => unwrapMf(mfApi.GET('/mf/branches')) });
export function useSaveBranch() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, body, version }: { id?: string; body: S['MfBranchCreate'] | S['MfBranchPatch']; version?: number }) =>
      id
        ? unwrapMf(mfApi.PATCH('/mf/branches/{id}', { params: { path: { id }, header: version ? { 'If-Match': `W/"${version}"` } : {} }, body: body as S['MfBranchPatch'] }))
        : unwrapMf(mfApi.POST('/mf/branches', { body: body as S['MfBranchCreate'] })),
    onSuccess: () => void qc.invalidateQueries({ queryKey: [K, 'branches'] }),
  });
}

// ---- users
export const useUsers = (q: { role?: string; branchId?: string; q?: string }) =>
  useQuery({ queryKey: [K, 'users', q], queryFn: () => unwrapMf(mfApi.GET('/mf/users', { params: { query: { ...q, limit: 100 } } })) });
export function useUserMutations() {
  const qc = useQueryClient();
  const done = () => void qc.invalidateQueries({ queryKey: [K, 'users'] });
  return {
    create: useMutation({ mutationFn: (body: S['MfUserCreate']) => unwrapMf(mfApi.POST('/mf/users', { body })), onSuccess: done }),
    patch: useMutation({ mutationFn: ({ id, body }: { id: string; body: S['MfUserPatch'] }) => unwrapMf(mfApi.PATCH('/mf/users/{id}', { params: { path: { id } }, body })), onSuccess: done }),
    reset: useMutation({ mutationFn: ({ id, reason }: { id: string; reason?: string }) => unwrapMf(mfApi.POST('/mf/users/{id}/reset-password', { params: { path: { id } }, body: { reason } })) }),
    setActive: useMutation({
      mutationFn: ({ id, active, reason }: { id: string; active: boolean; reason?: string }) =>
        unwrapMf(active ? mfApi.POST('/mf/users/{id}/activate', { params: { path: { id } }, body: { reason } }) : mfApi.POST('/mf/users/{id}/deactivate', { params: { path: { id } }, body: { reason } })),
      onSuccess: done,
    }),
  };
}

// ---- permissions
export const usePermissionCatalog = () => useQuery({ queryKey: [K, 'perm-catalog'], queryFn: () => unwrapMf(mfApi.GET('/mf/rbac/permissions')) });
export const useEffective = (userId: string | null) =>
  useQuery({ queryKey: [K, 'effective', userId], enabled: !!userId, queryFn: () => unwrapMf(mfApi.GET('/mf/rbac/users/{id}/effective', { params: { path: { id: userId! } } })) });
export interface OverrideChange { key: string; effect: 'allow' | 'deny' | 'inherit' }
/**
 * The server takes one key per call (`PUT /mf/rbac/overrides/{user|branch}/{id}`, reason min 3). Sent one after the other so
 * the audit log reads in order; on the first failure it stops and says how many were saved (a retry re-sends only the rest,
 * because saved ones no longer differ from the server).
 */
export class PartialSaveError extends Error {
  constructor(public done: number, public total: number, public override cause: unknown) {
    super('PARTIAL_SAVE');
  }
}
export function useSetOverrides() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ scope, id, role, changes, reason }: { scope: 'user' | 'branch'; id: string; role?: string; changes: OverrideChange[]; reason: string }) => {
      let done = 0;
      try {
        for (const c of changes) {
          const body: S['MfOverride'] = { key: c.key, effect: c.effect, reason, ...(role ? { role } : {}) };
          await unwrapMf(scope === 'user' ? mfApi.PUT('/mf/rbac/overrides/user/{id}', { params: { path: { id } }, body }) : mfApi.PUT('/mf/rbac/overrides/branch/{id}', { params: { path: { id } }, body }));
          done++;
        }
      } catch (e) {
        throw done > 0 ? new PartialSaveError(done, changes.length, e) : e;
      }
    },
    onSettled: () => void qc.invalidateQueries({ queryKey: [K, 'effective'] }),
  });
}

// ---- devices
export const useDevices = (status?: string) => useQuery({ queryKey: [K, 'devices', status], queryFn: () => unwrapMf(mfApi.GET('/mf/devices', { params: { query: { status } } })) });
export function useDeviceDecision() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, action }: { id: string; action: 'approve' | 'unbind' }) =>
      unwrapMf(action === 'approve' ? mfApi.POST('/mf/devices/{id}/approve', { params: { path: { id } } }) : mfApi.POST('/mf/devices/{id}/unbind', { params: { path: { id } } })),
    onSuccess: () => void qc.invalidateQueries({ queryKey: [K, 'devices'] }),
  });
}

// ---- settings
export const useSettings = () => useQuery({ queryKey: [K, 'settings'], queryFn: () => unwrapMf(mfApi.GET('/mf/settings')) });
export function useSaveSettings() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ body, version }: { body: S['MfSettingsPatch']; version: number }) => unwrapMf(mfApi.PATCH('/mf/settings', { params: { header: { 'If-Match': `W/"${version}"` } }, body })),
    onSuccess: () => void qc.invalidateQueries({ queryKey: [K, 'settings'] }),
  });
}

// ---- calendar
export const useHolidays = () => useQuery({ queryKey: [K, 'holidays'], queryFn: () => unwrapMf(mfApi.GET('/mf/holidays')) });
export const useShifts = () => useQuery({ queryKey: [K, 'shifts'], queryFn: () => unwrapMf(mfApi.GET('/mf/shifts')) });
export function useCalendarMutations() {
  const qc = useQueryClient();
  const done = () => void qc.invalidateQueries({ queryKey: [K] });
  return {
    addHoliday: useMutation({ mutationFn: (body: S['MfHolidayCreate']) => unwrapMf(mfApi.POST('/mf/holidays', { body })), onSuccess: done }),
    delHoliday: useMutation({ mutationFn: (id: string) => unwrapMf(mfApi.DELETE('/mf/holidays/{id}', { params: { path: { id } } })), onSuccess: done }),
    addShift: useMutation({ mutationFn: (body: S['MfShiftWrite']) => unwrapMf(mfApi.POST('/mf/shifts', { body })), onSuccess: done }),
  };
}

// ---- flags, system (the audit feed is in ./audit.ts)
export const useFlags = () => useQuery({ queryKey: [K, 'flags'], queryFn: () => unwrapMf(mfApi.GET('/mf/feature-flags')) });
export function useSetFlag() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ key, body }: { key: string; body: S['MfFlagSet'] }) => unwrapMf(mfApi.PUT('/mf/feature-flags/{key}', { params: { path: { key } }, body })),
    onSuccess: () => void qc.invalidateQueries({ queryKey: [K, 'flags'] }),
  });
}
export const useSystemHealth = () => useQuery({ queryKey: [K, 'system'], queryFn: () => unwrapMf(mfApi.GET('/mf/system/health')), refetchInterval: 30_000 });
