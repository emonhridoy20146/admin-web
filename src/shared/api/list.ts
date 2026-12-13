/** Reads a list answer that is either a plain array or an `{ items: [...] }` envelope. Anything else is an empty list. */
export function listOrItems<T>(data: unknown): T[] {
  if (Array.isArray(data)) return data as T[];
  const items = (data as { items?: unknown } | null | undefined)?.items;
  return Array.isArray(items) ? (items as T[]) : [];
}

/**
 * Reads every page of a cursor list. The panel's staff lists asked for the first 100 users and ignored `nextCursor`,
 * so with more than 100 (for example "All branches") people were missing from attendance, payroll totals and pickers
 * with no hint (study 2026-12-12). `maxPages` is a guard against a server that never ends its cursor.
 */
export async function collectPages<T>(fetchPage: (cursor: string | undefined) => Promise<{ items?: T[] | null; nextCursor?: string | null }>, maxPages = 50): Promise<T[]> {
  const out: T[] = [];
  let cursor: string | undefined;
  for (let i = 0; i < maxPages; i++) {
    const page = await fetchPage(cursor);
    out.push(...(page.items ?? []));
    if (!page.nextCursor || page.nextCursor === cursor) break;
    cursor = page.nextCursor;
  }
  return out;
}
