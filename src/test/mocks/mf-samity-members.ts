/**
 * Mock of the samity of a member (contract 1.77.0): `GET /mf/samities` (active / branch / q), the samity of every member
 * (`samityId` + `samity` on list items and detail), the `samityId` filter and the code in `q` of the member list,
 * `samityId` on create and patch, and the rules the server gives them (a samity of another branch → 400, "required" setting → 400).
 * The data is the same as the samity page's mock (ids `sm-1`…`sm-8`) so the two agree when both are on. The member handlers in
 * `./mf` call the helpers below; only function bodies touch `./mf` (the two files import each other), never top-level code.
 */
import { http, HttpResponse } from 'msw';
import { BRANCHES, CUSTOMERS, USERS } from './mf';

const BASE = '/api/v1/mf';
const problem = (status: number, code: string, title: string) => HttpResponse.json({ code, status, title }, { status });

interface Samity { id: string; branchId: string; code: string; name: { bn: string; en: string }; active: boolean; memberCount: number }
const mk = (n: number, branchId: string, code: string, bn: string, en: string, memberCount: number, active = true): Samity => ({ id: `sm-${n}`, branchId, code, name: { bn, en }, active, memberCount });
export const MEMBER_SAMITIES: Samity[] = [
  mk(1, 'b1', 'GLC-01', 'গলাচিপা বাজার সমিতি', 'Galachipa Bazar', 38),
  mk(2, 'b1', 'GLC-02', 'চরকাজল মহিলা সমিতি', 'Charkajal Women', 27),
  mk(3, 'b1', 'GLC-03', 'পুরাতন বন্দর সমিতি', 'Old Bandar', 11, false),
  mk(4, 'b2', 'DMK-01', 'দুমকি সদর সমিতি', 'Dumki Sadar', 42),
  mk(5, 'b2', 'DMK-02', 'আঙ্গারিয়া সমিতি', 'Angaria', 19),
  mk(6, 'b3', 'BFL-01', 'বাউফল পশ্চিম সমিতি', 'Bauphal West', 33),
  mk(7, 'b3', 'BFL-02', 'কালাইয়া সমিতি', 'Kalaiya', 24),
  mk(8, 'b3', 'BFL-03', 'নাজিরপুর সমিতি', 'Nazirpur', 6, false),
];

/** Seed by position inside the branch: of every four members, one has no samity; the first two samities of b1 and b2 share the rest. */
const SEED_PATTERN: Record<string, (string | null)[]> = { b1: ['sm-1', 'sm-2', 'sm-1', null], b2: ['sm-4', 'sm-5', null, 'sm-4'], b3: ['sm-6', null, 'sm-7', 'sm-6'] };
const OF = new Map<string, string | null>();
let seeded = false;
function seed() {
  if (seeded) return;
  seeded = true;
  const count: Record<string, number> = {};
  for (const c of [...CUSTOMERS].sort((a, b) => Number(a.id.slice(2)) - Number(b.id.slice(2)))) { // in id order, so a member added later never moves the others
    const k = count[c.branch.id] ?? 0;
    count[c.branch.id] = k + 1;
    OF.set(c.id, SEED_PATTERN[c.branch.id]?.[k % 4] ?? null);
  }
}
const byId = (id: string | null | undefined) => MEMBER_SAMITIES.find((s) => s.id === id) ?? null;
const ref = (s: Samity) => ({ id: s.id, code: s.code, name: s.name });

/** `{samityId, samity}` of a member: spread into the list item and the detail. */
export function samityFields(customerId: string) {
  seed();
  const s = byId(OF.get(customerId));
  return { samityId: s?.id ?? null, samity: s ? ref(s) : null };
}
/** `samityId=a,b,none` of the member list. */
export function samityMatches(customerId: string, param: string | null): boolean {
  if (!param) return true;
  seed();
  const want = param.split(',').filter(Boolean);
  const cur = OF.get(customerId) ?? null;
  return want.some((w) => (w === 'none' ? cur === null : w === cur));
}
/** The text of `q` also finds the samity code. */
export function samityCodeHas(customerId: string, needle: string): boolean {
  seed();
  return (byId(OF.get(customerId))?.code ?? '').toLowerCase().includes(needle);
}

/** `mf.customers.samityRequired`, read from the mock settings by the caller (a function, so this file never touches `./mf` at load). */
export function samityProblem(branchId: string, samityId: string | null | undefined, required: boolean): Response | null {
  const active = MEMBER_SAMITIES.filter((s) => s.branchId === branchId && s.active);
  if (samityId) {
    const s = byId(samityId);
    if (!s) return problem(400, 'SAMITY_NOT_FOUND', 'Samity not found');
    if (s.branchId !== branchId) return problem(400, 'SAMITY_NOT_IN_BRANCH', 'The samity belongs to another branch');
    if (!s.active) return problem(400, 'SAMITY_INACTIVE', 'The samity is not active');
    return null;
  }
  return required && active.length ? problem(400, 'SAMITY_REQUIRED', 'This branch needs a samity for every member') : null;
}
export const setMemberSamity = (customerId: string, samityId: string | null) => { seed(); OF.set(customerId, samityId); };

/** Audit rows of the samity changes made in this session (newest first), merged into the member's history by `./mf`. */
const CHANGES: { customerId: string; at: string; before: string | null; after: string | null }[] = [];
export const recordSamityChange = (customerId: string, before: string | null, after: string | null) => { CHANGES.unshift({ customerId, at: new Date().toISOString(), before, after }); };
export const samityHistoryOf = (customerId: string) => CHANGES.filter((x) => x.customerId === customerId).map((x, i) => ({ id: `h-${customerId}-sm-${i}`, at: x.at, actor: { id: 'u-sa' }, action: 'field.samityId', before: x.before, after: x.after }));

export const memberSamityHandlers = [
  http.get(`${BASE}/samities`, ({ request }) => {
    const q = new URL(request.url).searchParams;
    let rows = MEMBER_SAMITIES.slice();
    if (q.get('branchId')) rows = rows.filter((s) => s.branchId === q.get('branchId'));
    if (q.get('active')) rows = rows.filter((s) => s.active === (q.get('active') === 'true'));
    if (q.get('q')) { const n = q.get('q')!.toLowerCase(); rows = rows.filter((s) => `${s.code} ${s.name.bn} ${s.name.en}`.toLowerCase().includes(n)); }
    seed();
    const items = rows.map((s) => {
      const b = BRANCHES.find((x) => x.id === s.branchId)!;
      return { ...s, branch: { id: b.id, code: b.code, name: b.name }, memberCount: CUSTOMERS.filter((c) => OF.get(c.id) === s.id).length, userCount: USERS.filter((u) => u.active && u.branchIds.includes(s.branchId)).length };
    });
    return HttpResponse.json({ items, nextCursor: null });
  }),
];
