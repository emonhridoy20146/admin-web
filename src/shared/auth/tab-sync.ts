/**
 * The panel's open tabs tell each other two things (owner decision via the coordinator, 2026-12-12):
 * - `activity`: someone is working in a tab, so no tab signs out for being idle;
 * - `signed_out`: the user signed out (or was signed out for being idle) in one tab, so every tab leaves.
 * A BroadcastChannel carries only these words: no token, no name, nothing is stored (CLAUDE.md §2.8).
 * Browsers without BroadcastChannel keep the old per-tab behaviour.
 */
export type TabMessage = { type: 'activity' } | { type: 'signed_out' };

const NAME = 'fos-admin-session';
let channel: BroadcastChannel | null | undefined;

function get(): BroadcastChannel | null {
  if (channel === undefined) channel = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel(NAME);
  return channel;
}

export function tellOtherTabs(msg: TabMessage): void {
  try {
    get()?.postMessage(msg);
  } catch {
    // a closed channel or an old browser: the other tabs keep their own timers
  }
}

export function onOtherTabs(fn: (msg: TabMessage) => void): () => void {
  const c = get();
  if (!c) return () => undefined;
  const h = (e: MessageEvent) => {
    const d = e.data as Partial<TabMessage> | null;
    if (d && (d.type === 'activity' || d.type === 'signed_out')) fn(d as TabMessage);
  };
  c.addEventListener('message', h);
  return () => c.removeEventListener('message', h);
}
