import { useEffect, useRef } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, unwrap } from '@/shared/api/client';
import type { components } from '@/shared/api/schema';
import { useCan, useSession } from '@/shared/auth/session';
import { useBranchId } from '@/shared/lib/ui-store';
import { emit, EV, useInvalidateOn, type ErpSyncedEvent } from '@/shared/feature/events';
import { freshnessAdvanced, mergeMarks, shouldQueueFallbackSync, type SeenMarks } from '../model/erp-freshness';

const BRANCH_EVENTS = [EV.branchChanged];
const BRANCH_KEYS = [['shell', 'branches']];

export function useBranches() {
  const authed = useSession((s) => s.status === 'authenticated');
  useInvalidateOn(BRANCH_EVENTS, BRANCH_KEYS);
  return useQuery({ queryKey: ['shell', 'branches'], queryFn: () => unwrap(api.GET('/branches')), staleTime: 60 * 60_000, enabled: authed });
}

export function useErpStatus() {
  const authed = useSession((s) => s.status === 'authenticated');
  return useQuery({ queryKey: ['shell', 'erp-status'], queryFn: () => unwrap(api.GET('/system/erp-status')), staleTime: 60_000, refetchInterval: 120_000, enabled: authed });
}

const ME_EVENTS = [EV.flagsChanged, EV.permissionsChanged];
const ME_KEYS = [['me']];

/** /auth/me refreshes permissions + flags; refetched when an admin changes either (UI events). */
export function useMe() {
  const authed = useSession((s) => s.status === 'authenticated');
  useInvalidateOn(ME_EVENTS, ME_KEYS);
  return useQuery({
    queryKey: ['me'],
    queryFn: async () => {
      const me = await unwrap(api.GET('/auth/me'));
      useSession.getState().setMe(me);
      return me;
    },
    staleTime: 5 * 60_000,
    refetchInterval: 5 * 60_000,
    enabled: authed,
  });
}

/**
 * /auth/me flags are global for a super admin. When one branch is selected, read that branch's effective flags
 * (contract 1.3.0, needs flag.manage) so a module switched OFF for the branch is hidden while viewing it.
 */
export function useBranchFlags() {
  const authed = useSession((s) => s.status === 'authenticated');
  const allowed = useCan('flag.manage');
  const branchId = useBranchId();
  const enabled = authed && allowed && !!branchId;
  const q = useQuery({
    queryKey: ['me', 'branch-flags', branchId],
    queryFn: () => unwrap(api.GET('/feature-flags/effective', { params: { query: { branchId: branchId! } } })),
    staleTime: 5 * 60_000,
    enabled,
  });
  const flags = enabled && q.data?.branchId === branchId ? (q.data?.flags ?? null) : null;
  useEffect(() => {
    useSession.getState().setBranchFlags(flags);
  }, [flags]);
}

export function useSearch(q: string) {
  return useQuery({ queryKey: ['shell', 'search', q], queryFn: () => unwrap(api.GET('/search', { params: { query: { q } } })), enabled: q.trim().length >= 2, staleTime: 30_000 });
}

/** Request body of `POST /system/erp-sync` (1.56.0): nothing = every branch; one branch; or one customer (fetched live). */
export type ErpSyncScope = { branchId: string } | { customerId: string } | Record<string, never>;

export const ERP_SYNC_KEY = ['shell', 'erp-sync'];
export const ERP_SYNC_STATUS_KEY = ['shell', 'erp-sync-status'];
/** Header chip poll (FR-W-077). TanStack Query pauses it while the tab is hidden and refetches when the tab comes back. */
export const ERP_STATUS_POLL_MS = 30_000;

/** FR-W-077 / FR-ERP-011 (1.56.0): how fresh the ERP data is. Only for `erp.sync` (the endpoint answers 403 otherwise). */
export function useErpSyncStatus() {
  const authed = useSession((s) => s.status === 'authenticated');
  const allowed = useCan('erp.sync');
  return useQuery({
    queryKey: ERP_SYNC_STATUS_KEY,
    queryFn: () => unwrap(api.GET('/system/erp-sync/status')),
    enabled: authed && allowed,
    refetchInterval: ERP_STATUS_POLL_MS,
    refetchIntervalInBackground: false,
    staleTime: 15_000,
  });
}

/** Last `lastSyncAt` / `lastWebhookAt` this tab has acted on (module state: one shell per tab). */
let seen: SeenMarks | null = null;
/** Records marks the page already refetched for (a finished sync), so the next status read does not refetch again. */
export function noteErpMarks(next: Partial<SeenMarks>) {
  seen = mergeMarks(seen, next);
}
/** Test hook. */
export function resetErpMarks() {
  seen = null;
}

/**
 * FR-W-077: watches the status poll. When `lastSyncAt` or `lastWebhookAt` moves on (cron, webhook, another admin's
 * sync) it announces `EV.erpSynced` so pages refetch their ERP data without a reload. Replaces the old 2-minute
 * "Sync from ERP while a page is open" loop (ADR-W34): field-api now syncs itself, so the page only queues a run
 * (`wait: false`) when the data is clearly behind (`shouldQueueFallbackSync`).
 */
export function useErpFreshnessWatch() {
  const { data } = useErpSyncStatus();
  const qc = useQueryClient();
  const lastQueued = useRef<number | null>(null);
  useEffect(() => {
    if (!data) return;
    const marks = { lastSyncAt: data.lastSyncAt ?? null, lastWebhookAt: data.lastWebhookAt ?? null };
    const advanced = freshnessAdvanced(seen, marks);
    noteErpMarks(marks);
    if (advanced) emit(EV.erpSynced, { scope: 'all', source: 'status' } satisfies ErpSyncedEvent);
    const now = Date.now();
    if (shouldQueueFallbackSync(data, lastQueued.current, now) && qc.isMutating({ mutationKey: ERP_SYNC_KEY }) === 0) {
      lastQueued.current = now;
      // queued on the server and answered at once (202); then the chip reads the status again so the panel shows the
      // queued run. A failure is shown by the chip's next status read, not here.
      void api
        .POST('/system/erp-sync', { body: { wait: false } })
        .then(() => qc.invalidateQueries({ queryKey: ERP_SYNC_STATUS_KEY }))
        .catch(() => undefined);
    }
  }, [data, qc]);
}

/** Safety stop only (about 3 h of 40 s rounds): the loop otherwise runs until the server says `partial: false`. */
export const ERP_SYNC_MAX_ROUNDS = 300;

export interface ErpSyncSummary {
  customers: number;
  partial: boolean;
  finishedAt: string;
  /** ERP customer rows the server could not read and left out, over all rounds (1.44.0) */
  skipped: number;
  /** ERP branches whose pull failed in the last round (1.44.0) */
  failedBranches: number;
  rounds: number;
  /** What was synced (1.56.0; `all` from a server before 1.56.0) */
  scope: 'all' | 'branch' | 'customer';
  /** Oldest last-success time over all ERP branches after the run (1.56.0) */
  lastSyncAt: string | null;
  /** Customers refreshed from the ERP change list, over all rounds (1.56.0) */
  changes: number;
}

type ErpSyncResult = components['schemas']['ErpSyncResult'];

/**
 * FR-ERP-007 "Sync from ERP" (contract 1.17.0, ADR-W19): pulls what changed in the ERP now. One call stops after about
 * 40 s with `partial: true`; this calls again until `partial` is false (contract 1.44.0: after a change of
 * `erp.customerScope` the pull starts over for every branch and can take many rounds), reporting how many customers
 * came. `skipped` (ERP rows left out) is added up over the rounds; `failedBranches` is the last round's (a failed
 * branch is tried again by the next call). Never optimistic.
 */
export async function runErpSync(call: () => Promise<ErpSyncResult>, onProgress?: (customers: number) => void, maxRounds = ERP_SYNC_MAX_ROUNDS): Promise<ErpSyncSummary> {
  let customers = 0;
  let skipped = 0;
  let changes = 0;
  let rounds = 0;
  let last: ErpSyncResult;
  do {
    last = await call();
    customers += last.customers ?? 0;
    skipped += last.skipped ?? 0;
    changes += last.changes ?? 0;
    rounds += 1;
    onProgress?.(customers);
  } while (last.partial && rounds < maxRounds);
  return {
    customers,
    partial: !!last.partial,
    finishedAt: last.finishedAt ?? '',
    skipped,
    failedBranches: last.failedBranches ?? 0,
    rounds,
    scope: last.scope ?? 'all',
    lastSyncAt: last.lastSyncAt ?? null,
    changes,
  };
}

export interface ErpSyncVars {
  scope?: ErpSyncScope;
  onProgress?: (customers: number) => void;
}

/** What `EV.erpSynced` says about a finished sync of `scope`. */
export function syncedEvent(scope: ErpSyncScope | undefined): ErpSyncedEvent {
  if (scope && 'customerId' in scope) return { scope: 'customer', customerId: scope.customerId, source: 'sync' };
  if (scope && 'branchId' in scope) return { scope: 'branch', branchId: scope.branchId, source: 'sync' };
  return { scope: 'all', source: 'sync' };
}

/**
 * Runs a sync (every branch, one branch or one customer; `wait: true`) until done. Afterwards the page refetches its
 * ERP data through `EV.erpSynced` (FR-W-077; features invalidate their own queries, no cross-feature imports) and
 * the chip reads the new status. Also after a failure: a cut run may already have brought rows.
 */
export function useErpSync() {
  const qc = useQueryClient();
  return useMutation({
    mutationKey: ERP_SYNC_KEY,
    mutationFn: ({ scope, onProgress }: ErpSyncVars = {}) => runErpSync(() => unwrap(api.POST('/system/erp-sync', { body: { ...scope, wait: true } })) as Promise<ErpSyncResult>, onProgress),
    onSuccess: (r) => noteErpMarks({ lastSyncAt: r.lastSyncAt }),
    onSettled: (_r, _e, vars) => {
      emit(EV.erpSynced, syncedEvent(vars?.scope));
      void qc.invalidateQueries({ queryKey: ERP_SYNC_STATUS_KEY });
      void qc.invalidateQueries({ queryKey: ['shell', 'erp-status'] });
    },
  });
}
