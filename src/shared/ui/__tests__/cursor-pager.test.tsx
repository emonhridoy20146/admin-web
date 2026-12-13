import { describe, expect, it } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { useState } from 'react';
import { useCursorPager } from '../data-table';

/** The URL's `cursor` is played by a state; `set` is what a filter, the branch switcher or a link would do to it. */
function usePagerWithUrl(initial = '') {
  const [cursor, set] = useState(initial);
  const pager = useCursorPager(cursor, (c) => set(c ?? ''));
  return { pager, cursor, set };
}

describe('useCursorPager (study 2026-12-12)', () => {
  it('counts pages forward and back', () => {
    const { result } = renderHook(() => usePagerWithUrl());
    expect(result.current.pager.page).toBe(1);
    act(() => result.current.pager.next('c2'));
    act(() => result.current.pager.next('c3'));
    expect(result.current.pager.page).toBe(3);
    expect(result.current.cursor).toBe('c3');
    act(() => result.current.pager.prev());
    expect(result.current.pager.page).toBe(2);
    expect(result.current.cursor).toBe('c2');
    act(() => result.current.pager.prev());
    expect(result.current.pager.page).toBe(1);
    expect(result.current.cursor).toBe('');
    expect(result.current.pager.hasPrev).toBe(false);
  });

  it('starts over when something else clears the cursor (a filter, the branch switcher)', () => {
    const { result } = renderHook(() => usePagerWithUrl());
    act(() => result.current.pager.next('c2'));
    act(() => result.current.pager.next('c3'));
    act(() => result.current.set(''));
    expect(result.current.pager.page).toBe(1);
    expect(result.current.pager.hasPrev).toBe(false);
  });

  it('a page opened from a bare cursor (reload, link) is "a later page" and Previous goes to the start', () => {
    const { result } = renderHook(() => usePagerWithUrl('c7'));
    expect(result.current.pager.page).toBe(0);
    expect(result.current.pager.hasPrev).toBe(true);
    act(() => result.current.pager.prev());
    expect(result.current.cursor).toBe('');
    expect(result.current.pager.page).toBe(1);
  });

  it('a cursor set from outside while on page 3 is not added to the old history', () => {
    const { result } = renderHook(() => usePagerWithUrl());
    act(() => result.current.pager.next('c2'));
    act(() => result.current.pager.next('c3'));
    act(() => result.current.set('other'));
    expect(result.current.pager.page).toBe(0);
    act(() => result.current.pager.prev());
    expect(result.current.cursor).toBe('');
  });
});
