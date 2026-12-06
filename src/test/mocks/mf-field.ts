/**
 * Mock Ashar Alo field work (promises, visits, pin approvals, leave) for the browser mock and e2e. Shapes follow
 * field-api 1.73.0 (`docs/openapi.yaml`): names of member, staff and branch on every row, counts per status, chains.
 * Fictional people and amounts only. State lives in memory: a decision made in a test is seen by the next request.
 */
import { http, HttpResponse, delay } from 'msw';
import { BRANCHES, CUSTOMERS, USERS } from './mf';

const BASE = '/api/v1/mf';
const problem = (status: number, code: string, title: string, extra: Record<string, unknown> = {}) => HttpResponse.json({ code, status, title, ...extra }, { status });
const today = new Date().toISOString().slice(0, 10);
const addDays = (d: string, n: number) => new Date(new Date(`${d}T00:00:00Z`).getTime() + n * 86400_000).toISOString().slice(0, 10);
const diffDays = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86400_000);
const STAFF = USERS.filter((u) => u.role === 'mf_field_staff');
const uref = (u: (typeof USERS)[number]) => ({ id: u.id, name: u.name, employeeCode: u.employeeCode });
const ME = USERS[0]!;
const q = (r: Request) => new URL(r.url).searchParams;
const cursorPage = <T,>(items: T[], p: URLSearchParams, def = 25) => {
  const limit = Math.min(100, Number(p.get('limit') ?? def) || def);
  const off = Number(p.get('cursor') ?? 0) || 0;
  return { items: items.slice(off, off + limit), nextCursor: off + limit < items.length ? String(off + limit) : null };
};

// ---- promises -------------------------------------------------------------------------------------------------------
type St = 'open' | 'kept' | 'partially_kept' | 'broken' | 'resolved' | 'cancelled' | 'superseded';
interface P {
  id: string; clientId: string; customerId: string; loanId: string; branchId: string; userId: string; promisedDate: string; promisedAmountPoisha: number; paidTowardPoisha: number;
  status: St; attempt: number; followUpOf?: string; followUpId?: string | null; chainRootId: string; note?: string; createdAt: string; closedAt?: string | null;
  cancelReason?: string; reasonCode?: string; cancelledBy?: string; resolveNote?: string; resolvedBy?: string; resolvedAt?: string; resolvedFrom?: string;
}
let seq = 100;
const PROMISES: P[] = [];
const mk = (i: number, status: St, dayOffset: number, o: Partial<P> = {}): P => {
  const c = CUSTOMERS[(i * 5 + 2) % CUSTOMERS.length]!;
  const staff = STAFF.find((s) => s.branchIds[0] === c.branch.id) ?? STAFF[0]!;
  const amount = [1500, 2000, 3000, 5000, 8000][i % 5]! * 100;
  const promisedDate = addDays(today, dayOffset);
  const paid = status === 'kept' ? amount : status === 'partially_kept' ? Math.round(amount * 0.4) : status === 'resolved' ? 0 : 0;
  seq += 1;
  const p: P = {
    id: `pr-${seq}`, clientId: `pcl-${seq}`, customerId: c.id, loanId: `l-${c.id}`, branchId: c.branch.id, userId: staff.id, promisedDate, promisedAmountPoisha: amount, paidTowardPoisha: paid, status, attempt: 1, followUpId: null,
    chainRootId: `pr-${seq}`, createdAt: `${addDays(promisedDate, -3)}T05:20:00.000Z`, closedAt: ['open'].includes(status) ? null : `${addDays(promisedDate, 1)}T18:30:00.000Z`, ...o,
  };
  PROMISES.push(p);
  return p;
};
// open: today, this week, later and one past its date
[0, 0, 0, 1, 2, 4, 6, 12].forEach((d, i) => mk(i, 'open', d, i === 7 ? { note: 'বাজারে বিক্রি হলে দেবেন বলেছেন' } : {}));
// kept and partly kept
[-2, -4, -5, -9, -14, -20].forEach((d, i) => mk(i + 10, 'kept', d));
[-3, -8, -11].forEach((d, i) => mk(i + 20, 'partially_kept', d));
// broken: some without any follow-up, one with a chain of three
[-1, -2, -3, -6, -10, -16, -25].forEach((d, i) => mk(i + 30, 'broken', d, i === 1 ? { note: 'ফোন বন্ধ ছিল' } : {}));
{
  const a = mk(41, 'broken', -18);
  const b = mk(41, 'broken', -10, { customerId: a.customerId, loanId: a.loanId, branchId: a.branchId, userId: a.userId, followUpOf: a.id, attempt: 2, chainRootId: a.id });
  const c = mk(41, 'partially_kept', -4, { customerId: a.customerId, loanId: a.loanId, branchId: a.branchId, userId: a.userId, followUpOf: b.id, attempt: 3, chainRootId: a.id, paidTowardPoisha: 90000 });
  a.followUpId = b.id; b.followUpId = c.id;
  const d = mk(41, 'open', 3, { customerId: a.customerId, loanId: a.loanId, branchId: a.branchId, userId: a.userId, followUpOf: c.id, attempt: 4, chainRootId: a.id });
  c.followUpId = d.id;
}
mk(50, 'resolved', -7, { resolvedFrom: 'broken', resolvedBy: 'u-bm1', resolvedAt: `${addDays(today, -5)}T08:00:00.000Z`, reasonCode: 'paid_outside_app', resolveNote: 'অফিসে এসে টাকা দিয়েছেন' });
mk(51, 'cancelled', -6, { cancelReason: 'সদস্য তারিখ বদলাতে বলেছেন', reasonCode: 'customer_asked', cancelledBy: 'u-bm1' });
mk(52, 'superseded', -4);

const person = (id?: string) => { const u = USERS.find((x) => x.id === id); return u ? uref(u) : undefined; };
const dto = (p: P) => {
  const c = CUSTOMERS.find((x) => x.id === p.customerId)!;
  const b = BRANCHES.find((x) => x.id === p.branchId)!;
  const live = ['open', 'broken', 'partially_kept'].includes(p.status);
  const end = live ? today : (p.closedAt ?? today).slice(0, 10);
  return {
    id: p.id, clientId: p.clientId, customerId: p.customerId, loanId: p.loanId, branchId: p.branchId, customer: { id: c.id, name: c.name, code: c.code }, branch: { id: b.id, code: b.code, name: b.name },
    createdBy: person(p.userId), promisedDate: p.promisedDate, promisedAmountPoisha: p.promisedAmountPoisha, status: p.status, paidTowardPoisha: p.paidTowardPoisha,
    shortfallPoisha: live ? Math.max(0, p.promisedAmountPoisha - p.paidTowardPoisha) : 0, daysLate: p.status === 'cancelled' || p.status === 'superseded' ? 0 : Math.max(0, diffDays(p.promisedDate, end)),
    attempt: p.attempt, ...(p.followUpOf ? { followUpOf: p.followUpOf } : {}), followUpId: p.followUpId ?? null, chainRootId: p.chainRootId, ...(p.note ? { note: p.note } : {}), createdAt: p.createdAt, closedAt: p.closedAt ?? null,
    ...(p.cancelReason ? { cancelReason: p.cancelReason } : {}), ...(p.reasonCode ? { reasonCode: p.reasonCode } : {}), ...(p.cancelledBy ? { cancelledBy: person(p.cancelledBy) } : {}),
    ...(p.resolveNote ? { resolveNote: p.resolveNote } : {}), ...(p.resolvedBy ? { resolvedBy: person(p.resolvedBy), resolvedAt: p.resolvedAt ?? null, resolvedFrom: p.resolvedFrom ?? null } : {}),
  };
};
const matchBase = (p: P, s: URLSearchParams) => {
  if (s.get('from') && p.promisedDate < s.get('from')!) return false;
  if (s.get('to') && p.promisedDate > s.get('to')!) return false;
  if (s.get('branchId') && p.branchId !== s.get('branchId')) return false;
  if (s.get('userId') && p.userId !== s.get('userId')) return false;
  if (s.get('customerId') && p.customerId !== s.get('customerId')) return false;
  const text = (s.get('q') ?? '').trim().toLowerCase();
  if (text) { const c = CUSTOMERS.find((x) => x.id === p.customerId)!; if (!`${c.name.bn} ${c.name.en} ${c.code}`.toLowerCase().includes(text)) return false; }
  return true;
};

// ---- visits ---------------------------------------------------------------------------------------------------------
const OUTCOMES = ['paid', 'paid', 'paid', 'promised', 'promised', 'not_home', 'not_home', 'refused', 'partial_paid', 'shifted_address', 'guarantor_contacted', 'other'];
const NOTES = ['কিস্তির টাকা দিয়েছেন', 'আগামী সপ্তাহে দেবেন বলেছেন', 'বাড়িতে তালা', '', 'স্বামী অসুস্থ, সময় চেয়েছেন', '', 'বাজারে ছিলেন', ''];
interface V { id: string; customerId: string; userId: string; branchId: string; checkInAt: string; checkOutAt?: string; outcome: string; note?: string; geo: { lat: number; lng: number; accuracyM: number; mock: boolean }; distanceToPinM?: number; flags: string[]; photos: { mediaId: string }[] }
const VISITS: V[] = Array.from({ length: 96 }, (_, i) => {
  const c = CUSTOMERS[(i * 3) % CUSTOMERS.length]!;
  const staff = STAFF.find((s) => s.branchIds[0] === c.branch.id) ?? STAFF[i % STAFF.length]!;
  const day = addDays(today, -Math.floor(i / 14));
  const min = 40 + ((i * 17) % 330);
  const at = new Date(new Date(`${day}T00:00:00Z`).getTime() + (3 * 60 + min) * 60_000).toISOString();
  const far = i % 11 === 4;
  const noLoc = i % 13 === 6;
  const d = far ? 520 + (i % 5) * 140 : 12 + (i * 7) % 90;
  return {
    id: `vis-${i + 1}`, customerId: c.id, userId: staff.id, branchId: c.branch.id, checkInAt: at, checkOutAt: i % 4 === 0 ? undefined : new Date(Date.parse(at) + (6 + (i % 9)) * 60_000).toISOString(),
    outcome: OUTCOMES[i % OUTCOMES.length]!, note: NOTES[i % NOTES.length] || undefined,
    geo: noLoc ? { lat: 0, lng: 0, accuracyM: 0, mock: false } : { lat: c.point.lat + (far ? 0.006 : 0.0002), lng: c.point.lng, accuracyM: 12, mock: false },
    ...(noLoc ? {} : { distanceToPinM: d }), flags: noLoc ? ['no_location'] : far ? ['far_from_pin'] : i % 29 === 3 ? ['mock_location'] : [], photos: i % 3 === 0 ? [{ mediaId: `m-${i}` }] : [],
  };
});
const visitDto = (v: V) => {
  const c = CUSTOMERS.find((x) => x.id === v.customerId)!;
  const b = BRANCHES.find((x) => x.id === v.branchId)!;
  const u = USERS.find((x) => x.id === v.userId)!;
  return { id: v.id, clientId: `vcl-${v.id}`, customerId: v.customerId, customer: { id: c.id, name: c.name, code: c.code }, branch: { id: b.id, code: b.code, name: b.name }, user: uref(u), checkInAt: v.checkInAt, ...(v.checkOutAt ? { checkOutAt: v.checkOutAt } : {}), outcome: v.outcome, ...(v.note ? { note: v.note } : {}), geo: { ...v.geo, at: v.checkInAt }, ...(v.distanceToPinM != null ? { distanceToPinM: v.distanceToPinM } : {}), flags: v.flags, photos: v.photos };
};
const visitBase = (v: V, s: URLSearchParams) => {
  const day = v.checkInAt.slice(0, 10);
  if (s.get('from') && day < s.get('from')!) return false;
  if (s.get('to') && day > s.get('to')!) return false;
  if (s.get('branchId') && v.branchId !== s.get('branchId')) return false;
  if (s.get('userId') && v.userId !== s.get('userId')) return false;
  if (s.get('flag') && !v.flags.includes(s.get('flag')!)) return false;
  return true;
};

// ---- pin proposals --------------------------------------------------------------------------------------------------
interface Pin { id: string; customerId: string; branchId: string; status: 'pending' | 'approved' | 'rejected' | 'superseded'; method: 'gps' | 'map'; point: { lat: number; lng: number }; currentPoint: { lat: number; lng: number } | null; accuracyM?: number; mock?: boolean; proposedBy: string; createdAt: string; decidedBy?: string; decidedAt?: string; reason?: string }
const PINS: Pin[] = Array.from({ length: 11 }, (_, i) => {
  const c = CUSTOMERS[(i * 7 + 1) % CUSTOMERS.length]!;
  const staff = STAFF.find((s) => s.branchIds[0] === c.branch.id) ?? STAFF[0]!;
  const metres = [38, 120, 260, 640, 85, 1400, 210, 55, 900, 30, 410][i]!;
  const dLat = metres / 111_000;
  const status: Pin['status'] = i < 6 ? 'pending' : i < 8 ? 'approved' : i < 10 ? 'rejected' : 'superseded';
  return {
    id: `pin-${i + 1}`, customerId: c.id, branchId: c.branch.id, status, method: i % 3 === 1 ? 'map' : 'gps', currentPoint: i === 4 ? null : c.point, point: { lat: c.point.lat + dLat, lng: c.point.lng + dLat * 0.4 },
    accuracyM: i % 3 === 1 ? undefined : [8, 14, 22, 61, 9][i % 5], mock: i === 3, proposedBy: staff.id, createdAt: new Date(Date.now() - (i * 5 + 1) * 3_600_000).toISOString(),
    ...(status === 'approved' || status === 'rejected' ? { decidedBy: 'u-bm1', decidedAt: new Date(Date.now() - 20 * 3_600_000).toISOString() } : {}), ...(status === 'rejected' ? { reason: 'পিন ঘরের কাছে নয়, আবার তুলুন' } : {}),
  };
});
const pinDto = (p: Pin) => {
  const c = CUSTOMERS.find((x) => x.id === p.customerId)!;
  const b = BRANCHES.find((x) => x.id === p.branchId)!;
  const R = 111_000;
  const dist = p.currentPoint ? Math.round(Math.hypot((p.point.lat - p.currentPoint.lat) * R, (p.point.lng - p.currentPoint.lng) * R * Math.cos((p.point.lat * Math.PI) / 180))) : undefined;
  return { id: p.id, customerId: p.customerId, customer: { id: c.id, name: c.name, code: c.code, village: 'চরকাজল' }, branch: { id: b.id, code: b.code, name: b.name }, status: p.status, method: p.method, point: p.point, currentPoint: p.currentPoint, ...(dist != null ? { distanceM: dist } : {}), ...(p.accuracyM != null ? { accuracyM: p.accuracyM } : {}), mock: !!p.mock, proposedBy: person(p.proposedBy), createdAt: p.createdAt, ...(p.decidedBy ? { decidedBy: person(p.decidedBy), decidedAt: p.decidedAt } : {}), ...(p.reason ? { reason: p.reason } : {}) };
};

// ---- leave ----------------------------------------------------------------------------------------------------------
interface L { id: string; userId: string; branchId: string; from: string; to: string; status: 'pending' | 'approved' | 'rejected' | 'cancelled'; reason?: string; createdAt: string; decidedAt?: string; decisionReason?: string }
const LEAVES: L[] = Array.from({ length: 12 }, (_, i) => {
  const u = STAFF[i % STAFF.length]!;
  const from = addDays(today, [2, 5, -1, 9, -6, 14, 1, -12, 20, 3, -3, 7][i]!);
  const days = [1, 3, 2, 1, 4, 2, 1, 2, 5, 1, 2, 3][i]!;
  const status: L['status'] = i < 5 ? 'pending' : i < 8 ? 'approved' : i < 10 ? 'rejected' : i === 10 ? 'cancelled' : 'approved';
  return {
    id: `lv-${i + 1}`, userId: u.id, branchId: u.branchIds[0]!, from, to: addDays(from, days - 1), status, reason: ['পারিবারিক অনুষ্ঠান', 'অসুস্থ', 'গ্রামের বাড়ি যেতে হবে', '', 'সন্তানের পরীক্ষা'][i % 5] || undefined,
    createdAt: new Date(Date.now() - (i + 1) * 86_400_000).toISOString(), ...(status === 'approved' || status === 'rejected' ? { decidedAt: new Date(Date.now() - i * 40_000_000).toISOString() } : {}), ...(status === 'rejected' ? { decisionReason: 'ওই সময়ে কর্মী কম থাকবে' } : {}),
  };
});
const leaveDto = (l: L) => {
  const u = USERS.find((x) => x.id === l.userId)!;
  const b = BRANCHES.find((x) => x.id === l.branchId)!;
  const year = today.slice(0, 4);
  const used = LEAVES.filter((x) => x.userId === l.userId && x.status === 'approved' && x.from.startsWith(year)).reduce((s, x) => s + diffDays(x.from, x.to) + 1, 0);
  return { id: l.id, userId: l.userId, from: l.from, to: l.to, status: l.status, ...(l.reason ? { reason: l.reason } : {}), days: diffDays(l.from, l.to) + 1, user: uref(u), branch: { id: b.id, code: b.code }, approvedDaysThisYear: used, createdAt: l.createdAt, ...(l.decidedAt ? { decidedAt: l.decidedAt } : {}), ...(l.decisionReason ? { decisionReason: l.decisionReason } : {}) };
};

export const mfFieldHandlers = [
  // promises: summary and list answer for the same filters; the summary ignores `status`
  http.get(`${BASE}/promises/summary`, async ({ request }) => {
    await delay(60);
    const s = q(request);
    const base = PROMISES.filter((p) => matchBase(p, s));
    const counts = Object.fromEntries((['open', 'kept', 'partially_kept', 'broken', 'resolved', 'cancelled', 'superseded'] as St[]).map((st) => [st, base.filter((p) => p.status === st).length]));
    const judged = base.filter((p) => ['kept', 'partially_kept', 'broken'].includes(p.status));
    const wide = PROMISES.filter((p) => matchBase(p, new URLSearchParams([...s.entries()].filter(([k]) => k !== 'from' && k !== 'to'))));
    return HttpResponse.json({
      counts, total: base.length, openToday: wide.filter((p) => p.status === 'open' && p.promisedDate === today).length, dueThisWeek: wide.filter((p) => p.status === 'open' && p.promisedDate >= today && p.promisedDate <= addDays(today, 6)).length,
      noFollowUp: base.filter((p) => ['broken', 'partially_kept'].includes(p.status) && !p.followUpId).length,
      keptRatePct: judged.length ? Math.round((base.filter((p) => p.status === 'kept').length / judged.length) * 1000) / 10 : null,
      judgedPromisedPoisha: judged.reduce((a, p) => a + p.promisedAmountPoisha, 0), judgedCollectedPoisha: judged.reduce((a, p) => a + p.paidTowardPoisha, 0),
    });
  }),
  http.get(`${BASE}/promises/:id`, ({ params }) => {
    const p = PROMISES.find((x) => x.id === params.id);
    if (!p) return; // not one of these: the member page's own mock answers
    const chain = PROMISES.filter((x) => x.chainRootId === p.chainRootId).sort((a, b) => a.attempt - b.attempt);
    return HttpResponse.json({ ...dto(p), chain: chain.map(dto) });
  }),
  http.get(`${BASE}/promises`, async ({ request }) => {
    if (new URL(request.url).searchParams.has('customerId')) return; // the member page's own mock answers
    await delay(80);
    const s = q(request);
    let rows = PROMISES.filter((p) => matchBase(p, s));
    const st = s.get('status');
    if (st) rows = rows.filter((p) => st.split(',').includes(p.status));
    if (s.get('noFollowUp') === 'true' || s.get('withoutFollowUp') === 'true') rows = rows.filter((p) => ['broken', 'partially_kept'].includes(p.status) && !p.followUpId);
    rows = rows.slice().sort((a, b) => (a.promisedDate === b.promisedDate ? b.id.localeCompare(a.id) : b.promisedDate.localeCompare(a.promisedDate)));
    const page = cursorPage(rows, s);
    return HttpResponse.json({ items: page.items.map(dto), nextCursor: page.nextCursor });
  }),
  http.post(`${BASE}/promises/:id/cancel`, async ({ params, request }) => {
    const p = PROMISES.find((x) => x.id === params.id);
    if (!p) return problem(404, 'NOT_FOUND', 'Promise not found');
    if (p.status !== 'open') return problem(422, 'BUSINESS_RULE', 'Only an open promise can be cancelled', { reason: 'NOT_OPEN' });
    const b = (await request.json()) as { reason?: string; reasonCode?: string };
    Object.assign(p, { status: 'cancelled', cancelReason: b.reason, reasonCode: b.reasonCode, cancelledBy: ME.id, closedAt: new Date().toISOString() });
    if (p.followUpOf) { const parent = PROMISES.find((x) => x.id === p.followUpOf); if (parent && parent.followUpId === p.id) parent.followUpId = null; }
    return HttpResponse.json(dto(p));
  }),
  http.post(`${BASE}/promises/:id/resolve`, async ({ params, request }) => {
    const p = PROMISES.find((x) => x.id === params.id);
    if (!p) return problem(404, 'NOT_FOUND', 'Promise not found');
    if (!['open', 'broken', 'partially_kept'].includes(p.status)) return problem(422, 'BUSINESS_RULE', 'This promise cannot be resolved', { reason: 'NOT_RESOLVABLE' });
    const b = (await request.json()) as { note: string; reasonCode?: string };
    Object.assign(p, { resolvedFrom: p.status, status: 'resolved', resolveNote: b.note, reasonCode: b.reasonCode, resolvedBy: ME.id, resolvedAt: new Date().toISOString(), closedAt: new Date().toISOString() });
    return HttpResponse.json(dto(p));
  }),
  http.post(`${BASE}/promises`, async ({ request }) => {
    const b = (await request.json()) as { clientId: string; customerId: string; loanId: string; followUpOf?: string; promisedDate: string; promisedAmountPoisha: number; note?: string };
    const dup = PROMISES.find((x) => x.clientId === b.clientId);
    if (dup) return HttpResponse.json(dto(dup));
    const parent = b.followUpOf ? PROMISES.find((x) => x.id === b.followUpOf) : undefined;
    if (b.followUpOf && (!parent || !['broken', 'partially_kept'].includes(parent.status))) return problem(422, 'BUSINESS_RULE', 'Only a broken promise can be followed up', { reason: 'PROMISE_FOLLOW_UP_INVALID' });
    const c = CUSTOMERS.find((x) => x.id === b.customerId);
    if (!c) return problem(404, 'NOT_FOUND', 'Member not found');
    seq += 1;
    const p: P = { id: `pr-${seq}`, clientId: b.clientId, customerId: b.customerId, loanId: b.loanId || `l-${c.id}`, branchId: c.branch.id, userId: ME.id, promisedDate: b.promisedDate, promisedAmountPoisha: b.promisedAmountPoisha, paidTowardPoisha: 0, status: 'open', attempt: (parent?.attempt ?? 0) + 1, followUpOf: parent?.id, followUpId: null, chainRootId: parent?.chainRootId ?? `pr-${seq}`, note: b.note, createdAt: new Date().toISOString(), closedAt: null };
    PROMISES.push(p);
    if (parent) parent.followUpId = p.id;
    return HttpResponse.json(dto(p), { status: 201 });
  }),

  // visits
  http.get(`${BASE}/visits/summary`, async ({ request }) => {
    await delay(60);
    const rows = VISITS.filter((v) => visitBase(v, q(request)));
    const byOutcome: Record<string, number> = {};
    for (const v of rows) byOutcome[v.outcome] = (byOutcome[v.outcome] ?? 0) + 1;
    return HttpResponse.json({ total: rows.length, byOutcome, staff: new Set(rows.map((v) => v.userId)).size, members: new Set(rows.map((v) => v.customerId)).size, flagged: rows.filter((v) => v.flags.length).length, farFromPin: rows.filter((v) => v.flags.includes('far_from_pin')).length, noLocation: rows.filter((v) => v.flags.includes('no_location')).length });
  }),
  http.get(`${BASE}/visits`, async ({ request }) => {
    await delay(80);
    const s = q(request);
    let rows = VISITS.filter((v) => visitBase(v, s));
    if (s.get('outcome')) rows = rows.filter((v) => s.get('outcome')!.split(',').includes(v.outcome));
    rows = rows.slice().sort((a, b) => b.checkInAt.localeCompare(a.checkInAt));
    const page = cursorPage(rows, s);
    return HttpResponse.json({ items: page.items.map(visitDto), nextCursor: page.nextCursor });
  }),

  // pin approvals
  http.get(`${BASE}/pin-proposals`, async ({ request }) => {
    if ([...new URL(request.url).searchParams.keys()].length === 0) return; // the member page (no filters): its own mock answers
    await delay(80);
    const s = q(request);
    const scoped = PINS.filter((p) => (!s.get('branchId') || p.branchId === s.get('branchId')) && (!s.get('userId') || p.proposedBy === s.get('userId')));
    const counts = Object.fromEntries((['pending', 'approved', 'rejected', 'superseded'] as const).map((st) => [st, scoped.filter((p) => p.status === st).length]));
    const rows = scoped.filter((p) => !s.get('status') || p.status === s.get('status')).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return HttpResponse.json({ items: rows.map(pinDto), counts });
  }),
  http.post(`${BASE}/pin-proposals/:id/decision`, async ({ params, request }) => {
    const p = PINS.find((x) => x.id === params.id);
    if (!p) return; // a proposal of the member page's own mock
    if (p.status !== 'pending') return problem(422, 'BUSINESS_RULE', 'Already decided', { reason: 'NOT_PENDING' });
    const b = (await request.json()) as { decision: 'approve' | 'reject'; reason?: string };
    if (b.decision === 'reject' && (b.reason ?? '').trim().length < 5) return problem(400, 'VALIDATION_FAILED', 'Reason too short');
    Object.assign(p, { status: b.decision === 'approve' ? 'approved' : 'rejected', decidedBy: ME.id, decidedAt: new Date().toISOString(), reason: b.reason });
    return HttpResponse.json(pinDto(p));
  }),

  // leave
  http.get(`${BASE}/leave-requests`, async ({ request }) => {
    await delay(80);
    const s = q(request);
    const scoped = LEAVES.filter((l) => (!s.get('branchId') || l.branchId === s.get('branchId')) && (!s.get('userId') || l.userId === s.get('userId')) && (!s.get('from') || l.to >= s.get('from')!) && (!s.get('to') || l.from <= s.get('to')!));
    const counts = Object.fromEntries((['pending', 'approved', 'rejected', 'cancelled'] as const).map((st) => [st, scoped.filter((l) => l.status === st).length]));
    const rows = scoped.filter((l) => !s.get('status') || l.status === s.get('status')).sort((a, b) => b.from.localeCompare(a.from));
    return HttpResponse.json({ items: rows.map(leaveDto), counts });
  }),
  http.post(`${BASE}/leave-requests/:id/decision`, async ({ params, request }) => {
    const l = LEAVES.find((x) => x.id === params.id);
    if (!l) return problem(404, 'NOT_FOUND', 'Leave request not found');
    if (l.status !== 'pending') return problem(422, 'BUSINESS_RULE', 'Already decided', { reason: 'NOT_PENDING' });
    const b = (await request.json()) as { decision: 'approve' | 'reject'; reason?: string };
    Object.assign(l, { status: b.decision === 'approve' ? 'approved' : 'rejected', decidedAt: new Date().toISOString(), decisionReason: b.reason });
    return HttpResponse.json(leaveDto(l));
  }),
];
