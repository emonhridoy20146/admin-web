/**
 * Mock `/api/v1/mf/samities` (clusters under a branch) and the `samityIds` of Ashar Alo staff. Shapes follow the field-api
 * contract being built: item `{id, branchId, branch, code, name, note?, active, memberCount, userCount, version, createdAt}`;
 * duplicate code in a branch → 409 `SAMITY_CODE_TAKEN`; a staff member's samities must sit under one of their branches (400).
 * Only function bodies touch `./mf` (the two files import each other), never top-level code.
 */
import { http, HttpResponse, delay } from 'msw';
import { BRANCHES, USERS } from './mf';

const BASE = '/api/v1/mf';
const problem = (status: number, code: string, title: string) => HttpResponse.json({ code, status, title }, { status });
const CODE_RE = /^[A-Z0-9-]{2,12}$/;

interface Samity { id: string; branchId: string; code: string; name: { bn: string; en?: string }; note?: string; active: boolean; memberCount: number; version: number; createdAt: string }
const mk = (n: number, branchId: string, code: string, bn: string, en: string, memberCount: number, active = true, note?: string): Samity => ({ id: `sm-${n}`, branchId, code, name: { bn, en }, ...(note ? { note } : {}), active, memberCount, version: 1, createdAt: `2026-0${1 + (n % 9)}-1${n}T04:00:00.000Z` });

export const SAMITIES: Samity[] = [
  mk(1, 'b1', 'GLC-01', 'গলাচিপা বাজার সমিতি', 'Galachipa Bazar', 38, true, 'প্রতি মঙ্গলবার সভা'),
  mk(2, 'b1', 'GLC-02', 'চরকাজল মহিলা সমিতি', 'Charkajal Women', 27),
  mk(3, 'b1', 'GLC-03', 'পুরাতন বন্দর সমিতি', 'Old Bandar', 11, false),
  mk(4, 'b2', 'DMK-01', 'দুমকি সদর সমিতি', 'Dumki Sadar', 42),
  mk(5, 'b2', 'DMK-02', 'আঙ্গারিয়া সমিতি', 'Angaria', 19),
  mk(6, 'b3', 'BFL-01', 'বাউফল পশ্চিম সমিতি', 'Bauphal West', 33),
  mk(7, 'b3', 'BFL-02', 'কালাইয়া সমিতি', 'Kalaiya', 24),
  mk(8, 'b3', 'BFL-03', 'নাজিরপুর সমিতি', 'Nazirpur', 6, false),
];

/** Who may see which samities (empty = all of their branches); the seed for staff that were never edited. */
const SEED_USER_SAMITIES: Record<string, string[]> = { 'u-bm1': ['sm-1', 'sm-2'], 'u-fs-1': ['sm-1'], 'u-fs-2': ['sm-4'], 'u-fs-4': ['sm-1', 'sm-2'] };

type U = (typeof USERS)[number] & { samityIds?: string[] };
export const samityIdsOf = (u: U): string[] => u.samityIds ?? SEED_USER_SAMITIES[u.id] ?? [];

const branchRef = (id: string) => {
  const b = BRANCHES.find((x) => x.id === id)!;
  return { id: b.id, code: b.code, name: b.name };
};
const userCount = (s: Samity) => USERS.filter((u) => u.active && (u as U).branchIds.includes(s.branchId) && ((samityIdsOf(u as U).length === 0 && u.role !== 'mf_super_admin') || samityIdsOf(u as U).includes(s.id))).length;
const view = (s: Samity) => ({ ...s, branch: branchRef(s.branchId), userCount: userCount(s) });

/** `GET /mf/users` item: with `samityIds` and the short `samities` list. */
export const withSamities = <T extends U>(u: T) => {
  const ids = samityIdsOf(u).filter((id) => SAMITIES.some((s) => s.id === id));
  return { ...u, samityIds: ids, samities: ids.map((id) => { const s = SAMITIES.find((x) => x.id === id)!; return { id: s.id, code: s.code, name: s.name, branchId: s.branchId }; }) };
};

/** null = ok; else a 400 response: every samity must sit under one of the user's branches. */
export function checkUserSamities(branchIds: string[] | undefined, samityIds: unknown): Response | null {
  if (samityIds === undefined) return null;
  if (!Array.isArray(samityIds) || samityIds.some((id) => typeof id !== 'string')) return problem(400, 'VALIDATION', 'samityIds must be a list of ids');
  for (const id of samityIds as string[]) {
    const s = SAMITIES.find((x) => x.id === id);
    if (!s || !(branchIds ?? []).includes(s.branchId)) return problem(400, 'SAMITY_NOT_IN_BRANCH', `Samity ${id} is not under one of the user's branches`);
  }
  return null;
}

/** After a branch is removed from a user their samities of that branch go too. */
export const pruneUserSamities = (u: U) => { if (u.samityIds || SEED_USER_SAMITIES[u.id]) u.samityIds = samityIdsOf(u).filter((id) => u.branchIds.includes(SAMITIES.find((s) => s.id === id)?.branchId ?? '')); };

export const samityHandlers = [
  http.get(`${BASE}/samities`, async ({ request }) => {
    await delay(60);
    const q = new URL(request.url).searchParams;
    let rows = SAMITIES.slice();
    if (q.get('branchId')) rows = rows.filter((s) => s.branchId === q.get('branchId'));
    if (q.get('active')) rows = rows.filter((s) => s.active === (q.get('active') === 'true'));
    if (q.get('q')) { const n = q.get('q')!.toLowerCase(); rows = rows.filter((s) => `${s.code} ${s.name.bn} ${s.name.en ?? ''}`.toLowerCase().includes(n)); }
    const limit = Number(q.get('limit') ?? 100) || 100;
    const from = Number(q.get('cursor') ?? 0) || 0;
    return HttpResponse.json({ items: rows.slice(from, from + limit).map(view), nextCursor: from + limit < rows.length ? String(from + limit) : null });
  }),
  http.post(`${BASE}/samities`, async ({ request }) => {
    const b = (await request.json()) as { branchId?: string; code?: string; name?: { bn?: string; en?: string }; note?: string };
    if (!b.branchId || !BRANCHES.some((x) => x.id === b.branchId)) return problem(400, 'VALIDATION', 'branchId is required');
    if (!b.code || !CODE_RE.test(b.code)) return problem(400, 'VALIDATION', 'code must be 2-12 capital letters, digits or hyphens');
    if (!b.name?.bn?.trim()) return problem(400, 'VALIDATION', 'name.bn is required');
    if (SAMITIES.some((s) => s.branchId === b.branchId && s.code === b.code)) return problem(409, 'SAMITY_CODE_TAKEN', 'This code is already used in the branch');
    const s: Samity = { id: `sm-${SAMITIES.length + 1}`, branchId: b.branchId, code: b.code, name: { bn: b.name.bn.trim(), ...(b.name.en ? { en: b.name.en } : {}) }, ...(b.note ? { note: b.note } : {}), active: true, memberCount: 0, version: 1, createdAt: '2026-12-05T04:00:00.000Z' };
    SAMITIES.push(s);
    return HttpResponse.json(view(s), { status: 201 });
  }),
  http.patch(`${BASE}/samities/:id`, async ({ request, params }) => {
    const s = SAMITIES.find((x) => x.id === params.id);
    if (!s) return problem(404, 'NOT_FOUND', 'Samity not found');
    const b = (await request.json()) as { name?: Samity['name']; note?: string | null; active?: boolean; code?: string; branchId?: string };
    if (b.code !== undefined || b.branchId !== undefined) return problem(400, 'VALIDATION', 'code and branchId cannot be changed');
    if (b.name) s.name = { bn: b.name.bn, ...(b.name.en ? { en: b.name.en } : {}) };
    if (b.note !== undefined) { if (b.note) s.note = b.note; else delete s.note; }
    if (b.active !== undefined) s.active = b.active;
    s.version += 1;
    return HttpResponse.json(view(s));
  }),
];
