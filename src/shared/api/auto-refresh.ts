/**
 * FR-W-088: list pages refresh themselves. One place for the interval so every list behaves the same way.
 *
 * - `paused` is true while a drawer, a dialog or a form is open on the page: a refetch then could move or remove the
 *   row the admin is working on, so the list waits and catches up as soon as the page is free again.
 * - The timer does not run while the browser tab is hidden (`refetchIntervalInBackground: false`); coming back to the
 *   tab refetches at once (`refetchOnWindowFocus`).
 * - Money actions stay non-optimistic: this only re-reads lists, it never posts anything.
 */
export const LIST_REFRESH_MS = 60_000;
/** Heavy lists (customers with exact totals) refresh less often. */
export const SLOW_LIST_REFRESH_MS = 120_000;

export type AutoRefreshState = 'on' | 'paused' | 'off';

export interface AutoRefreshOptions {
  /** A drawer, dialog or form is open: wait. */
  paused?: boolean;
  /** `false` when the data in view cannot change by itself (a past day, a very large page): no timer at all. */
  live?: boolean;
  ms?: number;
}

export function autoRefreshState({ paused = false, live = true }: AutoRefreshOptions = {}): AutoRefreshState {
  return !live ? 'off' : paused ? 'paused' : 'on';
}

/** Spread into `useQuery({...})`. */
export function autoRefresh(opts: AutoRefreshOptions = {}): { refetchInterval: number | false; refetchIntervalInBackground: false } {
  return { refetchInterval: autoRefreshState(opts) === 'on' ? (opts.ms ?? LIST_REFRESH_MS) : false, refetchIntervalInBackground: false };
}
