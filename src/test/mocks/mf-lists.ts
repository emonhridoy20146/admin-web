/**
 * Mock handlers for the Ashar Alo list pages: loans list (filters like field-api's), collection conflicts with receipt and
 * resolution, bulk assign. Kept apart from mf.ts so other pages' mock work does not collide. Fictional data only.
 * The cycle with mf.ts is fine: the data is only read inside the handlers, long after both modules are loaded.
 */
import { http, HttpResponse, delay } from 'msw';
import { COLLECTIONS, CUSTOMERS, STAFF, addDays, loanOf, today } from './mf';

const BASE = '/api/v1/mf';
const problem = (status: number, code: string, title: string, extra: Record<string, unknown> = {}) => HttpResponse.json({ code, status, title, ...extra }, { status });

/** A second, active loan for the members whose collections are in conflict, so "apply to another loan" has a target. */
export const extraLoans = (c: (typeof CUSTOMERS)[number]) => {
  const n = Number(c.id.slice(2));
  if (n % 5 !== 3) return [];
  const l = loanOf(c);
  return [{ ...l, id: `l2-${c.id}`, loanNo: `${l.loanNo}-B`, status: 'active', maturedUnpaid: false, matured: false, arrearsPoisha: 0, daysOverdue: 0 }];
};

const CODES = ['LOAN_CLOSED', 'LOAN_NOT_FOUND', 'CUSTOMER_CLOSED', 'NOT_IN_SCOPE_AT_RECORD_TIME'] as const;
let conflictsReady = false;
const ensureConflicts = () => {
  if (conflictsReady) return;
  conflictsReady = true;
  // a handful more conflicts than the shared data has, with every reason represented
  for (const i of [10, 22, 48, 71, 90, 105]) {
    const c = COLLECTIONS[i];
    if (c && c.status === 'received') { c.status = 'conflict'; c.counted = false; }
  }
  COLLECTIONS.filter((c) => c.status === 'conflict').forEach((c, k) => { (c as { conflictCode?: string }).conflictCode = CODES[k % CODES.length]; c.counted = false; });
};

const withMember = (c: (typeof COLLECTIONS)[number]) => ({ ...c, customer: c.customer });

const uploaded = new Set<string>();

export const mfListsHandlers = [
  // photo upload (refund proof): presigned PUT, then confirm
  http.post(`${BASE}/media/upload-url`, async ({ request }) => {
    const b = (await request.json()) as { kind?: string; contentType?: string; sha256?: string };
    if (!b.kind || !b.sha256) return problem(422, 'VALIDATION_FAILED', 'kind and sha256 are required');
    const mediaId = `mfm-${uploaded.size + 1}-${Math.random().toString(16).slice(2, 10)}`;
    return HttpResponse.json({ mediaId, url: `${BASE}/mock-mf-storage/${mediaId}`, headers: {}, expiresAt: new Date(Date.now() + 300_000).toISOString() });
  }),
  http.put(`${BASE}/mock-mf-storage/:id`, ({ params }) => { uploaded.add(String(params.id)); return new HttpResponse(null, { status: 200 }); }),
  http.post(`${BASE}/media/:id/confirm`, ({ params }) => (uploaded.has(String(params.id)) ? HttpResponse.json({ ok: true }) : problem(409, 'NOT_UPLOADED', 'Not uploaded'))),

  http.post(`${BASE}/customers/assign`, async ({ request }) => {
    const b = (await request.json()) as { customerIds: string[]; assigneeId: string | null };
    const staff = STAFF.find((s) => s.id === b.assigneeId);
    for (const id of b.customerIds) {
      const c = CUSTOMERS.find((x) => x.id === id);
      if (c && staff) c.assignee = staff;
    }
    return new HttpResponse(null, { status: 204 });
  }),

  // like the server: filters status, branch, q and the maturity range on the stored rows; overdue / matured / due today
  // are applied to the page; it pages by cursor, has no sort and no totals
  http.get(`${BASE}/loans`, async ({ request }) => {
    await delay(120);
    const q = new URL(request.url).searchParams;
    let rows = CUSTOMERS.map((c) => ({ ...loanOf(c), customer: { id: c.id, name: c.name, code: c.code, fatherName: c.fatherName } }));
    if (q.get('branchId')) rows = rows.filter((l) => l.branchId === q.get('branchId'));
    if (q.get('status')) rows = rows.filter((l) => l.status === q.get('status'));
    if (q.get('maturityFrom')) rows = rows.filter((l) => l.maturityDate >= q.get('maturityFrom')!);
    if (q.get('maturityTo')) rows = rows.filter((l) => l.maturityDate <= q.get('maturityTo')!);
    if (q.get('q')) { const s = q.get('q')!.toLowerCase(); rows = rows.filter((l) => l.loanNo.toLowerCase().includes(s)); }
    const limit = Math.min(100, Number(q.get('limit') ?? 100) || 100);
    const offset = Number(q.get('cursor') ?? 0) || 0;
    let items = rows.slice(offset, offset + limit);
    if (q.get('maturedUnpaid') === 'true') items = items.filter((l) => l.maturedUnpaid);
    if (q.get('overdue') === 'true') items = items.filter((l) => l.daysOverdue > 0);
    if (q.get('dueToday') === 'true') items = items.filter((l) => l.dueToday);
    return HttpResponse.json({ items, nextCursor: offset + limit < rows.length ? String(offset + limit) : null });
  }),

  http.get(`${BASE}/collections/conflicts`, async () => {
    ensureConflicts();
    await delay(120);
    // like the server's collection DTO: member id only, no name (the page looks the names up)
    const items = COLLECTIONS.filter((c) => c.status === 'conflict').map(({ customer: _c, ...rest }) => rest);
    return HttpResponse.json({ items, nextCursor: null });
  }),
  http.get(`${BASE}/collections/:id/receipt`, ({ params }) => {
    ensureConflicts();
    const c = COLLECTIONS.find((x) => x.id === params.id);
    if (!c) return problem(404, 'NOT_FOUND', 'Collection not found');
    const cu = CUSTOMERS.find((x) => x.id === c.customerId)!;
    const { customer: _c, ...col } = withMember(c);
    return HttpResponse.json({
      collection: col, org: { nameBn: 'আশার আলো সার্বিক গ্রাম উন্নয়ন সমবায় সমিতি লিঃ' }, branch: cu.branch,
      customer: { id: cu.id, name: cu.name, code: cu.code }, loan: { id: c.loanId, loanNo: `LN-${cu.code}` },
    });
  }),
  http.post(`${BASE}/collections/:id/resolve`, async ({ request, params }) => {
    ensureConflicts();
    const c = COLLECTIONS.find((x) => x.id === params.id);
    if (!c) return problem(404, 'NOT_FOUND', 'Collection not found');
    const b = (await request.json()) as { action: string; loanId?: string; note?: string; proofMediaId?: string };
    if ((b.note ?? '').trim().length < 5) return problem(422, 'VALIDATION_FAILED', 'note: at least 5 characters');
    if (c.status !== 'conflict') return problem(409, 'BUSINESS_RULE', 'Not a conflict', { reason: 'NOT_A_CONFLICT' });
    if (b.action === 'apply_to_loan' && !b.loanId) return problem(422, 'VALIDATION_FAILED', 'loanId: an active loan of this customer is required');
    if (b.action === 'refund' && !b.proofMediaId) return problem(422, 'VALIDATION_FAILED', 'proofMediaId: a proof photo is required for a refund');
    c.status = b.action === 'apply_to_loan' || b.action === 'apply_anyway' ? 'resolved_applied' : b.action === 'refund' ? 'resolved_refunded' : 'resolved_voided';
    c.counted = c.status === 'resolved_applied';
    if (b.loanId) c.loanId = b.loanId;
    await delay(150);
    const { customer: _c, ...rest } = withMember(c);
    return HttpResponse.json({ ...rest, resolution: { action: b.action, by: { id: 'u-sa', name: { bn: 'মালিক' } }, at: new Date().toISOString(), note: b.note } });
  }),
];
void addDays; void today;
