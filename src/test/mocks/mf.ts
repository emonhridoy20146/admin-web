/**
 * Mock Ashar Alo (microfinance) API for the browser (NEXT_PUBLIC_API_MOCK) and for e2e: every MF admin page can be opened
 * and checked without a server. Fictional people, phones and amounts only. Shapes follow field-api `/api/v1/mf/*`.
 */
import { http, HttpResponse, delay } from 'msw';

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

// ---- settings: one value of every type in field-api's catalog (string, bool, int, enum, list, json), some changed and some per branch
type SType = 'string' | 'bool' | 'int' | 'enum' | 'list' | 'json';
const SHIFT0 = { start: '09:00', end: '17:00', weeklyOff: ['fri'], lateGraceMin: 15, breakLimitMin: 60 };
// key, type, default, enum, branch-overridable (mirrors field-api microfinance/catalog.ts)
const SETTINGS: { key: string; type: SType; default: unknown; enum?: string[]; branch?: boolean }[] = ([
  ['mf.org.nameBn', 'string', 'আশার আলো সার্বিক গ্রাম উন্নয়ন সমবায় সমিতি লিঃ'], ['mf.org.nameEn', 'string', 'Ashar Alo Sarbik Gram Unnayan Samabay Samity Ltd.'], ['mf.org.registrationNo', 'string', ''], ['mf.org.hotline', 'string', ''],
  ['mf.customers.staffVisibility', 'enum', 'branch', ['branch', 'assigned'], true], ['mf.customers.nidMask', 'bool', true], ['mf.customers.nidRequired', 'bool', true], ['mf.customers.photoEnabled', 'bool', false],
  ['mf.customers.staffPinApproval', 'enum', 'when_missing', ['when_missing', 'always'], true], ['mf.customers.pinMaxAccuracyM', 'int', 30],
  ['mf.loans.maxActivePerCustomer', 'int', 1], ['mf.loans.skipHolidays', 'bool', false], ['mf.loans.numberFormat', 'string', '{BRANCH}-{YY}-{SEQ5}'], ['mf.loans.instalmentPlanEnabled', 'bool', true], ['mf.loans.maturedGraceDays', 'int', 0],
  ['mf.collections.verification', 'bool', false], ['mf.collections.methods', 'list', ['cash', 'bkash', 'nagad', 'rocket', 'bank_transfer']], ['mf.collections.receiptPrefix', 'string', 'AA'], ['mf.collections.overpayMode', 'enum', 'accept_flag', ['accept_flag', 'warn_block']],
  ['mf.collections.photoRequiredAbovePoisha', 'int', 0, undefined, true], ['mf.collections.largeAmountWarnPoisha', 'int', 5000000, undefined, true], ['mf.collections.staffVoidMinutes', 'int', 0],
  ['mf.visits.outcomes', 'list', ['paid', 'promised', 'not_home', 'refused', 'other']], ['mf.promises.maxDaysAhead', 'int', 60], ['mf.promises.graceDays', 'int', 0], ['mf.promises.reminderTime', 'string', '09:00'],
  ['mf.attendance.defaultShift', 'json', SHIFT0, undefined, true], ['mf.attendance.selfieEvents', 'list', ['work_in', 'work_out']], ['mf.attendance.autoCloseAfterMin', 'int', 180], ['mf.attendance.workInGeofenceM', 'int', 0, undefined, true],
  ['mf.geofenceRadiusM', 'int', 300], ['mf.location.sampling', 'json', {}], ['mf.location.trackDuringBreak', 'bool', false], ['mf.location.retentionDays', 'int', 90],
  ['mf.tracking.requireLocationForActions', 'bool', true], ['mf.tracking.gpsOffAlertMin', 'int', 5], ['mf.tracking.silentAlertMin', 'int', 15],
  ['mf.auth.linkableRoles', 'list', ['mf_super_admin', 'mf_area_manager', 'mf_viewer']], ['mf.devices.multiDeviceRoles', 'list', ['mf_super_admin']],
  ['mf.notifications.quietHours', 'string', '21:00-08:00'], ['mf.reports.leaderboardVisibleToStaff', 'bool', false, undefined, true],
  ['mf.app.minVersion', 'string', '0.1.0'], ['mf.app.flagSecureMoneyScreens', 'bool', true], ['mf.media.retentionMonths', 'int', 12],
] as [string, SType, unknown, string[]?, boolean?][]).map(([key, type, def, en, branch]) => ({ key, type, default: def, enum: en, branch }));
const settingValues: Record<string, unknown> = Object.fromEntries(SETTINGS.map((d) => [d.key, d.default]));
Object.assign(settingValues, { 'mf.org.hotline': '09611000000', 'mf.collections.methods': ['cash', 'bkash', 'nagad'], 'mf.attendance.defaultShift': { start: '09:00', end: '17:00', weeklyOff: ['fri'], lateGraceMin: 10, breakLimitMin: 60 }, 'mf.geofenceRadiusM': 250 });
const settingOverrides: { branchId: string; key: string; value: unknown }[] = [
  { branchId: 'b2', key: 'mf.attendance.defaultShift', value: { start: '10:00', end: '18:00', weeklyOff: ['fri', 'sat'], lateGraceMin: 20, breakLimitMin: 45 } },
  { branchId: 'b3', key: 'mf.customers.staffVisibility', value: 'assigned' },
];
let settingsVersion = 1;
const settingsBody = () => ({ values: settingValues, branchOverrides: settingOverrides, version: settingsVersion });
function settingProblem(key: string, branchId: string | null, v: unknown): Response | null {
  const d = SETTINGS.find((x) => x.key === key);
  const bad = (m: string) => HttpResponse.json({ code: 'VALIDATION_FAILED', status: 400, title: 'Validation failed', details: { fields: [{ path: key, message: m }] } }, { status: 400 });
  if (!d) return bad('unknown setting');
  if (branchId && !d.branch) return bad('not overridable per branch');
  const type = d.type;
  const ok = type === 'string' ? typeof v === 'string' : type === 'bool' ? typeof v === 'boolean' : type === 'int' ? Number.isInteger(v) && (v as number) >= 0 : type === 'enum' ? typeof v === 'string' && d.enum?.includes(v) === true : type === 'list' ? Array.isArray(v) && v.every((x) => typeof x === 'string') : v !== null && typeof v === 'object';
  return ok ? null : bad(`expected ${type}`);
}

export const mfHandlers = [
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

  http.get(`${BASE}/settings`, () => HttpResponse.json(settingsBody())),
  http.patch(`${BASE}/settings`, async ({ request }) => {
    const b = (await request.json()) as { values?: Record<string, unknown>; branchOverrides?: { branchId: string; key: string; value: unknown }[]; reason?: string };
    const ifMatch = request.headers.get('If-Match');
    if (ifMatch && ifMatch !== `W/"${settingsVersion}"`) return problem(412, 'PRECONDITION_FAILED', 'Settings changed');
    for (const [k, v] of Object.entries(b.values ?? {})) { const e = settingProblem(k, null, v); if (e) return e; }
    for (const o of b.branchOverrides ?? []) { const e = settingProblem(o.key, o.branchId, o.value); if (e) return e; }
    for (const [k, v] of Object.entries(b.values ?? {})) settingValues[k] = v;
    for (const o of b.branchOverrides ?? []) {
      const i = settingOverrides.findIndex((x) => x.branchId === o.branchId && x.key === o.key);
      if (i >= 0) settingOverrides[i] = o; else settingOverrides.push(o);
    }
    settingsVersion += 1;
    return HttpResponse.json(settingsBody());
  }),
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
