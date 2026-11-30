import { useQuery } from '@tanstack/react-query';
import { api, unwrap } from './client';
import { useBranchId } from '../lib/ui-store';
import { useCan, useSession } from '../auth/session';
import { EV, useInvalidateOn } from '../feature/events';

/**
 * FR-W-077 (contract 1.54.0, FR-PRM-007): how many customers of the branch are in the broken-promise list now
 * (`promiseCycle.state` broken or partly kept, any month). One small request (`filter=promise_broken&limit=1&includeTotal`)
 * shared by the sidebar badge, the Promises "Broken" tab and the customers / map filter chips, under one query key.
 * Undefined while loading, without `customer.view`, or when `enabled` is false.
 */
export function useBrokenPromiseCount(enabled = true): number | undefined {
  const branchId = useBranchId();
  const allowed = useCan('customer.view');
  const authed = useSession((s) => s.status === 'authenticated');
  useInvalidateOn([EV.promiseCreated, EV.promiseChanged, EV.collectionResolved], [['promise-broken-count']]);
  const q = useQuery({
    queryKey: ['promise-broken-count', branchId],
    queryFn: async () => (await unwrap(api.GET('/customers', { params: { query: { branchId, filter: ['promise_broken'], limit: 1, includeTotal: true } } }))).total,
    enabled: enabled && allowed && authed,
    staleTime: 30_000,
    refetchInterval: 120_000,
    refetchIntervalInBackground: false,
  });
  return q.data ?? undefined;
}
