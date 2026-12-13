/**
 * One attempt to record a collection from the panel (money action, never optimistic).
 *
 * The Idempotency-Key, `clientId` and `recordedAt` belong to what is being sent: a retry of the same payment (the
 * request failed or the answer was lost) reuses them, so the server records it once. A different payment — another
 * customer, amount, method or receipt, or the next payment after a success — gets new ones. Before 2026-12-12 the
 * dialog kept one key for its whole life, so a second payment recorded without leaving the page was sent as a replay
 * of the first.
 */
export interface CollectAttempt {
  key: string;
  clientId: string;
  recordedAt: string;
  signature: string;
}

export function attemptFor(prev: CollectAttempt | null, body: object, now: Date = new Date(), uuid: () => string = () => crypto.randomUUID()): CollectAttempt {
  const signature = JSON.stringify(body);
  if (prev && prev.signature === signature) return prev;
  return { key: uuid(), clientId: uuid(), recordedAt: now.toISOString(), signature };
}
