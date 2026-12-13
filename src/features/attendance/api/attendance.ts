import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, unwrap } from '@/shared/api/client';
import { autoRefresh, type AutoRefreshOptions } from '@/shared/api/auto-refresh';
import { viaApiProxy } from '@/shared/api/config';
import { useBranchId } from '@/shared/lib/ui-store';
import type { components, operations } from '@/shared/api/schema';

export type AttendanceDay = components['schemas']['AttendanceDay'];
export type SummaryRow = components['schemas']['AttendanceSummaryRow'];
export type User = components['schemas']['User'];
export type AttendanceEvent = components['schemas']['AttendanceEvent'];
export type CorrectionBody = operations['attendanceCorrection']['requestBody']['content']['application/json'];

/** `refresh` (FR-W-088): the list reloads every minute while today is in view and nothing is open on the page. */
export function useDays(from: string, to: string, refresh: AutoRefreshOptions = { live: false }) {
  const branchId = useBranchId();
  return useQuery({
    queryKey: ['attendance', 'days', branchId, from, to],
    queryFn: () => unwrap(api.GET('/attendance/days', { params: { query: { branchId, from, to } } })),
    placeholderData: keepPreviousData,
    staleTime: 30_000,
    ...autoRefresh(refresh),
  });
}

export function useSummary(month: string, refresh: AutoRefreshOptions = { live: false }) {
  const branchId = useBranchId();
  return useQuery({
    queryKey: ['attendance', 'summary', branchId, month],
    queryFn: async () => (await unwrap(api.GET('/attendance/summary', { params: { query: { branchId, month } } }))).items ?? [],
    placeholderData: keepPreviousData,
    staleTime: 30_000,
    ...autoRefresh(refresh),
  });
}

/**
 * FR-ATT-015: the late rules in force (`attendance.bigLateAfterMin`, `.smallLatesPerAbsent`, `.bigLateIsHalfDay`), for
 * "n of 3" next to the small lates. GET /settings is readable by every signed-in user; on any error the defaults apply.
 */
export function useLateRules() {
  const branchId = useBranchId();
  return useQuery({
    queryKey: ['attendance', 'rules', branchId],
    queryFn: async () => (await unwrap(api.GET('/settings', { params: { query: branchId ? { branchId } : {} } }))) as Record<string, unknown>,
    staleTime: 5 * 60_000,
    retry: false,
  });
}

/** Field staff of the branch: AttendanceDay carries only userId. */
export function useStaff() {
  const branchId = useBranchId();
  return useQuery({
    queryKey: ['attendance', 'staff', branchId],
    queryFn: async () => (await unwrap(api.GET('/users', { params: { query: { branchId, role: 'field_staff', active: true, limit: 100 } } }))).items ?? [],
    staleTime: 5 * 60_000,
  });
}

/** FR-ATT-006: a manager adds or replaces an event with a reason; the original stays in the audit log. */
export function useCorrect() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: CorrectionBody) => unwrap(api.POST('/attendance/corrections', { body })),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['attendance'] }),
  });
}

/** One staff member's raw events of a business date, oldest first, with photo, place and flags (contract 1.8.0). */
export function useEvents(userId: string | null, date: string) {
  return useQuery({
    queryKey: ['attendance', 'events', userId, date],
    queryFn: () => unwrap(api.GET('/attendance/events', { params: { query: { userId: userId!, date } } })),
    enabled: !!userId,
    staleTime: 30_000,
  });
}

/** Short-lived presigned URL of an attendance photo. A face photo is personal data: never stored, never cached past its expiry. */
export function useSelfieUrl(id: string | null | undefined) {
  return useQuery({
    queryKey: ['attendance', 'selfie', id],
    queryFn: () => unwrap(api.GET('/media/{id}/url', { params: { path: { id: id! } } })).then((r) => ({ ...r, url: viaApiProxy(r.url) })),
    enabled: !!id,
    staleTime: 4 * 60_000,
    gcTime: 5 * 60_000,
  });
}

/**
 * FR-W-055 (master FR-MED-004): an admin deletes one staff member's attendance photos of a day. The events come back
 * with `selfieDeleted` (who and when) in place of the photo; the files leave Cloudinary and the server.
 */
export function useDeleteDayPhotos() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { userId: string; date: string; reason?: string }) => unwrap(api.POST('/attendance/photos/delete', { body })),
    onSuccess: (r, v) => {
      qc.setQueryData(['attendance', 'events', v.userId, v.date], r.events);
      void qc.invalidateQueries({ queryKey: ['attendance', 'events', v.userId, v.date] });
    },
  });
}

// ---------- FR-W-079 (contract 1.57.0, FR-ATT-016): why a record has no location or photo ----------

export type DeviceHealth = components['schemas']['DeviceHealth'];

/**
 * The staff member's phone as it last reported (attendance.view or user.manage; outside the caller's branches 404,
 * module.sync off 403). Not retried: a 403/404 means "not available here", shown as a quiet note.
 */
export function useDeviceHealth(userId: string | null, enabled = true) {
  return useQuery({
    queryKey: ['attendance', 'device-health', userId],
    queryFn: () => unwrap(api.GET('/users/{id}/device-health', { params: { path: { id: userId! } } })),
    enabled: !!userId && enabled,
    staleTime: 30_000,
    retry: false,
  });
}

/** `minAppVersion` of `/meta/app-config` (public); same query as the map's tile config, so it is fetched once. */
export function useMinAppVersion(): string | null {
  const q = useQuery({ queryKey: ['meta', 'app-config'], queryFn: () => unwrap(api.GET('/meta/app-config')), staleTime: 10 * 60_000, retry: false });
  return q.data?.minAppVersion ?? null;
}

/** Who entered a correction (`correction.by` is a user id). Falls back to "the office" when the user cannot be read. */
export function useUserName(id: string | null | undefined) {
  return useQuery({
    queryKey: ['attendance', 'user-name', id],
    queryFn: () => unwrap(api.GET('/users/{id}', { params: { path: { id: id! } } })).then((u) => u.name ?? null),
    enabled: !!id,
    staleTime: 10 * 60_000,
    retry: false,
  });
}

// ---------- FR-W-082 (contract 1.60.0, FR-ATT-017): a super admin overrides a staff member's day ----------

export type OverrideHistory = components['schemas']['AttendanceOverrideHistory'];
export type OverrideBody = components['schemas']['AttendanceOverrideRequest'];

/** The override in force, its ERP state and every change (attendance.override). Not retried: 403/404 = not here. */
export function useOverrideHistory(userId: string | null, date: string, enabled = true) {
  return useQuery({
    queryKey: ['attendance', 'override', userId, date],
    queryFn: () => unwrap(api.GET('/attendance/days/{userId}/{date}/override', { params: { path: { userId: userId!, date } } })),
    enabled: !!userId && !!date && enabled,
    staleTime: 30_000,
    retry: false,
  });
}

/** PUT …/override. Not optimistic: the lists reload from the server's answer (days, month summary, events, history). */
export function useOverrideDay() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { userId: string; date: string; body: OverrideBody }) =>
      unwrap(api.PUT('/attendance/days/{userId}/{date}/override', { params: { path: { userId: v.userId, date: v.date } }, body: v.body })),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['attendance'] }),
  });
}
