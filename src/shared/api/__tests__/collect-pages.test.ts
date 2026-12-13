import { describe, expect, it, vi } from 'vitest';
import { collectPages } from '../list';

/** Study 2026-12-12: staff lists stopped at the first 100 users. */
describe('collectPages', () => {
  it('follows nextCursor to the end', async () => {
    const pages: Record<string, { items: number[]; nextCursor: string | null }> = { '': { items: [1, 2], nextCursor: 'a' }, a: { items: [3], nextCursor: 'b' }, b: { items: [4, 5], nextCursor: null } };
    const fetchPage = vi.fn(async (c: string | undefined) => pages[c ?? '']!);
    expect(await collectPages(fetchPage)).toEqual([1, 2, 3, 4, 5]);
    expect(fetchPage.mock.calls.map((c) => c[0])).toEqual([undefined, 'a', 'b']);
  });
  it('reads a single page once', async () => {
    const fetchPage = vi.fn(async () => ({ items: ['x'] }));
    expect(await collectPages(fetchPage)).toEqual(['x']);
    expect(fetchPage).toHaveBeenCalledTimes(1);
  });
  it('stops on a cursor that repeats and at the page guard', async () => {
    expect(await collectPages(async () => ({ items: [1], nextCursor: 'same' }))).toEqual([1, 1]);
    let n = 0;
    expect((await collectPages(async () => ({ items: [0], nextCursor: `c${n++}` }), 5)).length).toBe(5);
  });
  it('lets an error through (the list shows its error banner, never a short list)', async () => {
    await expect(collectPages(async (c) => { if (c) throw new Error('boom'); return { items: [1], nextCursor: 'a' }; })).rejects.toThrow('boom');
  });
});
