/**
 * Mock data for the Ashar Alo dashboard (`/mf/dashboard`): a ledger of counted collections for the last 62 days (several
 * branches, staff and methods), ageing and promises, attendance, leave, inbox and tracking. Fictional only.
 * Roles for e2e: `localStorage['fos-mock-mf-role']` = `sa` (default, all branches, all keys), `bm` (one branch) or `viewer` (all
 * branches, no attendance, location or pin keys). These handlers answer only while the dashboard (`/mf/dashboard/`) is the open page, and
 * the login ones only when a role is chosen; everywhere else they step aside so the other pages keep their own mocks.
 */
import { http, HttpResponse } from 'msw';
import type { HttpResponseResolver } from 'msw';
import { BRANCHES, COLLECTIONS, CUSTOMERS, ME, USERS } from './mf';

const BASE = '/api/v1/mf';
const dhaka = (ms = Date.now()) => new Date(ms + 6 * 3600_000).toISOString().slice(0, 10);
const TODAY = dhaka();
const addDays = (d: string, n: number) => new Date(new Date(`${d}T00:00:00Z`).getTime() + n * 86400_000).toISOString().slice(0, 10);

let seed = 1205;
const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const int = (a: number, b: number) => a + Math.floor(rnd() * (b - a + 1));

const FIELD = USERS.filter((u) => u.role === 'mf_field_staff' && u.active);
const METHODS = ['cash', 'cash', 'cash', 'cash', 'bkash', 'bkash', 'nagad', 'rocket', 'bank_transfer'] as const;

interface Entry { date: string; branchId: string; staffId: string; method: string; amount: number }
const LEDGER: Entry[] = [];
for (let i = 61; i >= 0; i--) {
  const date = addDays(TODAY, -i);
  const friday = new Date(`${date}T00:00:00Z`).getUTCDay() === 5;
  for (const [k, u] of FIELD.entries()) {
    if (friday && rnd() > 0.15) continue;
    // staff differ in volume, the trend rises a little over the two months
    const n = i === 0 ? int(1, 3) : int(2, 4) + (k % 3 === 0 ? 2 : 0);
    for (let j = 0; j < n; j++) LEDGER.push({ date, branchId: u.branchIds[0]!, staffId: u.id, method: METHODS[int(0, METHODS.length - 1)]!, amount: int(5, 22) * 100 * 100 });
  }
}

type Role = 'sa' | 'bm' | 'viewer';
const role = (): Role => { try { const r = globalThis.localStorage?.getItem('fos-mock-mf-role'); return r === 'bm' || r === 'viewer' ? r : 'sa'; } catch { return 'sa'; } };
const DROP_VIEWER = ['mf.attendance.view', 'mf.attendance.manage', 'mf.location.view', 'mf.location.history.view', 'mf.pin.approve', 'mf.user.view', 'mf.collection.resolve'];
const meFor = () => {
  const r = role();
  if (r === 'bm') return { ...ME, id: 'u-bm1', name: { bn: 'শাহীন আলম', en: 'Shahin Alam' }, role: 'mf_branch_manager', branches: ME.branches.filter((b) => b.id === 'b1') };
  if (r === 'viewer') return { ...ME, id: 'u-vw', name: { bn: 'হিসাবরক্ষক', en: 'Accountant' }, role: 'mf_viewer', permissions: ME.permissions.filter((p) => !DROP_VIEWER.includes(p)) };
  return ME;
};
const auth = () => HttpResponse.json({ accessToken: 'mock-mf-token', expiresIn: 900, user: meFor() });
/** the branch a request is limited to: its `branchId`, else the single branch of a branch manager */
const scope = (u: URL) => u.searchParams.get('branchId') || (role() === 'bm' ? 'b1' : '');
const inBranch = (s: string, b: string) => !s || s === b;

const custBranch = (c: (typeof CUSTOMERS)[number]) => c.branch.id;
const activeLoans = (s: string) => CUSTOMERS.filter((c) => c.status === 'active' && c.payState !== 'paidOff' && inBranch(s, custBranch(c)));
const BUCKETS = [['current', 0], ['d1_7', 7], ['d8_30', 30], ['d31_90', 90], ['d90_plus', Infinity]] as const;
const ageing = (s: string) => BUCKETS.map(([key, max], i) => {
  const rows = activeLoans(s).filter((c) => { const lo = i === 0 ? -1 : BUCKETS[i - 1]![1]; return c.daysOverdue > lo && c.daysOverdue <= max; });
  return { key, loans: rows.length, outstandingPoisha: rows.reduce((a, c) => a + c.outstanding, 0), arrearsPoisha: rows.reduce((a, c) => a + c.arrears, 0) };
});

// promises of the month: most past ones are decided, today's and later ones are open
interface Prom { id: string; branchId: string; status: string; promisedDate: string; promised: number; paid: number }
const MONTH_START = `${TODAY.slice(0, 8)}01`;
const PROMISES: Prom[] = Array.from({ length: 34 }, (_, i) => {
  const c = CUSTOMERS[(i * 5) % CUSTOMERS.length]!;
  const offset = i < 5 ? 0 : i < 12 ? int(1, 8) : -int(0, 30);
  let date = addDays(TODAY, offset);
  if (date < MONTH_START) date = addDays(MONTH_START, int(0, 3));
  const promised = int(5, 20) * 100 * 100;
  const done = date < TODAY;
  const r = rnd();
  const status = !done ? 'open' : r < 0.5 ? 'kept' : r < 0.68 ? 'partially_kept' : 'broken';
  return { id: `pm-${i + 1}`, branchId: custBranch(c), status, promisedDate: date, promised, paid: status === 'kept' ? promised : status === 'partially_kept' ? Math.round(promised * 0.4) : 0 };
});

const ATT = ['present', 'present', 'late', 'present', 'late', 'absent', 'leave', 'present'];
const LEAVES = [
  { id: 'lv-1', userId: FIELD[1]!.id, branchId: FIELD[1]!.branchIds[0]!, from: addDays(TODAY, 1), to: addDays(TODAY, 2), status: 'pending', reason: 'পারিবারিক কাজ' },
  { id: 'lv-2', userId: FIELD[2]!.id, branchId: FIELD[2]!.branchIds[0]!, from: addDays(TODAY, 3), to: addDays(TODAY, 3), status: 'pending', reason: 'অসুস্থতা' },
  { id: 'lv-3', userId: FIELD[6]!.id, branchId: FIELD[6]!.branchIds[0]!, from: TODAY, to: TODAY, status: 'approved', reason: 'বিয়ের অনুষ্ঠান' },
];
const INBOX = [
  { id: 'ib-1', type: 'mf.tracking.gps_off', severity: 'warning', title: 'জিপিএস বন্ধ: ডিউটিতে থাকা কর্মী', link: '/mf/tracking', branchId: 'b2' },
  { id: 'ib-2', type: 'mf.collection.conflict', severity: 'critical', title: 'আদায়ের দ্বন্দ্ব: ঋণ বন্ধ', link: '/mf/collections/conflicts', branchId: 'b1' },
  { id: 'ib-3', type: 'mf.promise.broken', severity: 'warning', title: 'ওয়াদা ভাঙা হয়েছে', link: '/mf/promises', branchId: 'b3' },
  { id: 'ib-4', type: 'mf.pin.pending', severity: 'info', title: 'নতুন পিন অনুমোদনের অপেক্ষায়', link: '/mf/pins', branchId: 'b1' },
];

const sumOf = (rows: Entry[]) => rows.reduce((a, r) => a + r.amount, 0);
const nameOfUser = (id: string) => USERS.find((u) => u.id === id)?.name ?? null;

/** True while the dashboard is the open page (the handlers run in the page, so `location` is its address). */
const onDashboard = () => { try { return /^\/mf(\/dashboard)?\/?$/.test(globalThis.location?.pathname ?? ''); } catch { return false; } };
/** True when an e2e chose a role; without it the shared login mock answers. */
const roleChosen = () => { try { return globalThis.localStorage?.getItem('fos-mock-mf-role') != null; } catch { return false; } };
const onlyOn = (when: () => boolean, fn: HttpResponseResolver): HttpResponseResolver => (info) => (when() ? fn(info) : undefined);
const dget = (path: string, fn: HttpResponseResolver) => http.get(path, onlyOn(onDashboard, fn));
const aget = (path: string, fn: HttpResponseResolver) => http.get(path, onlyOn(roleChosen, fn));
const apost = (path: string, fn: HttpResponseResolver) => http.post(path, onlyOn(roleChosen, fn));

export const mfDashboardHandlers = [
  apost(`${BASE}/auth/exchange`, () => auth()),
  apost(`${BASE}/auth/refresh`, () => auth()),
  apost(`${BASE}/auth/login`, () => auth()),
  aget(`${BASE}/auth/me`, () => HttpResponse.json(meFor())),

  dget(`${BASE}/dashboard/overview`, ({ request }) => {
    const s = scope(new URL(request.url));
    const rows = LEDGER.filter((e) => e.date === TODAY && inBranch(s, e.branchId));
    return HttpResponse.json({
      date: TODAY,
      collections: { todayPoisha: sumOf(rows), count: rows.length, link: `/mf/collections?from=${TODAY}&to=${TODAY}` },
      portfolio: { outstandingPoisha: activeLoans(s).reduce((a, c) => a + c.outstanding, 0), loans: activeLoans(s).length, link: '/mf/loans' },
      promises: { brokenCount: PROMISES.filter((p) => p.status === 'broken' && inBranch(s, p.branchId)).length, link: '/mf/promises?status=broken' },
      pinsWaiting: !s ? 3 : s === 'b1' ? 2 : s === 'b2' ? 1 : 0,
      conflicts: COLLECTIONS.filter((c) => c.status === 'conflict' && inBranch(s, c.branchId)).length,
    });
  }),

  dget(`${BASE}/reports/portfolio`, ({ request }) => {
    const s = scope(new URL(request.url));
    const by = BRANCHES.filter((b) => inBranch(s, b.id)).map((b) => { const l = activeLoans(b.id); return { branchId: b.id, name: b.name, loans: l.length, outstandingPoisha: l.reduce((a, c) => a + c.outstanding, 0), principalPoisha: l.reduce((a, c) => a + c.loanTotal, 0) }; });
    const l = activeLoans(s);
    const body = { totals: { loans: l.length, outstandingPoisha: l.reduce((a, c) => a + c.outstanding, 0), principalPoisha: l.reduce((a, c) => a + c.loanTotal, 0) }, branches: by, rows: by, ageing: ageing(s) };
    return HttpResponse.json(body);
  }),

  dget(`${BASE}/reports/collections`, ({ request }) => {
    const u = new URL(request.url);
    const s = scope(u);
    const from = u.searchParams.get('from') ?? TODAY;
    const to = u.searchParams.get('to') ?? from;
    const groupBy = u.searchParams.get('groupBy') ?? 'day';
    const rows = LEDGER.filter((e) => e.date >= from && e.date <= to && inBranch(s, e.branchId));
    const g = new Map<string, { count: number; totalPoisha: number }>();
    for (const e of rows) { const k = groupBy === 'day' ? e.date : groupBy === 'staff' ? e.staffId : e.method; const v = g.get(k) ?? { count: 0, totalPoisha: 0 }; v.count += 1; v.totalPoisha += e.amount; g.set(k, v); }
    const items = [...g.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([key, v]) => ({ key, ...(groupBy === 'staff' ? { name: nameOfUser(key) } : {}), ...v }));
    return HttpResponse.json({ from, to, groupBy, totals: { count: rows.length, totalPoisha: sumOf(rows) }, items, rows: items });
  }),

  dget(`${BASE}/reports/promises`, ({ request }) => {
    const u = new URL(request.url);
    const s = scope(u);
    const month = u.searchParams.get('month') ?? TODAY.slice(0, 7);
    const rows = PROMISES.filter((p) => p.promisedDate.startsWith(month) && inBranch(s, p.branchId));
    const by = new Map<string, { count: number; promisedPoisha: number; paidPoisha: number }>();
    for (const p of rows) { const v = by.get(p.status) ?? { count: 0, promisedPoisha: 0, paidPoisha: 0 }; v.count += 1; v.promisedPoisha += p.promised; v.paidPoisha += p.paid; by.set(p.status, v); }
    return HttpResponse.json({ month, rows: [...by.entries()].map(([status, v]) => ({ status, ...v })), totals: { count: rows.length, promisedPoisha: rows.reduce((a, p) => a + p.promised, 0), paidPoisha: rows.reduce((a, p) => a + p.paid, 0) } });
  }),
  dget(`${BASE}/promises`, ({ request }) => {
    const u = new URL(request.url);
    const s = scope(u);
    const st = u.searchParams.get('status');
    const from = u.searchParams.get('from');
    const to = u.searchParams.get('to');
    const rows = PROMISES.filter((p) => inBranch(s, p.branchId) && (!st || p.status === st) && (!from || p.promisedDate >= from) && (!to || p.promisedDate <= to));
    return HttpResponse.json({ items: rows.map((p) => ({ id: p.id, status: p.status, promisedDate: p.promisedDate, promisedAmountPoisha: p.promised, paidTowardPoisha: p.paid })), nextCursor: null });
  }),

  dget(`${BASE}/attendance/days`, ({ request }) => {
    const s = scope(new URL(request.url));
    const date = new URL(request.url).searchParams.get('date') ?? TODAY;
    const items = FIELD.map((u, i) => ({ u, st: ATT[i % ATT.length]! })).filter(({ u }) => inBranch(s, u.branchIds[0]!)).map(({ u, st }) => ({ userId: u.id, date, status: st, late: st === 'late', lateMin: st === 'late' ? 14 : 0, breaks: [], breakMin: 0, overBreakMin: 0, events: [] }));
    return HttpResponse.json({ items });
  }),
  dget(`${BASE}/leave-requests`, ({ request }) => HttpResponse.json({ items: LEAVES.filter((l) => inBranch(scope(new URL(request.url)), l.branchId)) })),
  dget(`${BASE}/inbox`, ({ request }) => HttpResponse.json({ items: INBOX.filter((i) => inBranch(scope(new URL(request.url)), i.branchId)), nextCursor: null })),
  dget(`${BASE}/tracking/status`, ({ request }) => {
    const s = scope(new URL(request.url));
    const items = FIELD.slice(0, 6).filter((u) => inBranch(s, u.branchIds[0]!)).map((u, i) => ({ userId: u.id, branchId: u.branchIds[0], name: u.name, employeeCode: u.employeeCode, lastPointAt: new Date(Date.now() - 120_000).toISOString(), state: i === 4 ? 'gps_off' : 'ok', issues: i === 4 ? ['gps_off', 'tracking_lost'] : i === 3 ? ['tracking_lost'] : [] }));
    return HttpResponse.json({ at: new Date().toISOString(), items });
  }),
];
