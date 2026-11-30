import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

const GET = vi.fn();
const POST = vi.fn();
vi.mock('@/shared/api/client', () => ({
  api: { GET: (...a: unknown[]) => GET(...a), POST: (...a: unknown[]) => POST(...a) },
  unwrap: async (p: Promise<{ data: unknown }>) => (await p).data,
}));
vi.mock('@/shared/auth/session', () => ({
  useSession: (sel: (s: { status: string }) => unknown) => sel({ status: 'authenticated' }),
  useCan: () => true,
}));

const { useErpFreshnessWatch, resetErpMarks, ERP_SYNC_STATUS_KEY } = await import('../api/queries');
const { EV, on } = await import('@/shared/feature/events');

const minsAgo = (m: number) => new Date(Date.now() - m * 60_000).toISOString();
const status = (o: Record<string, unknown> = {}) => ({ lastSyncAt: minsAgo(3), lagSec: 180, lastRunAt: null, lastWebhookAt: minsAgo(1), webhookEnabled: true, changesFeed: 'available', pending: { refreshes: 0, syncRequests: 0, resumingBranches: 0 }, errors: [], ...o });

function Watch() {
  useErpFreshnessWatch();
  return null;
}

describe('useErpFreshnessWatch (FR-W-077)', () => {
  let qc: QueryClient;
  beforeEach(() => {
    resetErpMarks();
    GET.mockReset();
    POST.mockReset().mockResolvedValue({ data: { queued: true, scope: 'all' } });
    qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  });
  afterEach(() => qc.clear());

  it('announces erp.synced when lastWebhookAt moves on, not on the first read', async () => {
    const seen: unknown[] = [];
    const off = on(EV.erpSynced, (p) => seen.push(p));
    const first = status();
    GET.mockResolvedValue({ data: first });
    render(<QueryClientProvider client={qc}><Watch /></QueryClientProvider>);
    await waitFor(() => expect(qc.getQueryState(ERP_SYNC_STATUS_KEY)?.status).toBe('success'));
    await act(async () => {}); // the watcher's effect for the first read
    expect(seen).toEqual([]);

    GET.mockResolvedValue({ data: { ...first, lastWebhookAt: new Date().toISOString() } });
    await act(() => qc.refetchQueries({ queryKey: ERP_SYNC_STATUS_KEY }));
    await waitFor(() => expect(seen).toEqual([{ scope: 'all', source: 'status' }]));

    // the same marks again: nothing new
    await act(() => qc.refetchQueries({ queryKey: ERP_SYNC_STATUS_KEY }));
    expect(seen).toHaveLength(1);
    expect(POST).not.toHaveBeenCalled(); // fresh data: no fallback run
    off();
  });

  it('queues one fallback run (wait: false) when the ERP data is 17 hours old', async () => {
    GET.mockResolvedValue({ data: status({ lastSyncAt: minsAgo(17 * 60), lagSec: 17 * 3600 }) });
    render(<QueryClientProvider client={qc}><Watch /></QueryClientProvider>);
    await waitFor(() => expect(POST).toHaveBeenCalledWith('/system/erp-sync', { body: { wait: false } }));
    await act(() => qc.refetchQueries({ queryKey: ERP_SYNC_STATUS_KEY }));
    expect(POST).toHaveBeenCalledTimes(1); // at most once per 10 minutes
  });
});
