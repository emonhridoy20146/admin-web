/**
 * Mock Ashar Alo (microfinance) API for the browser (NEXT_PUBLIC_API_MOCK) and for e2e: every MF admin page can be opened
 * and checked without a server. Fictional people, phones and amounts only. Shapes follow field-api `/api/v1/mf/*`.
 */
import { http, HttpResponse, delay } from 'msw';
import catalogJson from '../../../contract/mf-permission-catalog.json';

const BASE = '/api/v1/mf';
const problem = (status: number, code: string, title: string) => HttpResponse.json({ code, status, title }, { status });

// ---- deterministic fake data -------------------------------------------------------------------------------------
let seed = 20261205;
const rnd = () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);
const pick = <T,>(a: readonly T[]): T => a[Math.floor(rnd() * a.length)]!;
const int = (a: number, b: number) => a + Math.floor(rnd() * (b - a + 1));

const BN_FIRST: [string, string][] = [['রহিম', 'Rahim'], ['করিম', 'Karim'], ['জামাল', 'Jamal'], ['সালমা', 'Salma'], ['রোকেয়া', 'Rokeya'], ['ফাতেমা', 'Fatema'], ['নাসির', 'Nasir'], ['শাহিদা', 'Shahida'], ['আবুল', 'Abul'], ['মর্জিনা', 'Morjina'], ['হাসান', 'Hasan'], ['রহিমা', 'Rahima'], ['কামাল', 'Kamal'], ['সুমি', 'Sumi'], ['বাবুল', 'Babul'], ['নাজমা', 'Nazma']];
const BN_LAST: [string, string][] = [['হাওলাদার', 'Howlader'], ['মিয়া', 'Mia'], ['বেগম', 'Begum'], ['খান', 'Khan'], ['শেখ', 'Sheikh'], ['আকন', 'Akon'], ['মৃধা', 'Mridha'], ['সিকদার', 'Sikder']];
const VILLAGES = ['চরকাজল', 'বাউফল', 'গলাচিপা সদর', 'দশমিনা', 'কালাইয়া', 'মির্জাগঞ্জ'];
const PAY = ['onTrack', 'onTrack', 'onTrack', 'dueToday', 'missedOne', 'missedMany', 'bad', 'paidOff'] as const;
const today = new Date().toISOString().slice(0, 10);
const addDays = (d: string, n: number) => new Date(new Date(`${d}T00:00:00Z`).getTime() + n * 86400_000).toISOString().slice(0, 10);

export const BRANCHES = [
  { id: 'b1', code: 'GLC', name: { bn: 'গলাচিপা শাখা', en: 'Galachipa' }, address: 'গলাচিপা সদর, পটুয়াখালী', phone: '+8801700000201', district: 'পটুয়াখালী', upazila: 'গলাচিপা', location: { lat: 22.1612, lng: 90.4231 }, weeklyOffDays: ['fri'], active: true, codeLocked: true, version: 1 },
  { id: 'b2', code: 'DMK', name: { bn: 'দুমকি শাখা', en: 'Dumki' }, address: 'দুমকি বাজার, পটুয়াখালী', phone: '+8801700000202', district: 'পটুয়াখালী', upazila: 'দুমকি', location: { lat: 22.2486, lng: 90.3697 }, weeklyOffDays: ['fri'], active: true, codeLocked: true, version: 1 },
  { id: 'b3', code: 'BFL', name: { bn: 'বাউফল শাখা', en: 'Bauphal' }, address: 'বাউফল, পটুয়াখালী', phone: '+8801700000203', district: 'পটুয়াখালী', upazila: 'বাউফল', location: { lat: 22.3671, lng: 90.4437 }, weeklyOffDays: ['fri'], active: true, codeLocked: false, version: 1 },
];
const ref = (b: (typeof BRANCHES)[number]) => ({ id: b.id, code: b.code, name: b.name });

const STAFF = Array.from({ length: 9 }, (_, i) => {
  const f = BN_FIRST[(i * 3) % BN_FIRST.length]!;
  const l = BN_LAST[i % BN_LAST.length]!;
  const b = BRANCHES[i % 3]!;
  return { id: `u-fs-${i + 1}`, name: { bn: `${f[0]} ${l[0]}`, en: `${f[1]} ${l[1]}` }, phone: `+88017000003${String(i).padStart(2, '0')}`, username: undefined, role: 'mf_field_staff', branchIds: [b.id], employeeCode: `FS-${String(i + 1).padStart(3, '0')}`, active: i !== 8, linkedFosUserId: null, lastLoginAt: new Date(Date.now() - i * 3600_000 * 5).toISOString(), device: { status: i === 7 ? 'pending' : 'approved', model: 'Redmi 9A', lastSeenAt: new Date(Date.now() - i * 900_000).toISOString() } };
});
const OFFICE = [
  { id: 'u-sa', name: { bn: 'মালিক', en: 'Owner' }, phone: 'linked-owner', role: 'mf_super_admin', branchIds: [] as string[], employeeCode: 'MF-OWNER', active: true, linkedFosUserId: 'fos-1', lastLoginAt: new Date().toISOString() },
  { id: 'u-am', name: { bn: 'আনোয়ার হোসেন', en: 'Anwar Hossain' }, phone: '+8801700000101', role: 'mf_area_manager', branchIds: ['b1', 'b2', 'b3'], employeeCode: 'AM-001', active: true, linkedFosUserId: null, lastLoginAt: new Date(Date.now() - 86400_000).toISOString() },
  { id: 'u-bm1', name: { bn: 'শাহীন আলম', en: 'Shahin Alam' }, phone: '+8801700000102', role: 'mf_branch_manager', branchIds: ['b1'], employeeCode: 'BM-001', active: true, linkedFosUserId: null, lastLoginAt: new Date(Date.now() - 7200_000).toISOString() },
  { id: 'u-vw', name: { bn: 'হিসাবরক্ষক', en: 'Accountant' }, phone: '+8801700000104', role: 'mf_viewer', branchIds: ['b1', 'b2', 'b3'], employeeCode: 'VW-001', active: true, linkedFosUserId: null, lastLoginAt: null },
];
export const USERS = [...OFFICE, ...STAFF];
const userRef = (u: (typeof USERS)[number]) => ({ id: u.id, name: u.name });

interface Cust { id: string; code: string; memberNo: string; branch: ReturnType<typeof ref>; name: { bn: string; en: string }; fatherName: string; motherName: string; phone: string; nidLast4: string; hasPin: boolean; point: { lat: number; lng: number }; status: 'active' | 'closed'; payState: (typeof PAY)[number]; outstanding: number; arrears: number; daysOverdue: number; loanTotal: number; assignee: (typeof STAFF)[number]; createdAt: string }
export const CUSTOMERS: Cust[] = Array.from({ length: 72 }, (_, i) => {
  const f = BN_FIRST[i % BN_FIRST.length]!;
  const l = BN_LAST[(i * 5) % BN_LAST.length]!;
  const b = BRANCHES[i % 3]!;
  const pay = PAY[i % PAY.length]!;
  const loanTotal = pick([30000, 50000, 80000, 100000, 150000]) * 100;
  const paid = pay === 'paidOff' ? loanTotal : Math.round(loanTotal * (0.1 + rnd() * 0.7));
  const arrears = pay === 'onTrack' || pay === 'paidOff' ? 0 : pay === 'dueToday' ? Math.round(loanTotal * 0.04) : pay === 'missedOne' ? Math.round(loanTotal * 0.08) : Math.round(loanTotal * (pay === 'bad' ? 0.35 : 0.2));
  return {
    id: `c-${i + 1}`, code: `${b.code}-${String(1000 + i)}`, memberNo: `M-${2000 + i}`, branch: ref(b), name: { bn: `${f[0]} ${l[0]}`, en: `${f[1]} ${l[1]}` },
    fatherName: `${BN_FIRST[(i + 4) % BN_FIRST.length]![0]} ${l[0]}`, motherName: `${BN_FIRST[(i + 7) % BN_FIRST.length]![0]} বেগম`, phone: `+88017${String(10000000 + i * 37).slice(0, 8)}`, nidLast4: String(1000 + ((i * 97) % 9000)),
    hasPin: i % 9 !== 0, point: { lat: b.location.lat + (rnd() - 0.5) * 0.08, lng: b.location.lng + (rnd() - 0.5) * 0.08 },
    status: i % 23 === 22 ? 'closed' : 'active', payState: pay, outstanding: loanTotal - paid, arrears, daysOverdue: pay === 'bad' ? int(60, 140) : pay === 'missedMany' ? int(15, 45) : pay === 'missedOne' ? int(3, 12) : 0, loanTotal,
    assignee: STAFF[i % 8]!, createdAt: new Date(Date.now() - (200 - i) * 86400_000).toISOString(),
  };
});

const listItem = (c: Cust) => ({
  id: c.id, code: c.code, memberNo: c.memberNo, branch: c.branch, name: c.name, fatherName: c.fatherName, phone: c.phone, nidLast4: c.nidLast4,
  location: c.hasPin ? { status: 'ok', point: c.point } : { status: 'missing' }, status: c.status, payState: c.payState,
  totals: { activeLoans: c.payState === 'paidOff' ? 0 : 1, outstandingPoisha: c.outstanding, arrearsPoisha: c.arrears, daysOverdue: c.daysOverdue, maturedUnpaid: c.payState === 'bad', nextDueDate: addDays(today, c.payState === 'dueToday' ? 0 : 3), dueTodayPoisha: c.payState === 'dueToday' ? c.arrears : 0 },
  promiseCycle: { state: c.payState === 'missedMany' ? 'open' : 'none' }, activity: { visitedToday: false, paidThisMonthPoisha: Math.round(c.loanTotal * 0.05) },
  assignee: userRef(c.assignee), updatedAt: new Date().toISOString(),
});
const loanOf = (c: Cust) => ({
  id: `l-${c.id}`, loanNo: `LN-${c.code}`, customerId: c.id, branchId: c.branch.id, openingReceivablePoisha: c.loanTotal, receivableAsOf: addDays(today, -120), principalPoisha: Math.round(c.loanTotal * 0.85), takenOn: addDays(today, -120), maturityDate: addDays(today, 150),
  plan: { instalmentAmountPoisha: Math.round(c.loanTotal / 30), frequency: 'weekly', firstDueDate: addDays(today, -113) }, adjustmentsPoisha: 0, paidPoisha: c.loanTotal - c.outstanding, outstandingPoisha: c.outstanding, arrearsPoisha: c.arrears,
  missedCount: c.payState === 'missedMany' ? 3 : c.payState === 'missedOne' ? 1 : 0, daysOverdue: c.daysOverdue, dueToday: c.payState === 'dueToday', matured: false, maturedUnpaid: c.payState === 'bad',
  status: c.payState === 'paidOff' ? 'paid_off' : 'active', version: 1, lastCollectionAt: new Date(Date.now() - 3 * 86400_000).toISOString(),
});
const customerDetail = (c: Cust) => ({
  ...listItem(c), motherName: c.motherName, address: { line: 'বাজার রোড', village: pick(VILLAGES), union: 'সদর', upazila: c.branch.name.bn.replace(' শাখা', ''), district: 'পটুয়াখালী' }, nid: null,
  phones: [{ number: c.phone, label: 'primary', of: 'customer' }], guarantor: { name: `${BN_FIRST[(Number(c.id.slice(2)) + 2) % BN_FIRST.length]![0]} মিয়া`, phone: '+8801800000011', address: 'একই গ্রাম', relation: 'প্রতিবেশী' },
  loans: [loanOf(c)], version: 1, createdAt: c.createdAt, createdBy: userRef(OFFICE[2]!),
});

let collectionSeq = 0;
export const COLLECTIONS = Array.from({ length: 140 }, (_, i) => {
  const c = CUSTOMERS[(i * 7) % CUSTOMERS.length]!;
  const u = STAFF[i % 8]!;
  const day = addDays(today, -Math.floor(i / 12));
  const amt = pick([500, 1000, 1500, 2000, 3000]) * 100;
  const conflict = i % 31 === 5;
  collectionSeq += 1;
  return {
    id: `col-${i + 1}`, clientId: `cl-${i + 1}`, customerId: c.id, customer: { id: c.id, name: c.name, code: c.code }, loanId: `l-${c.id}`, branchId: c.branch.id, collector: userRef(u), amountPoisha: amt, method: pick(['cash', 'cash', 'cash', 'bkash', 'nagad']),
    receiptNo: `${c.branch.code}-${day.replaceAll('-', '')}-${String(collectionSeq).padStart(4, '0')}`, recordedAt: `${day}T0${int(4, 9)}:${String(int(0, 59)).padStart(2, '0')}:00.000Z`, deviceTime: `${day}T05:00:00.000Z`, receivedAt: `${day}T05:10:00.000Z`, businessDate: day,
    status: conflict ? 'conflict' : i % 41 === 9 ? 'void' : 'received', counted: !conflict, conflictCode: conflict ? 'LOAN_CLOSED' : undefined, flags: i % 17 === 3 ? ['no_location'] : [], outstandingAfterPoisha: Math.max(0, c.outstanding - amt),
    geo: i % 17 === 3 ? undefined : { lat: c.point.lat, lng: c.point.lng, accuracyM: 12, mock: false, at: `${day}T05:00:00.000Z` },
  };
});


/** Staff on duty for the live board: different ages, one on a break, one with a mock GPS, one lost. */
const ON_DUTY = STAFF.slice(0, 6).map((u, i) => {
  const b = BRANCHES.find((x) => x.id === u.branchIds[0])!;
  const ageMin = [1, 3, 9, 22, 48, 2][i]!;
  return {
    userId: u.id, name: u.name, employeeCode: u.employeeCode, branchCode: b.code,
    lat: b.location.lat + (rnd() - 0.5) * 0.04, lng: b.location.lng + (rnd() - 0.5) * 0.04, accuracyM: [8, 12, 25, 9, 40, 7][i], at: new Date(Date.now() - ageMin * 60_000).toISOString(),
    recordedAt: new Date(Date.now() - ageMin * 60_000).toISOString(), ageSec: ageMin * 60, freshness: ageMin <= 5 ? 'fresh' : ageMin <= 30 ? 'stale' : 'lost',
    battery: [82, 64, 15, 47, 9, 91][i], mock: i === 5, activity: ['walking', 'still', 'in_vehicle', 'walking', 'unknown', 'still'][i], onBreak: i === 1,
    todayVisits: [6, 4, 2, 7, 1, 3][i], todayCollectedPoisha: [1250000, 830000, 210000, 1640000, 0, 560000][i],
  };
});
const dayTrack = (id: string) => {
  const u = ON_DUTY.find((x) => x.userId === id) ?? ON_DUTY[0]!;
  const pts = Array.from({ length: 40 }, (_, k) => ({ t: new Date(new Date(`${today}T03:00:00Z`).getTime() + k * 12 * 60_000).toISOString(), lat: u.lat - 0.012 + Math.sin(k / 5) * 0.006 + k * 0.0006, lng: u.lng - 0.01 + Math.cos(k / 6) * 0.005 + k * 0.0005 }));
  const stops = [5, 14, 23, 31].map((k, n) => ({ start: pts[k]!.t, end: new Date(new Date(pts[k]!.t).getTime() + (12 + n * 6) * 60_000).toISOString(), dwellMin: 12 + n * 6, lat: pts[k]!.lat, lng: pts[k]!.lng, customerId: n % 3 === 2 ? null : CUSTOMERS[n]!.id, customerName: n % 3 === 2 ? null : CUSTOMERS[n]!.name.bn, distanceToPinM: n % 3 === 2 ? null : 14 + n * 9 }));
  const gap = { from: pts[18]!.t, to: pts[20]!.t, minutes: 24 };
  const segments = [{ from: pts[0]!.t, to: pts[18]!.t, kind: 'moving' }, { from: pts[18]!.t, to: pts[20]!.t, kind: 'gap' }, { from: pts[20]!.t, to: pts[39]!.t, kind: 'moving' }];
  const events = [
    { kind: 'visit', at: pts[5]!.t, summary: { bn: `ভিজিট: ${CUSTOMERS[0]!.name.bn}`, en: 'Visit' }, data: { customerId: CUSTOMERS[0]!.id, lat: pts[5]!.lat, lng: pts[5]!.lng } },
    { kind: 'collection', at: pts[6]!.t, summary: { bn: `আদায়: ${CUSTOMERS[0]!.name.bn}`, en: 'Collection' }, data: { customerId: CUSTOMERS[0]!.id, lat: pts[6]!.lat, lng: pts[6]!.lng, amountPoisha: 150000, method: 'cash', receiptNo: 'GLC-20261205-0001' } },
    { kind: 'collection', at: pts[15]!.t, summary: { bn: `আদায়: ${CUSTOMERS[1]!.name.bn}`, en: 'Collection' }, data: { customerId: CUSTOMERS[1]!.id, lat: pts[15]!.lat, lng: pts[15]!.lng, amountPoisha: 200000, method: 'bkash', receiptNo: 'DMK-20261205-0002' } },
  ];
  return { userId: u.userId, date: today, track: pts, stops, segments, events, gaps: [gap], summary: { distanceKm: 11.4, movingMin: 214, stoppedMin: 78, stopsCount: 4, customerStops: 3, gapsMin: 24, mockPoints: 0 } };
};

const PERMS = ['mf.place.view', 'mf.place.create', 'mf.place.manage', 'mf.user.view', 'mf.user.manage', 'mf.rbac.view', 'mf.rbac.manage', 'mf.branch.view', 'mf.branch.manage', 'mf.settings.manage', 'mf.flag.manage', 'mf.device.manage', 'mf.customer.view', 'mf.customer.create', 'mf.customer.edit', 'mf.customer.nid.view', 'mf.customer.phone.manage', 'mf.customer.export', 'mf.loan.view', 'mf.loan.manage', 'mf.loan.adjust', 'mf.pin.approve', 'mf.collection.view', 'mf.collection.void', 'mf.collection.resolve', 'mf.visit.view', 'mf.note.view', 'mf.promise.view', 'mf.attendance.view', 'mf.attendance.manage', 'mf.location.view', 'mf.location.history.view', 'mf.report.view', 'mf.report.export', 'mf.inbox.view', 'mf.notice.broadcast', 'mf.audit.view', 'mf.cash.view'];
const FLAGS = Object.fromEntries(['customers', 'collections', 'visits', 'promises', 'attendance', 'location', 'notifications', 'reports', 'inbox', 'cash'].map((k) => [`mf.module.${k}`, true]));
const ME = { id: 'u-sa', name: { bn: 'মালিক', en: 'Owner' }, role: 'mf_super_admin', branches: BRANCHES.map(ref), homeBranchId: 'b1', permissions: PERMS, flags: FLAGS, attendanceRequired: false, mustChangePassword: false, locale: 'bn', digits: 'bn', linkedFos: true };
const authResponse = () => ({ accessToken: 'mock-mf-token', expiresIn: 900, user: ME });

const page = <T,>(items: T[], q: URLSearchParams) => {
  const limit = Math.min(1000, Number(q.get('limit') ?? 100) || 100);
  const offset = Number(q.get('offset') ?? q.get('cursor') ?? 0) || 0;
  return { slice: items.slice(offset, offset + limit), nextCursor: offset + limit < items.length ? String(offset + limit) : null };
};

const PLACES: Record<string, unknown>[] = [
  { id: 'pl-1', name: 'চরকাজল বাজার', icon: 'market', note: 'শুক্র ও মঙ্গলবার হাট', source: 'mf', location: { lat: 22.1702, lng: 90.4301 }, version: 1, createdBy: 'u-fs-1', updatedAt: new Date(Date.now() - 5 * 86400_000).toISOString() },
  { id: 'pl-2', name: 'গলাচিপা কেন্দ্রীয় মসজিদ', icon: 'mosque', source: 'mf', location: { lat: 22.1588, lng: 90.4219 }, version: 1, createdBy: 'u-bm1', updatedAt: new Date(Date.now() - 20 * 86400_000).toISOString() },
  { id: 'pl-3', name: 'দুমকি উচ্চ বিদ্যালয়', icon: 'school', source: 'mf', location: { lat: 22.2501, lng: 90.3712 }, version: 1, createdBy: 'u-am', updatedAt: new Date(Date.now() - 40 * 86400_000).toISOString() },
  { id: 'hw:1', name: 'সোনালী ব্যাংক, বাউফল', icon: 'bank', source: 'howlader', location: { lat: 22.369, lng: 90.445 }, version: 1 },
  { id: 'hw:2', name: 'বাউফল বাস স্ট্যান্ড', icon: 'bus_stop', source: 'howlader', location: { lat: 22.3655, lng: 90.441 }, version: 1 },
];


// ---- RBAC: the server's catalog (descriptions English only, like the real answer), overrides kept in memory, effective = neverFor > user > branch > role
type OverrideRow = { scope: 'user' | 'branch'; scopeId: string; role: string | null; key: string; effect: 'allow' | 'deny' };
const CATALOG = catalogJson as { key: string; description: string; defaults: Record<string, boolean>; neverFor: string[] }[];
const OVERRIDES: OverrideRow[] = [
  { scope: 'user', scopeId: 'u-bm1', role: null, key: 'mf.customer.export', effect: 'allow' },
  { scope: 'user', scopeId: 'u-bm1', role: null, key: 'mf.report.export', effect: 'deny' },
  { scope: 'user', scopeId: 'u-vw', role: null, key: 'mf.location.view', effect: 'allow' },
  { scope: 'branch', scopeId: 'b1', role: 'mf_field_staff', key: 'mf.customer.nid.view', effect: 'allow' },
];
const effectiveOf = (u: { id: string; role: string; branchIds: string[] }) =>
  CATALOG.map((p) => {
    if (p.neverFor.includes(u.role)) return { key: p.key, allowed: false, source: 'neverFor' };
    const mine = OVERRIDES.filter((o) => o.key === p.key);
    const uo = mine.find((o) => o.scope === 'user' && o.scopeId === u.id);
    if (uo) return { key: p.key, allowed: uo.effect === 'allow', source: 'user' };
    const bo = mine.filter((o) => o.scope === 'branch' && u.branchIds.includes(o.scopeId) && (!o.role || o.role === u.role));
    if (bo.length) return { key: p.key, allowed: bo.some((o) => o.effect === 'allow') && !bo.some((o) => o.effect === 'deny'), source: 'branch' };
    return { key: p.key, allowed: p.defaults[u.role] === true, source: 'role' };
  });
const putOverride = (scope: 'user' | 'branch') => async ({ request, params }: { request: Request; params: Record<string, unknown> }) => {
  await delay(60);
  const b = (await request.json()) as { role?: string; key?: string; effect?: string; reason?: string };
  const def = CATALOG.find((p) => p.key === b.key);
  if (!def) return problem(422, 'VALIDATION_FAILED', 'unknown permission');
  if (!b.reason || b.reason.trim().length < 3) return problem(422, 'VALIDATION_FAILED', 'reason is required');
  const id = String(params.id);
  if (scope === 'user' ? !USERS.some((u) => u.id === id) : !BRANCHES.some((x) => x.id === id)) return problem(404, 'NOT_FOUND', 'Not found');
  if (b.effect === 'allow' && b.role && def.neverFor.includes(b.role)) return problem(422, 'BUSINESS_RULE', 'This role can never hold this permission');
  const i = OVERRIDES.findIndex((o) => o.scope === scope && o.scopeId === id && o.key === b.key && (o.role ?? null) === (b.role ?? null));
  if (i >= 0) OVERRIDES.splice(i, 1);
  if (b.effect === 'allow' || b.effect === 'deny') OVERRIDES.push({ scope, scopeId: id, role: b.role ?? null, key: b.key!, effect: b.effect });
  return new HttpResponse(null, { status: 204 });
};

export const mfHandlers = [
  http.get(`${BASE}/rbac/permissions`, () => HttpResponse.json({ items: CATALOG.map((p) => ({ ...p, description: { bn: p.description, en: p.description } })) })),
  http.get(`${BASE}/rbac/users/:id/effective`, ({ params }) => {
    const u = USERS.find((x) => x.id === params.id);
    return u ? HttpResponse.json({ items: effectiveOf(u) }) : problem(404, 'NOT_FOUND', 'User not found');
  }),
  http.put(`${BASE}/rbac/overrides/user/:id`, putOverride('user')),
  http.put(`${BASE}/rbac/overrides/branch/:id`, putOverride('branch')),
  http.get(`${BASE}/location/latest`, () => HttpResponse.json({ items: ON_DUTY })),
  http.get(`${BASE}/location/history`, ({ request }) => HttpResponse.json(dayTrack(new URL(request.url).searchParams.get('userId') ?? ''))),
  http.get(`${BASE}/location/route`, ({ request }) => HttpResponse.json({ ...dayTrack(new URL(request.url).searchParams.get('userId') ?? ''), points: dayTrack('').track })),
  http.get(`${BASE}/tracking/status`, () => HttpResponse.json({ at: new Date().toISOString(), items: ON_DUTY.map((u, i) => ({ userId: u.userId, name: u.name, employeeCode: u.employeeCode, state: i === 4 ? 'gps_off' : 'ok', issues: i === 4 ? ['gps_off', 'tracking_lost'] : i === 3 ? ['tracking_lost'] : [] })) })),
  http.get(`${BASE}/tracking/gaps`, ({ request }) => HttpResponse.json({ userId: new URL(request.url).searchParams.get('userId'), date: today, gaps: dayTrack('').gaps })),
  http.get(`${BASE}/places`, ({ request }) => {
    const q = (new URL(request.url).searchParams.get('q') ?? '').toLowerCase();
    return HttpResponse.json({ items: PLACES.filter((p) => !q || String(p.name).toLowerCase().includes(q)) });
  }),
  http.post(`${BASE}/places`, async ({ request }) => {
    const b = (await request.json()) as Record<string, unknown>;
    const p = { id: `pl-${PLACES.length + 1}`, source: 'mf', version: 1, createdBy: 'u-sa', updatedAt: new Date().toISOString(), ...b };
    PLACES.push(p);
    return HttpResponse.json(p, { status: 201 });
  }),
  http.patch(`${BASE}/places/:id`, async ({ request, params }) => {
    const p = PLACES.find((x) => x.id === params.id);
    if (!p) return problem(404, 'NOT_FOUND', 'Place not found');
    Object.assign(p, await request.json());
    return HttpResponse.json(p);
  }),
  http.delete(`${BASE}/places/:id`, ({ params }) => {
    const i = PLACES.findIndex((x) => x.id === params.id);
    if (i >= 0) PLACES.splice(i, 1);
    return new HttpResponse(null, { status: 204 });
  }),
  http.post(`${BASE}/auth/exchange`, async () => { await delay(120); return HttpResponse.json(authResponse()); }),
  http.post(`${BASE}/auth/refresh`, async () => HttpResponse.json(authResponse())),
  http.post(`${BASE}/auth/login`, async () => HttpResponse.json(authResponse())),
  http.get(`${BASE}/auth/me`, () => HttpResponse.json(ME)),
  http.post(`${BASE}/auth/logout`, () => new HttpResponse(null, { status: 204 })),

  http.get(`${BASE}/branches`, () => HttpResponse.json({ items: BRANCHES })),
  http.get(`${BASE}/users`, async ({ request }) => {
    await delay(80);
    const q = new URL(request.url).searchParams;
    let items = USERS.slice();
    if (q.get('role')) items = items.filter((u) => u.role === q.get('role'));
    if (q.get('branchId')) items = items.filter((u) => u.branchIds.includes(q.get('branchId')!));
    if (q.get('q')) items = items.filter((u) => `${u.name.bn} ${u.name.en} ${u.phone} ${u.employeeCode}`.toLowerCase().includes(q.get('q')!.toLowerCase()));
    return HttpResponse.json({ items, nextCursor: null, total: items.length });
  }),

  http.get(`${BASE}/customers/map`, () => HttpResponse.json({ pins: CUSTOMERS.filter((c) => c.hasPin && c.status === 'active').map((c) => ({ id: c.id, point: c.point, payState: c.payState, name: c.name.bn, outstandingPoisha: c.outstanding })) })),
  http.get(`${BASE}/customers`, async ({ request }) => {
    await delay(150);
    const q = new URL(request.url).searchParams;
    let rows = CUSTOMERS.slice();
    if (q.get('branchId')) rows = rows.filter((c) => c.branch.id === q.get('branchId'));
    if (q.get('payState')) { const s = q.get('payState')!.split(','); rows = rows.filter((c) => s.includes(c.payState)); }
    if (q.get('dueToday') === 'true') rows = rows.filter((c) => c.payState === 'dueToday');
    if (q.get('overdue') === 'true') rows = rows.filter((c) => c.daysOverdue > 0);
    if (q.get('maturedUnpaid') === 'true') rows = rows.filter((c) => c.payState === 'bad');
    if (q.get('noLocation') === 'true') rows = rows.filter((c) => !c.hasPin);
    if (q.get('q')) { const s = q.get('q')!.toLowerCase(); rows = rows.filter((c) => `${c.name.bn} ${c.name.en} ${c.code} ${c.phone} ${c.fatherName}`.toLowerCase().includes(s)); }
    const sort = q.get('sort');
    if (sort === '-daysOverdue') rows.sort((a, b) => b.daysOverdue - a.daysOverdue);
    else if (sort === '-outstandingPoisha') rows.sort((a, b) => b.outstanding - a.outstanding);
    else if (sort === 'name') rows.sort((a, b) => a.name.bn.localeCompare(b.name.bn, 'bn'));
    const { slice, nextCursor } = page(rows, q);
    const out: Record<string, unknown> = { items: slice.map(listItem), nextCursor };
    if (q.get('includeTotal')) { out.total = rows.length; out.totals = { customers: rows.length, outstandingPoisha: rows.reduce((s, c) => s + c.outstanding, 0), arrearsPoisha: rows.reduce((s, c) => s + c.arrears, 0) }; }
    return HttpResponse.json(out);
  }),
  http.get(`${BASE}/customers/:id/timeline`, () => HttpResponse.json({ items: COLLECTIONS.slice(0, 6).map((c) => ({ kind: 'collection', at: c.recordedAt, ref: c.id, actor: c.collector, summary: { bn: `আদায় ${c.amountPoisha / 100} টাকা`, en: `Collected ${c.amountPoisha / 100}` } })), nextCursor: null })),
  http.get(`${BASE}/customers/:id/history`, () => HttpResponse.json({ items: [{ id: 'h1', action: 'mf.customer.created', at: new Date(Date.now() - 86400_000 * 30).toISOString(), actor: userRef(OFFICE[2]!) }], nextCursor: null })),
  http.get(`${BASE}/customers/:id`, ({ params }) => {
    const c = CUSTOMERS.find((x) => x.id === params.id);
    return c ? HttpResponse.json(customerDetail(c)) : problem(404, 'NOT_FOUND', 'Customer not found');
  }),

  http.get(`${BASE}/loans`, ({ request }) => {
    const q = new URL(request.url).searchParams;
    const rows = CUSTOMERS.filter((c) => !q.get('branchId') || c.branch.id === q.get('branchId')).map((c) => ({ ...loanOf(c), customer: { id: c.id, name: c.name, code: c.code }, branch: c.branch }));
    const { slice, nextCursor } = page(rows, q);
    return HttpResponse.json({ items: slice, nextCursor, total: rows.length });
  }),
  http.get(`${BASE}/loans/:id`, ({ params }) => {
    const c = CUSTOMERS.find((x) => `l-${x.id}` === params.id);
    return c ? HttpResponse.json({ ...loanOf(c), adjustments: [], collections: COLLECTIONS.filter((x) => x.customerId === c.id).slice(0, 50) }) : problem(404, 'NOT_FOUND', 'Loan not found');
  }),

  http.get(`${BASE}/collections`, async ({ request }) => {
    await delay(120);
    const q = new URL(request.url).searchParams;
    let rows = COLLECTIONS.slice();
    if (q.get('status')) rows = rows.filter((c) => c.status === q.get('status'));
    if (q.get('from')) rows = rows.filter((c) => c.businessDate >= q.get('from')!);
    if (q.get('to')) rows = rows.filter((c) => c.businessDate <= q.get('to')!);
    if (q.get('branchId')) rows = rows.filter((c) => c.branchId === q.get('branchId'));
    const { slice, nextCursor } = page(rows, q);
    return HttpResponse.json({ items: slice, nextCursor, total: rows.length, totals: { count: rows.length, totalPoisha: rows.filter((c) => c.counted).reduce((s, c) => s + c.amountPoisha, 0) } });
  }),

  http.get(`${BASE}/reports/overview`, () => {
    const todayRows = COLLECTIONS.filter((c) => c.businessDate === today && c.counted);
    return HttpResponse.json({
      date: today, collections: { count: todayRows.length, totalPoisha: todayRows.reduce((s, c) => s + c.amountPoisha, 0) },
      portfolio: { loans: CUSTOMERS.length, outstandingPoisha: CUSTOMERS.reduce((s, c) => s + c.outstanding, 0), arrearsPoisha: CUSTOMERS.reduce((s, c) => s + c.arrears, 0) },
      promises: { open: 6, broken: 2 }, pinsWaiting: 3, conflicts: COLLECTIONS.filter((c) => c.status === 'conflict').length,
    });
  }),
];
