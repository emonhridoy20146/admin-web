/**
 * Mock Ashar Alo reports (`/api/v1/mf/reports/*`, FR-MF-200..209), shaped like field-api `src/modules/microfinance/reports.ts`:
 * portfolio (branches with activeLoans and arrearsPoisha, ageing), portfolio-trend, collections (day / staff / method / branch,
 * day with expectedPoisha), staff-performance and promises (per month, per staff). The numbers come from the same fictional
 * customers and collections the lists show, so a report agrees with its list. Month reports return deterministic figures for
 * any month (scaled a little by the month) so e2e does not depend on today's date.
 *
 * Two list handlers sit in front of the ones in `mf.ts` and answer only what those cannot (`assigneeId` on customers, a maturity
 * range on loans); everything else falls through to them.
 */
import { http, HttpResponse } from 'msw';
import { BRANCHES, COLLECTIONS, CUSTOMERS, USERS } from './mf';

const BASE = '/api/v1/mf';
const problem = (status: number, code: string, title: string) => HttpResponse.json({ code, status, title }, { status });
const today = () => new Date(Date.now() + 6 * 3600_000).toISOString().slice(0, 10);
const addDays = (d: string, n: number) => new Date(new Date(`${d}T00:00:00Z`).getTime() + n * 86400_000).toISOString().slice(0, 10);
const FIELD = USERS.filter((u) => u.role === 'mf_field_staff' && u.active !== false);

const live = (branchId: string | null) => CUSTOMERS.filter((c) => c.payState !== 'paidOff' && c.status === 'active' && (!branchId || c.branch.id === branchId));
const principalOf = (c: { loanTotal: number }) => Math.round(c.loanTotal * 0.85);
const sum = <T,>(xs: T[], f: (x: T) => number) => xs.reduce((s, x) => s + f(x), 0);

function portfolio(branchId: string | null) {
  const cs = live(branchId);
  const branches = BRANCHES.filter((b) => cs.some((c) => c.branch.id === b.id)).map((b) => {
    const mine = cs.filter((c) => c.branch.id === b.id);
    return { branchId: b.id, name: b.name, loans: mine.length, outstandingPoisha: sum(mine, (c) => c.outstanding), principalPoisha: sum(mine, principalOf), activeLoans: mine.length, arrearsPoisha: sum(mine, (c) => c.arrears) };
  });
  const bucket = (d: number) => (d <= 0 ? 'current' : d <= 7 ? 'd1_7' : d <= 30 ? 'd8_30' : d <= 90 ? 'd31_90' : 'd90_plus');
  const ageing = ['current', 'd1_7', 'd8_30', 'd31_90', 'd90_plus'].map((key) => {
    const mine = cs.filter((c) => bucket(c.daysOverdue) === key);
    return { key, loans: mine.length, outstandingPoisha: sum(mine, (c) => c.outstanding), arrearsPoisha: sum(mine, (c) => c.arrears) };
  });
  return { totals: { loans: cs.length, outstandingPoisha: sum(cs, (c) => c.outstanding), principalPoisha: sum(cs, principalOf) }, branches, rows: branches, ageing };
}

function trend(branchId: string | null, from: string, to: string) {
  const cs = live(branchId);
  const out = sum(cs, (c) => c.outstanding);
  const arr = sum(cs, (c) => c.arrears);
  const members = cs.filter((c) => c.arrears > 0).length;
  const items: object[] = [];
  const t0 = today();
  for (let d = from > addDays(to, -400) ? from : addDays(to, -400); d <= to; d = addDays(d, 1)) {
    const ago = Math.round((Date.parse(`${t0}T00:00:00Z`) - Date.parse(`${d}T00:00:00Z`)) / 86400_000);
    if (ago < 0) continue;
    const wiggle = Math.sin(ago / 3);
    items.push({ date: d, outstandingPoisha: Math.round(out * (1 + 0.0035 * ago)), arrearsPoisha: Math.round(arr * (1 - 0.004 * ago + 0.03 * wiggle)), activeLoans: cs.length, membersInArrears: Math.max(0, members - Math.floor(ago / 6)) });
  }
  return { items };
}

function collections(q: URLSearchParams) {
  const groupBy = q.get('groupBy') ?? 'day';
  const branchId = q.get('branchId');
  const from = q.get('from') ?? today();
  const to = q.get('to') ?? from;
  const rows = COLLECTIONS.filter((c) => c.counted && c.businessDate >= from && c.businessDate <= to && (!branchId || c.branchId === branchId));
  const keyOf = (c: (typeof rows)[number]) => (groupBy === 'day' ? c.businessDate : groupBy === 'staff' ? c.collector.id : groupBy === 'branch' ? c.branchId : c.method);
  const g = new Map<string, { count: number; totalPoisha: number }>();
  for (const c of rows) { const v = g.get(keyOf(c)) ?? { count: 0, totalPoisha: 0 }; v.count += 1; v.totalPoisha += c.amountPoisha; g.set(keyOf(c), v); }
  const items = [...g.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([key, v]) => ({
    key, ...v,
    ...(groupBy === 'staff' ? { name: USERS.find((u) => u.id === key)?.name ?? null } : {}),
    ...(groupBy === 'branch' ? { name: BRANCHES.find((b) => b.id === key)?.name ?? null, code: BRANCHES.find((b) => b.id === key)?.code ?? null } : {}),
    // the instalments that fell due that day: a little more than was collected, so the rate is below and above the colour limits
    ...(groupBy === 'day' ? { expectedPoisha: Math.round(v.totalPoisha * (0.85 + (Number(key.slice(8)) % 5) * 0.08) / 100) * 100 } : {}),
  }));
  return { from, to, groupBy, totals: { count: rows.length, totalPoisha: sum(rows, (c) => c.amountPoisha) }, items, rows: items };
}

const monthFactor = (m: string) => 1 + (Number(m.slice(5, 7)) % 4) / 10;
const badMonth = (m: string | null) => !m || !/^\d{4}-(0[1-9]|1[0-2])$/.test(m);

export const mfReportsHandlers = [
  http.get(`${BASE}/reports/portfolio`, ({ request }) => HttpResponse.json(portfolio(new URL(request.url).searchParams.get('branchId')))),
  http.get(`${BASE}/reports/portfolio-trend`, ({ request }) => {
    const q = new URL(request.url).searchParams;
    const to = q.get('to') ?? today();
    return HttpResponse.json(trend(q.get('branchId'), q.get('from') ?? addDays(to, -29), to));
  }),
  http.get(`${BASE}/reports/collections`, ({ request }) => HttpResponse.json(collections(new URL(request.url).searchParams))),
  http.get(`${BASE}/reports/staff-performance`, ({ request }) => {
    const q = new URL(request.url).searchParams;
    const month = q.get('month');
    if (badMonth(month)) return problem(400, 'VALIDATION_FAILED', 'month must be YYYY-MM');
    const f = monthFactor(month!);
    const rows = FIELD.filter((u) => !q.get('branchId') || u.branchIds.includes(q.get('branchId')!)).map((u) => {
      const mine = COLLECTIONS.filter((c) => c.counted && c.collector.id === u.id);
      return { userId: u.id, name: u.name, receipts: Math.round(mine.length * f), collectedPoisha: Math.round(sum(mine, (c) => c.amountPoisha) * f), promises: 6 + (Number(u.id.slice(-1)) % 5) };
    }).sort((a, b) => b.collectedPoisha - a.collectedPoisha);
    return HttpResponse.json({ month, rows, totals: { receipts: sum(rows, (r) => r.receipts), collectedPoisha: sum(rows, (r) => r.collectedPoisha) } });
  }),
  http.get(`${BASE}/reports/promises`, ({ request }) => {
    const q = new URL(request.url).searchParams;
    const month = q.get('month');
    if (badMonth(month)) return problem(400, 'VALIDATION_FAILED', 'month must be YYYY-MM');
    const f = monthFactor(month!);
    const byStaff = FIELD.filter((u) => !q.get('branchId') || u.branchIds.includes(q.get('branchId')!)).map((u, i) => {
      const made = Math.round((14 + i * 3) * f);
      const kept = Math.round(made * (0.45 + (i % 4) * 0.12));
      const partiallyKept = i % 3;
      const broken = Math.max(0, Math.round((made - kept - partiallyKept) * 0.6));
      return { staff: { id: u.id, name: u.name }, employeeCode: u.employeeCode, made, kept, partiallyKept, broken, resolved: made - kept - partiallyKept - broken, promisedPoisha: made * 120000, paidPoisha: kept * 120000 + partiallyKept * 40000 };
    });
    const status = (s: string, n: (r: (typeof byStaff)[number]) => number, paid: (r: (typeof byStaff)[number]) => number) => ({ status: s, count: sum(byStaff, n), promisedPoisha: sum(byStaff, (r) => n(r) * 120000), paidPoisha: sum(byStaff, paid) });
    const judged = sum(byStaff, (r) => r.kept + r.partiallyKept + r.broken);
    return HttpResponse.json({
      month, rows: [status('kept', (r) => r.kept, (r) => r.kept * 120000), status('partially_kept', (r) => r.partiallyKept, (r) => r.partiallyKept * 40000), status('broken', (r) => r.broken, () => 0), status('resolved', (r) => r.resolved, () => 0)],
      totals: { count: sum(byStaff, (r) => r.made), promisedPoisha: sum(byStaff, (r) => r.promisedPoisha), paidPoisha: sum(byStaff, (r) => r.paidPoisha) },
      keptRatePct: judged ? Math.round((sum(byStaff, (r) => r.kept) / judged) * 1000) / 10 : null,
      brokenWithoutFollowUp: Math.min(3, sum(byStaff, (r) => r.broken)), byStaff,
    });
  }),

  // customers of one assignee (the arrears list's staff filter); every other customer request falls through to mf.ts
  http.get(`${BASE}/customers`, ({ request }) => {
    const q = new URL(request.url).searchParams;
    const who = q.get('assigneeId');
    if (!who) return undefined;
    let rows = CUSTOMERS.filter((c) => c.assignee.id === who && (!q.get('branchId') || c.branch.id === q.get('branchId')) && (!q.get('status') || c.status === q.get('status')));
    if (q.get('payState')) { const s = q.get('payState')!.split(','); rows = rows.filter((c) => s.includes(c.payState)); }
    const offset = Number(q.get('cursor') ?? 0) || 0;
    const limit = Math.min(100, Number(q.get('limit') ?? 25) || 25);
    const items = rows.slice(offset, offset + limit).map((c) => ({ id: c.id, code: c.code, memberNo: c.memberNo, branch: c.branch, name: c.name, phone: c.phone, status: c.status, payState: c.payState, totals: { activeLoans: 1, outstandingPoisha: c.outstanding, arrearsPoisha: c.arrears, daysOverdue: c.daysOverdue, nextDueDate: addDays(today(), 3) }, assignee: { id: c.assignee.id, name: c.assignee.name } }));
    return HttpResponse.json({ items, nextCursor: offset + limit < rows.length ? String(offset + limit) : null, ...(q.get('includeTotal') ? { total: rows.length } : {}) });
  }),
  // loans by maturity date: each loan gets a deterministic maturity within 45 days of today (the plain list has one date for all)
  http.get(`${BASE}/loans`, ({ request }) => {
    const q = new URL(request.url).searchParams;
    if (!q.get('maturityFrom') && !q.get('maturityTo')) return undefined;
    const t0 = today();
    let rows = CUSTOMERS.filter((c) => c.payState !== 'paidOff' && c.status === 'active' && (!q.get('branchId') || c.branch.id === q.get('branchId')))
      .map((c) => ({ c, maturityDate: addDays(t0, ((Number(c.id.slice(2)) * 7) % 60) - 15) }));
    rows = rows.filter((r) => (!q.get('maturityFrom') || r.maturityDate >= q.get('maturityFrom')!) && (!q.get('maturityTo') || r.maturityDate <= q.get('maturityTo')!));
    const offset = Number(q.get('cursor') ?? 0) || 0;
    const limit = Math.min(100, Number(q.get('limit') ?? 25) || 25);
    const items = rows.slice(offset, offset + limit).map(({ c, maturityDate }) => ({
      id: `l-${c.id}`, loanNo: `LN-${c.code}`, customerId: c.id, branchId: c.branch.id, customer: { id: c.id, name: c.name, code: c.code }, takenOn: addDays(maturityDate, -180), maturityDate,
      principalPoisha: principalOf(c), openingReceivablePoisha: c.loanTotal, paidPoisha: c.loanTotal - c.outstanding, outstandingPoisha: c.outstanding, arrearsPoisha: c.arrears, daysOverdue: c.daysOverdue, maturedUnpaid: maturityDate < t0 && c.outstanding > 0, status: 'active',
    }));
    return HttpResponse.json({ items, nextCursor: offset + limit < rows.length ? String(offset + limit) : null, ...(q.get('includeTotal') ? { total: rows.length } : {}) });
  }),
];
