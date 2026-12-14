import { describe, expect, it, vi } from 'vitest';
import { collectHeaderPages } from '../list';

const page = (rows: number[], next?: string) => ({ data: rows, response: new Response(null, { headers: next ? { 'X-Next-Cursor': next, 'X-Truncated': 'true' } : {} }) });

describe('lists paged by header (contract 1.102.0)', () => {
  it('follows X-Next-Cursor to the last page, in order', async () => {
    const fetch = vi.fn().mockResolvedValueOnce(page([1, 2], 'c1')).mockResolvedValueOnce(page([3], 'c2')).mockResolvedValueOnce(page([4]));
    expect(await collectHeaderPages(fetch)).toEqual([1, 2, 3, 4]);
    expect(fetch.mock.calls.map((c) => c[0])).toEqual([undefined, 'c1', 'c2']);
  });
  it('stops after one answer from a server that sends no cursor (older than 1.102.0)', async () => {
    const fetch = vi.fn().mockResolvedValue(page([1, 2]));
    expect(await collectHeaderPages(fetch)).toEqual([1, 2]);
    expect(fetch).toHaveBeenCalledTimes(1);
  });
  it('stops on a cursor that repeats, and after maxPages', async () => {
    const same = vi.fn().mockResolvedValue(page([1], 'x'));
    expect(await collectHeaderPages(same)).toEqual([1, 1]);
    const endless = vi.fn().mockImplementation(async (c?: string) => page([1], `${c ?? ''}n`));
    expect((await collectHeaderPages(endless, 3)).length).toBe(3);
  });
});
