import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { fetchAllUsers } from '@/shared/api/all-users';
import { api, unwrap } from '@/shared/api/client';
import { useBranchId } from '@/shared/lib/ui-store';
import type { components } from '@/shared/api/schema';

export type Latest = components['schemas']['LatestLocation'];
export type Stop = components['schemas']['Stop'];
export type DaySummary = components['schemas']['LocationDailySummary'];
export type RouteEvent = components['schemas']['TimelineItem'];

/** How often the live map asks again. The server marks a position stale after 5 minutes, so 30 s is plenty. */
export const LIVE_REFRESH_MS = 30_000;

/** FR-LOC-006: last known position of every staff member on duty in the branch scope. */
export function useLatest() {
  const branchId = useBranchId();
  return useQuery({
    queryKey: ['location', 'latest', { branchId }],
    queryFn: () => unwrap(api.GET('/location/latest', { params: { query: { branchId } } })),
    refetchInterval: LIVE_REFRESH_MS,
    placeholderData: keepPreviousData,
  });
}

/** FR-LOC-007: one staff member's day: simplified track, stops, gaps and a summary. */
export function useHistory(userId: string, date: string) {
  return useQuery({
    queryKey: ['location', 'history', { userId, date }],
    queryFn: () => unwrap(api.GET('/location/history', { params: { query: { userId, date } } })),
    enabled: !!userId && !!date,
    staleTime: 60_000,
  });
}

export function useStaff() {
  const branchId = useBranchId();
  return useQuery({
    queryKey: ['location', 'staff', branchId],
    queryFn: () => fetchAllUsers({ branchId, role: 'field_staff', active: true }),
    staleTime: 5 * 60_000,
  });
}

// ── Tracking health (contract 1.58.0, field-api FR-LOC-015..017, FR-W-080) ─────────────────────────────────────

export type TrackingRow = components['schemas']['TrackingStatusRow'];
export type TrackingIncident = components['schemas']['TrackingIncident'];
export type TrackingGaps = components['schemas']['TrackingGaps'];
export type TrackingInterval = components['schemas']['TrackingInterval'];
export type TrackingStateEvent = TrackingGaps['states'][number];

/**
 * FR-LOC-015: tracking health of everyone on duty now (location.view or attendance.view). Asks again every 30 s while
 * the tab is visible (TanStack Query pauses the interval in a background tab). `branchId` narrows the header's branch
 * scope to one branch; out of scope the server answers an empty list.
 */
export function useTrackingStatus(branchOverride?: string | null, enabled = true) {
  const scope = useBranchId();
  const branchId = branchOverride || scope;
  return useQuery({
    queryKey: ['location', 'tracking-status', { branchId }],
    queryFn: () => unwrap(api.GET('/tracking/status', { params: { query: { branchId } } })),
    refetchInterval: LIVE_REFRESH_MS,
    refetchIntervalInBackground: false,
    placeholderData: keepPreviousData,
    enabled,
  });
}

/** FR-LOC-016: GPS-off and silent intervals of one staff member's day; today is live, so it refreshes like the board. */
export function useTrackingGaps(userId: string | null, date: string, enabled = true) {
  return useQuery({
    queryKey: ['location', 'tracking-gaps', { userId, date }],
    queryFn: () => unwrap(api.GET('/tracking/gaps', { params: { query: { userId: userId!, date } } })),
    enabled: enabled && !!userId && !!date,
    refetchInterval: LIVE_REFRESH_MS,
    refetchIntervalInBackground: false,
    retry: false,
  });
}

export type StaffDay = NonNullable<Awaited<ReturnType<typeof fetchStaffDay>>>;
export type StaffDayItem = StaffDay['items'][number];
const fetchStaffDay = (id: string, date: string) => unwrap(api.GET('/staff/{id}/day', { params: { path: { id }, query: { date } } }));

/**
 * FR-LOC-020 (contract 1.101.0): one person's day as one ordered list — attendance, visits, collections, stops and
 * tracking gaps — from one request. Today keeps refreshing like the board; a past day is fixed.
 */
export function useStaffDay(userId: string | null, date: string, today: boolean) {
  return useQuery({
    queryKey: ['location', 'staff-day', { userId, date }],
    queryFn: () => fetchStaffDay(userId!, date),
    enabled: !!userId && !!date,
    placeholderData: keepPreviousData,
    staleTime: today ? 0 : 5 * 60_000,
    refetchInterval: today ? LIVE_REFRESH_MS : false,
    refetchIntervalInBackground: false,
    retry: false,
  });
}
