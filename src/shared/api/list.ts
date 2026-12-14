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

/**
 * Contract 1.102.0: /devices, /handovers and /assignments answer a plain array, at most 500 (2000) rows a page; a page
 * that is not the last carries `X-Next-Cursor` (and `X-Truncated: true`). Without following it, a large list stopped at
 * the first page with no hint (audit 2026-12-13). Reads every page; a server older than 1.102.0 sends no header, so
 * it stops after the one answer it always gave. The browser can read the headers since field-api #171 (CORS expose).
 */
export async function collectHeaderPages<T>(fetchPage: (cursor: string | undefined) => Promise<{ data?: T[]; response: Response }>, maxPages = 50): Promise<T[]> {
  const out: T[] = [];
  let cursor: string | undefined;
  for (let i = 0; i < maxPages; i++) {
    const page = await fetchPage(cursor);
    out.push(...(page.data ?? []));
    const next = page.response.headers.get('X-Next-Cursor');
    if (!next || next === cursor) break;
    cursor = next;
  }
  return out;
}
