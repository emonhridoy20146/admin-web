import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render } from '@testing-library/react';
import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import { autoRefresh, autoRefreshState, LIST_REFRESH_MS, type AutoRefreshOptions } from '../auto-refresh';

/** FR-W-088: a list reloads on a timer, waits while something is open, and has no timer for data that cannot change. */
describe('autoRefresh', () => {
  it('says on / paused / off', () => {
    expect(autoRefreshState()).toBe('on');
    expect(autoRefreshState({ paused: true })).toBe('paused');
    expect(autoRefreshState({ live: false })).toBe('off');
    expect(autoRefreshState({ live: false, paused: true })).toBe('off');
  });

  it('gives the interval only when on, and never in a hidden tab', () => {
    expect(autoRefresh()).toEqual({ refetchInterval: LIST_REFRESH_MS, refetchIntervalInBackground: false });
    expect(autoRefresh({ ms: 120_000 }).refetchInterval).toBe(120_000);
    expect(autoRefresh({ paused: true }).refetchInterval).toBe(false);
    expect(autoRefresh({ live: false }).refetchInterval).toBe(false);
  });
});

describe('a list that uses autoRefresh', () => {
  const fetcher = vi.fn(async () => 'rows');
  function List({ refresh }: { refresh: AutoRefreshOptions }) {
    useQuery({ queryKey: ['list'], queryFn: fetcher, staleTime: 30_000, ...autoRefresh(refresh) });
    return null;
  }
  function mount(refresh: AutoRefreshOptions) {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const ui = (r: AutoRefreshOptions) => (
      <QueryClientProvider client={qc}>
        <List refresh={r} />
      </QueryClientProvider>
    );
    const view = render(ui(refresh));
    return { set: (r: AutoRefreshOptions) => view.rerender(ui(r)) };
  }
  const tick = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

  beforeEach(() => {
    vi.useFakeTimers();
    fetcher.mockClear();
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it('reloads every minute', async () => {
    mount({});
    await tick(0);
    expect(fetcher).toHaveBeenCalledTimes(1);
    await tick(LIST_REFRESH_MS + 100);
    expect(fetcher).toHaveBeenCalledTimes(2);
    await tick(LIST_REFRESH_MS);
    expect(fetcher).toHaveBeenCalledTimes(3);
  });

  it('waits while a drawer or form is open and carries on after it closes', async () => {
    const list = mount({});
    await tick(0);
    list.set({ paused: true });
    await tick(5 * LIST_REFRESH_MS);
    expect(fetcher).toHaveBeenCalledTimes(1);
    list.set({ paused: false });
    await tick(LIST_REFRESH_MS + 100);
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it('has no timer for a past day', async () => {
    mount({ live: false });
    await tick(5 * LIST_REFRESH_MS);
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
});
