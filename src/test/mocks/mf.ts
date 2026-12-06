/**
 * Mock Ashar Alo (microfinance) API for the browser (NEXT_PUBLIC_API_MOCK) and for e2e: every MF admin page can be opened
 * and checked without a server. Fictional people, phones and amounts only. Shapes follow field-api `/api/v1/mf/*`.
 */
import { http, HttpResponse, delay } from 'msw';
import { checkUserSamities, pruneUserSamities, withSamities } from './mf-samities';
import { extraLoans, mfListsHandlers } from './mf-lists';
import { mfAttendanceHandlers } from './mf-attendance';
import { memberSamityHandlers, recordSamityChange, samityCodeHas, samityFields, samityHistoryOf, samityMatches, samityProblem, setMemberSamity } from './mf-samity-members';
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
export const today = new Date().toISOString().slice(0, 10);
export const addDays = (d: string, n: number) => new Date(new Date(`${d}T00:00:00Z`).getTime() + n * 86400_000).toISOString().slice(0, 10);

export const BRANCHES = [
  { id: 'b1', code: 'GLC', name: { bn: 'গলাচিপা শাখা', en: 'Galachipa' }, address: 'গলাচিপা সদর, পটুয়াখালী', phone: '+8801700000201', district: 'পটুয়াখালী', upazila: 'গলাচিপা', location: { lat: 22.1612, lng: 90.4231 }, weeklyOffDays: ['fri'], active: true, codeLocked: true, version: 1 },
  { id: 'b2', code: 'DMK', name: { bn: 'দুমকি শাখা', en: 'Dumki' }, address: 'দুমকি বাজার, পটুয়াখালী', phone: '+8801700000202', district: 'পটুয়াখালী', upazila: 'দুমকি', location: { lat: 22.2486, lng: 90.3697 }, weeklyOffDays: ['fri'], active: true, codeLocked: true, version: 1 },
  { id: 'b3', code: 'BFL', name: { bn: 'বাউফল শাখা', en: 'Bauphal' }, address: 'বাউফল, পটুয়াখালী', phone: '+8801700000203', district: 'পটুয়াখালী', upazila: 'বাউফল', location: { lat: 22.3671, lng: 90.4437 }, weeklyOffDays: ['fri'], active: true, codeLocked: false, version: 1 },
];
const ref = (b: (typeof BRANCHES)[number]) => ({ id: b.id, code: b.code, name: b.name });

export const STAFF = Array.from({ length: 9 }, (_, i) => {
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

/** Typed in the new-customer form these trigger: the NID is taken (409), a member whose English name is the fail name gets one 500 per idempotency key. */
export const MOCK_TAKEN_NID = '1111111111';
export const MOCK_FAIL_NAME = 'Server Fail';
const CREATED = new Map<string, Record<string, unknown>>();
const FAILED = new Set<string>();
const listItem = (c: Cust) => ({
  ...samityFields(c.id), id: c.id, code: c.code, memberNo: c.memberNo, branch: c.branch, name: c.name, fatherName: c.fatherName, phone: c.phone, nidLast4: c.nidLast4,
  location: c.hasPin ? { status: 'ok', point: c.point } : { status: 'missing' }, status: c.status, payState: c.payState,
  totals: { activeLoans: c.payState === 'paidOff' ? 0 : 1, outstandingPoisha: c.outstanding, arrearsPoisha: c.arrears, daysOverdue: c.daysOverdue, maturedUnpaid: c.payState === 'bad', nextDueDate: addDays(today, c.payState === 'dueToday' ? 0 : 3), dueTodayPoisha: c.payState === 'dueToday' ? c.arrears : 0 },
  promiseCycle: { state: c.payState === 'missedMany' ? 'open' : 'none' }, activity: { visitedToday: false, paidThisMonthPoisha: Math.round(c.loanTotal * 0.05) },
  assignee: userRef(c.assignee), updatedAt: new Date().toISOString(),
});
export const loanOf = (c: Cust) => {
  // dates differ per member so lists can be sorted and filtered by them
  const n = Number(c.id.slice(2));
  const taken = addDays(today, -(40 + ((n * 13) % 260)));
  const maturity = c.payState === 'bad' ? addDays(today, -(10 + (n % 40))) : addDays(taken, 365);
  return {
  id: `l-${c.id}`, loanNo: `LN-${c.code}`, customerId: c.id, branchId: c.branch.id, openingReceivablePoisha: c.loanTotal, receivableAsOf: taken, principalPoisha: Math.round(c.loanTotal * 0.85), takenOn: taken, maturityDate: maturity,
  plan: { instalmentAmountPoisha: Math.round(c.loanTotal / 30), frequency: 'weekly', firstDueDate: addDays(taken, 7) }, adjustmentsPoisha: 0, paidPoisha: c.loanTotal - c.outstanding, outstandingPoisha: c.outstanding, arrearsPoisha: c.arrears,
  missedCount: c.payState === 'missedMany' ? 3 : c.payState === 'missedOne' ? 1 : 0, daysOverdue: c.daysOverdue, dueToday: c.payState === 'dueToday', matured: c.payState === 'bad', maturedUnpaid: c.payState === 'bad',
  status: c.payState === 'paidOff' ? 'paid_off' : 'active', version: 1, lastCollectionAt: new Date(Date.now() - 3 * 86400_000).toISOString(),
  };
};
const EXTRA_PHONES = new Map<string, { number: string; label: string; of: string; addedAt: string; addedBy: ReturnType<typeof userRef> }[]>();
const PIN_OVERRIDE = new Map<string, { lat: number; lng: number } | null>();
const customerDetail = (c: Cust) => {
  const i = Number(c.id.slice(2));
  const pin = PIN_OVERRIDE.has(c.id) ? PIN_OVERRIDE.get(c.id)! : c.hasPin ? c.point : null;
  const loans = [loanOf(c), ...extraLoans(c), ...(i % 4 === 1 ? [{ ...loanOf(c), id: `l2-${c.id}`, loanNo: `LN-${c.code}-A`, takenOn: addDays(today, -420), maturityDate: addDays(today, -60), status: 'paid_off', outstandingPoisha: 0, arrearsPoisha: 0, paidPoisha: c.loanTotal, missedCount: 0, daysOverdue: 0, dueToday: false, maturedUnpaid: false, plan: { instalmentAmountPoisha: Math.round(c.loanTotal / 30), frequency: 'weekly', firstDueDate: addDays(today, -413) } }] : [])];
  return {
    ...listItem(c), location: pin ? { status: 'ok', point: pin } : { status: 'missing' }, motherName: c.motherName, address: { line: 'বাজার রোড', village: VILLAGES[i % VILLAGES.length], union: 'সদর', upazila: c.branch.name.bn.replace(' শাখা', ''), district: 'পটুয়াখালী' }, nid: `19901234${String(10000 + i).padStart(5, '0')}`,
    note: i % 3 === 0 ? 'সপ্তাহের শুরুতে বাড়িতে পাওয়া যায়' : undefined,
    phones: [{ number: c.phone, label: 'self', of: 'customer' }, { number: '+8801800000011', label: 'spouse', of: 'guarantor', addedAt: addDays(today, -60) + 'T05:00:00.000Z', addedBy: userRef(OFFICE[2]!) }, ...(EXTRA_PHONES.get(c.id) ?? [])],
    guarantor: { name: `${BN_FIRST[(i + 2) % BN_FIRST.length]![0]} মিয়া`, phone: '+8801800000011', address: 'একই গ্রাম', relation: 'প্রতিবেশী' },
    loans, version: 1, createdAt: c.createdAt, createdBy: userRef(OFFICE[2]!),
  };
};
const findLoan = (id: string) => {
  const c = CUSTOMERS.find((x) => `l-${x.id}` === id || `l2-${x.id}` === id);
  return c ? { c, loan: customerDetail(c).loans.find((l) => l.id === id)! } : null;
};
const scheduleOf = (loan: ReturnType<typeof loanOf>) => {
  const n = 12;
  let left = loan.paidPoisha;
  const amt = loan.plan.instalmentAmountPoisha;
  const lines = Array.from({ length: n }, (_, k) => {
    const due = addDays(loan.plan.firstDueDate, k * 7);
    const paid = Math.max(0, Math.min(amt, left));
    left -= paid;
    const status = paid >= amt ? 'paid' : due < today ? (paid > 0 ? 'partial' : 'overdue') : due === today ? 'due' : 'upcoming';
    return { seq: k + 1, dueDate: due, amountPoisha: amt, paidPoisha: paid, status };
  });
  return { lines, expectedByTodayPoisha: lines.filter((x) => x.dueDate <= today).reduce((a, x) => a + x.amountPoisha, 0), arrearsPoisha: loan.arrearsPoisha, missedCount: loan.missedCount };
};

const visitsOf = (c: Cust) => {
  const i = Number(c.id.slice(2));
  const outcomes = ['paid', 'not_home', 'promised', 'refused', 'paid'];
  return Array.from({ length: 4 + (i % 3) }, (_, k) => {
    const u = STAFF[(i + k) % 8]!;
    const at = `${addDays(today, -3 - k * 6)}T0${4 + (k % 5)}:20:00.000Z`;
    return { id: `vis-${c.id}-${k}`, clientId: `vc-${c.id}-${k}`, customerId: c.id, user: userRef(u), checkInAt: at, outcome: outcomes[k % 5]!, note: k % 2 === 0 ? 'কিস্তির কথা বলা হলো' : undefined, geo: { lat: c.point.lat, lng: c.point.lng, accuracyM: 10, mock: false, at }, distanceToPinM: 12 + k * 40, flags: k === 3 ? ['far_from_pin'] : [], photos: [] };
  });
};
const notesOf = (c: Cust) => {
  const i = Number(c.id.slice(2));
  const cats = ['general', 'payment', 'complaint', 'family'];
  return Array.from({ length: 3 }, (_, k) => ({ id: `note-${c.id}-${k}`, clientId: `nc-${c.id}-${k}`, customerId: c.id, category: cats[(i + k) % 4]!, text: ['ছেলের পড়াশোনার খরচের কারণে এ সপ্তাহে দেরি হবে', 'পরের হাটবারে পুরো কিস্তি দেবেন বলেছেন', 'ঠিকানা বদলের কথা বলেছেন, যাচাই করতে হবে'][k]!, createdAt: `${addDays(today, -2 - k * 9)}T07:10:00.000Z`, createdBy: userRef(STAFF[(i + k) % 8]!) }));
};
const promisesOf = (c: Cust) => {
  const bad = c.payState === 'missedMany' || c.payState === 'bad';
  const mk = (k: number, status: string, offset: number, paid: number, followUpOf?: string) => ({ id: `pr-${c.id}-${k}`, clientId: `pc-${c.id}-${k}`, customerId: c.id, loanId: `l-${c.id}`, promisedDate: addDays(today, offset), promisedAmountPoisha: 300000, status, paidTowardPoisha: paid, attempt: k, note: k === 1 ? 'হাটের দিনে দেবেন' : undefined, ...(followUpOf ? { followUpOf } : {}), createdBy: userRef(STAFF[(Number(c.id.slice(2)) + k) % 8]!) });
  if (bad) return [mk(3, 'open', 4, 0, `pr-${c.id}-2`), mk(2, 'partially_kept', -9, 120000, `pr-${c.id}-1`), mk(1, 'broken', -20, 0), { ...mk(1, 'kept', -70, 300000), id: `pr-${c.id}-old`, clientId: `pcold-${c.id}`, attempt: 1 }];
  return c.payState === 'onTrack' ? [mk(1, 'kept', -14, 300000)] : [];
};
const pinProposals: Record<string, unknown>[] = [
  { id: 'pp-1', customerId: 'c-6', status: 'pending', point: { lat: 22.3702, lng: 90.4469 }, method: 'gps', accuracyM: 9, currentPoint: null, distanceM: 180, proposedBy: userRef(STAFF[1]!), createdAt: new Date(Date.now() - 3600_000).toISOString() },
  { id: 'pp-2', customerId: 'c-6', status: 'approved', point: { lat: 22.3671, lng: 90.4437 }, method: 'map', createdAt: new Date(Date.now() - 20 * 86400_000).toISOString(), proposedBy: userRef(STAFF[2]!), decidedBy: userRef(OFFICE[2]!), decidedAt: new Date(Date.now() - 19 * 86400_000).toISOString() },
  { id: 'pp-3', customerId: 'c-6', status: 'rejected', point: { lat: 22.39, lng: 90.47 }, method: 'gps', accuracyM: 60, createdAt: new Date(Date.now() - 40 * 86400_000).toISOString(), proposedBy: userRef(STAFF[1]!), decidedBy: userRef(OFFICE[2]!), decidedAt: new Date(Date.now() - 39 * 86400_000).toISOString(), reason: 'দূরত্ব বেশি, আবার পাঠান' },
];
const historyOf = (c: Cust) => {
  const day = (n: number) => new Date(Date.now() - n * 86400_000).toISOString();
  return [
    ...samityHistoryOf(c.id),
    { id: `h-${c.id}-4`, at: day(1), actor: { id: 'u-bm1' }, action: 'field.assigneeId', before: STAFF[0]!.id, after: c.assignee.id },
    { id: `h-${c.id}-3`, at: day(6), actor: { id: 'u-am' }, action: 'field.location', before: null, after: { lat: c.point.lat, lng: c.point.lng } },
    { id: `h-${c.id}-2`, at: day(14), actor: { id: 'u-bm1' }, action: 'field.fatherName', before: 'আবদুল মিয়া', after: c.fatherName },
    { id: `h-${c.id}-1`, at: day(30), actor: { id: 'u-bm1' }, action: 'field.branchId', before: 'b2', after: c.branch.id },
  ];
};
const timelineOf = (c: Cust) => [
  ...historyOf(c).map((h) => ({ kind: 'edit', at: h.at, ref: h.id, summary: h.action })),
  { kind: 'loan_event', at: loanOf(c).takenOn + 'T04:00:00.000Z', ref: `l-${c.id}`, summary: `loan.created LN-${c.code}` },
  { kind: 'adjustment', at: new Date(Date.now() - 12 * 86400_000).toISOString(), ref: `adj-${c.id}`, summary: 'adjustment -50000' },
];

let collectionSeq = 0;
// Collections: several collectors (uneven, so the staff view has a ranking), methods, statuses and flags. A private
// generator keeps the shared seed stream (and so the other mock data) unchanged. Like the contract, a row has the
// member's id only; the page looks the member up.
let cseed = 7;
const crnd = () => ((cseed = (cseed * 1103515245 + 12345) % 2147483648) / 2147483648);
const cint = (a: number, b: number) => a + Math.floor(crnd() * (b - a + 1));
const COLLECTOR_POOL = [0, 0, 0, 0, 1, 1, 1, 2, 2, 3, 3, 3, 4, 5, 6, 7];
const METHOD_POOL = ['cash', 'cash', 'cash', 'cash', 'bkash', 'bkash', 'nagad', 'rocket', 'bank_transfer'];
const FLAG_SETS: string[][] = [[], [], [], [], [], [], [], ['no_location'], ['same_day_repeat'], ['far_from_pin'], ['late_sync'], ['large_amount'], ['mock_location', 'far_from_pin']];
let c6Base = 0;
export const COLLECTIONS = Array.from({ length: 320 }, (_, i) => {
  // the member-detail page (c-6) expects exactly two of these plus its own nine rows, so later hits move to the next member
  let ci = (i * 7) % CUSTOMERS.length;
  if (ci === 5 && ++c6Base > 2) ci = 6;
  const c = CUSTOMERS[ci]!;
  const u = STAFF[COLLECTOR_POOL[cint(0, COLLECTOR_POOL.length - 1)]!]!;
  const day = addDays(today, -Math.floor(i / 26));
  const amt = [500, 1000, 1500, 2000, 3000, 5000][cint(0, 5)]! * 100;
  const roll = i % 37;
  const status = roll === 5 ? 'conflict' : roll === 9 ? 'voided' : roll === 13 ? 'resolved_applied' : roll === 21 ? 'resolved_refunded' : roll === 29 ? 'resolved_voided' : roll % 4 === 0 ? 'verified' : 'received';
  const counted = status === 'received' || status === 'verified' || status === 'resolved_applied';
  const flags = FLAG_SETS[cint(0, FLAG_SETS.length - 1)]!;
  collectionSeq += 1;
  const rec = `${day}T0${cint(3, 9)}:${String(cint(0, 59)).padStart(2, '0')}:00.000Z`;
  return {
    id: `col-${i + 1}`, clientId: `cl-${i + 1}`, customerId: c.id, customer: { id: c.id, name: c.name, code: c.code }, loanId: `l-${c.id}`, branchId: c.branch.id, collector: { ...userRef(u), employeeCode: u.employeeCode }, amountPoisha: amt, method: METHOD_POOL[cint(0, METHOD_POOL.length - 1)]!,
    receiptNo: `${c.branch.code}-${day.replaceAll('-', '')}-${String(collectionSeq).padStart(4, '0')}`, recordedAt: rec, deviceTime: rec, receivedAt: `${day}T10:10:00.000Z`, businessDate: day,
    status, counted, conflictCode: status === 'conflict' ? 'LOAN_CLOSED' : undefined, flags: status === 'conflict' ? [] : flags, outstandingAfterPoisha: Math.max(0, c.outstanding - amt),
    geo: flags.includes('no_location') ? undefined : { lat: c.point.lat, lng: c.point.lng, accuracyM: 12, mock: false, at: rec },
    ...(status === 'voided' ? { void: { by: userRef(OFFICE[2]!), at: `${day}T11:00:00.000Z`, reason: 'ভুল গ্রাহকের নামে' } } : {}),
  } as Record<string, unknown> & { id: string; customerId: string; branchId: string; collector: ReturnType<typeof userRef> & { employeeCode: string }; amountPoisha: number; method: string; status: string; counted: boolean; flags: string[]; businessDate: string; recordedAt: string; receiptNo: string };
}).sort((a, b) => (a.recordedAt < b.recordedAt ? 1 : -1));

for (let k = 0; k < 9; k++) {
  const c = CUSTOMERS[5]!;
  const day = addDays(today, -2 - k * 7);
  collectionSeq += 1;
  COLLECTIONS.push({ ...COLLECTIONS[k]!, id: `col-c6-${k}`, clientId: `clc6-${k}`, customerId: c.id, customer: { id: c.id, name: c.name, code: c.code }, loanId: `l-${c.id}`, branchId: c.branch.id, amountPoisha: (k === 4 ? 0 : [1000, 2000, 1500][k % 3]!) * 100 || 100000, receiptNo: `${c.branch.code}-${day.replaceAll('-', '')}-9${String(k).padStart(3, '0')}`, recordedAt: `${day}T05:30:00.000Z`, businessDate: day, status: k === 4 ? 'voided' : k === 6 ? 'verified' : 'received', counted: k !== 4, flags: k === 2 ? ['late_sync'] : [], conflictCode: undefined, ...(k === 4 ? { void: { by: userRef(OFFICE[2]!), at: `${day}T11:00:00.000Z`, reason: 'ভুল গ্রাহকের নামে' } } : {}) });
}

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

const PERMS = ['mf.place.view', 'mf.place.create', 'mf.place.manage', 'mf.user.view', 'mf.user.manage', 'mf.rbac.view', 'mf.rbac.manage', 'mf.branch.view', 'mf.branch.manage', 'mf.samity.view', 'mf.samity.manage', 'mf.settings.manage', 'mf.flag.manage', 'mf.device.manage', 'mf.customer.view', 'mf.customer.create', 'mf.customer.edit', 'mf.customer.nid.view', 'mf.customer.phone.manage', 'mf.customer.export', 'mf.loan.view', 'mf.loan.manage', 'mf.loan.adjust', 'mf.pin.approve', 'mf.collection.view', 'mf.collection.void', 'mf.collection.resolve', 'mf.visit.view', 'mf.note.view', 'mf.promise.view', 'mf.attendance.view', 'mf.attendance.manage', 'mf.location.view', 'mf.location.history.view', 'mf.report.view', 'mf.report.export', 'mf.inbox.view', 'mf.notice.broadcast', 'mf.audit.view', 'mf.cash.view', 'mf.promise.create', 'mf.promise.resolve'];
const FLAGS = Object.fromEntries(['customers', 'collections', 'visits', 'promises', 'attendance', 'location', 'notifications', 'reports', 'inbox', 'cash'].map((k) => [`mf.module.${k}`, true]));
export const ME = { id: 'u-sa', name: { bn: 'মালিক', en: 'Owner' }, role: 'mf_super_admin', branches: BRANCHES.map(ref), homeBranchId: 'b1', permissions: PERMS, flags: FLAGS, attendanceRequired: false, mustChangePassword: false, locale: 'bn', digits: 'bn', linkedFos: true };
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

// ---- notices (FR-MF-185/186): the sent list with sender, priority, expiry, audience and read counts ------------------
interface MockNotice { id: string; title: { bn: string; en: string }; body: { bn: string; en: string }; branchIds: string[]; roles: string[]; userIds: string[]; requireAck: boolean; priority: 'normal' | 'important' | 'urgent'; expiresAt: string | null; createdBy: { id: string; name: { bn: string; en: string } }; createdAt: string; recipientIds: string[]; acks: Record<string, string> }
const recipientsFor = (branchIds: string[], roles: string[], userIds: string[]) =>
  USERS.filter((u) => u.active && (userIds.length ? userIds.includes(u.id) : (!branchIds.length || u.branchIds.some((b) => branchIds.includes(b))) && (!roles.length || roles.includes(u.role))));
const NOTICES: MockNotice[] = [];
const seedNotice = (minutesAgo: number, by: (typeof OFFICE)[number], o: { title: [string, string]; body: [string, string]; branchIds?: string[]; roles?: string[]; userIds?: string[]; requireAck?: boolean; priority?: MockNotice['priority']; expireInDays?: number; read: number }) => {
  const recipients = recipientsFor(o.branchIds ?? [], o.roles ?? [], o.userIds ?? []);
  const at = Date.now() - minutesAgo * 60_000;
  NOTICES.push({
    id: `n-${NOTICES.length + 1}`, title: { bn: o.title[0], en: o.title[1] }, body: { bn: o.body[0], en: o.body[1] }, branchIds: o.branchIds ?? [], roles: o.roles ?? [], userIds: o.userIds ?? [], requireAck: !!o.requireAck, priority: o.priority ?? 'normal',
    expiresAt: o.expireInDays == null ? null : new Date(at + o.expireInDays * 86400_000).toISOString(), createdBy: { id: by.id, name: by.name }, createdAt: new Date(at).toISOString(), recipientIds: recipients.map((u) => u.id),
    acks: Object.fromEntries(recipients.slice(0, o.read).map((u, i) => [u.id, new Date(at + (i + 2) * 17 * 60_000).toISOString()])),
  });
};
seedNotice(25, OFFICE[2]!, { title: ['আজ বিকেলে জরুরি সভা', 'Urgent meeting this afternoon'], body: ['আজ বিকাল ৪টায় গলাচিপা শাখায় সব কর্মী উপস্থিত থাকবেন। আদায়ের হিসাব সঙ্গে আনুন।', 'All staff to be at the Galachipa branch at 4 pm today. Bring your collection sheets.'], branchIds: ['b1'], requireAck: true, priority: 'urgent', expireInDays: 1, read: 1 });
seedNotice(190, OFFICE[1]!, { title: ['সাপ্তাহিক আদায়ের লক্ষ্য', 'Weekly collection target'], body: ['এই সপ্তাহে প্রত্যেক কর্মী কমপক্ষে ৯০% কিস্তি আদায়ের চেষ্টা করুন। পিছিয়ে থাকা সদস্যদের আগে দেখা করুন।', 'Aim to collect at least 90% of due instalments this week. Visit lagging members first.'], requireAck: true, priority: 'important', expireInDays: 6, read: 5 });
seedNotice(60 * 30, OFFICE[0]!, { title: ['বিকাশ ও নগদে আদায়ের নিয়ম', 'Rules for bKash and Nagad collections'], body: ['মোবাইল ব্যাংকিংয়ে আদায় হলে ট্রানজেকশন নম্বর রসিদে লিখুন। নম্বর ছাড়া আদায় গ্রহণ করা হবে না।', 'Write the transaction number on the receipt for mobile-banking payments. Collections without it will not be accepted.'], roles: ['mf_field_staff'], requireAck: true, priority: 'important', read: 8 });
seedNotice(60 * 52, OFFICE[1]!, { title: ['ঈদের ছুটির সূচি', 'Eid holiday schedule'], body: ['ঈদ উপলক্ষে ২৮ থেকে ৩০ তারিখ পর্যন্ত সব শাখা বন্ধ থাকবে। ছুটির আগে সব আদায় জমা দিন।', 'All branches are closed from the 28th to the 30th for Eid. Deposit every collection before the break.'], priority: 'normal', read: 7 });
seedNotice(60 * 80, OFFICE[2]!, { title: ['নতুন ফোন অ্যাপ আপডেট', 'New phone app update'], body: ['প্লে স্টোর থেকে অ্যাপের নতুন সংস্করণ নামিয়ে নিন। পুরোনো সংস্করণ সোমবার থেকে বন্ধ হবে।', 'Install the new app version from the store. The old version stops working on Monday.'], branchIds: ['b1', 'b2'], roles: ['mf_field_staff'], priority: 'normal', read: 3 });
seedNotice(60 * 24 * 6, OFFICE[0]!, { title: ['দুমকি শাখার ব্যবস্থাপকদের বৈঠক', 'Dumki branch managers meeting'], body: ['দুমকি শাখার ব্যবস্থাপক ও এলাকা ব্যবস্থাপক বৈঠকে আসুন।', 'Dumki branch manager and area manager to attend the meeting.'], branchIds: ['b2'], roles: ['mf_branch_manager', 'mf_area_manager'], priority: 'important', expireInDays: 2, read: 1 });
seedNotice(60 * 24 * 9, OFFICE[1]!, { title: ['তিনজন কর্মীর প্রশিক্ষণ', 'Training for three staff'], body: ['রহিম, সালমা ও জামালকে সোমবার সকাল ১০টায় প্রশিক্ষণে আসতে বলা হলো।', 'Rahim, Salma and Jamal are asked to attend training on Monday at 10 am.'], userIds: ['u-fs-1', 'u-fs-2', 'u-fs-3'], requireAck: true, priority: 'normal', read: 3 });
seedNotice(60 * 24 * 21, OFFICE[0]!, { title: ['গত মাসের সেরা আদায়কারী', 'Top collectors of last month'], body: ['গত মাসে সবচেয়ে বেশি আদায়কারী কর্মীদের অভিনন্দন।', 'Congratulations to last month’s top collectors.'], priority: 'normal', read: 11 });
const mockNoticeDto = (n: MockNotice) => ({ id: n.id, title: n.title, body: n.body, branchIds: n.branchIds, roles: n.roles, userIds: n.userIds, requireAck: n.requireAck, priority: n.priority, expiresAt: n.expiresAt, createdBy: n.createdBy, createdAt: n.createdAt, acked: false, recipientCount: n.recipientIds.length, ackCount: Object.keys(n.acks).length });
const noticeHandlers = [
  http.get(`${BASE}/notices`, async () => { await delay(120); return HttpResponse.json({ items: NOTICES.slice().sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1)).map(mockNoticeDto) }); }),
  http.post(`${BASE}/notices`, async ({ request }) => {
    const b = (await request.json()) as { title?: { bn?: string; en?: string }; body?: { bn?: string; en?: string }; branchIds?: string[]; roles?: string[]; userIds?: string[]; requireAck?: boolean; priority?: MockNotice['priority']; expiresAt?: string | null };
    if (!b.title?.bn?.trim() || !b.body?.bn?.trim()) return problem(400, 'VALIDATION_FAILED', 'Bangla title and body are required');
    const recipients = recipientsFor(b.branchIds ?? [], b.roles ?? [], b.userIds ?? []);
    if (!recipients.length) return problem(422, 'BUSINESS_RULE', 'Nobody would receive this notice');
    await delay(300);
    const n: MockNotice = { id: `n-${NOTICES.length + 1}`, title: { bn: b.title.bn.trim(), en: b.title.en?.trim() || b.title.bn.trim() }, body: { bn: b.body.bn.trim(), en: b.body.en?.trim() || b.body.bn.trim() }, branchIds: b.branchIds ?? [], roles: b.roles ?? [], userIds: b.userIds ?? [], requireAck: !!b.requireAck, priority: b.priority ?? 'normal', expiresAt: b.expiresAt ?? null, createdBy: { id: ME.id, name: ME.name }, createdAt: new Date().toISOString(), recipientIds: recipients.map((u) => u.id), acks: {} };
    NOTICES.push(n);
    return HttpResponse.json(mockNoticeDto(n), { status: 201 });
  }),
  http.get(`${BASE}/notices/:id/recipients`, ({ params }) => {
    const n = NOTICES.find((x) => x.id === params.id);
    if (!n) return problem(404, 'NOT_FOUND', 'Notice not found');
    const items = n.recipientIds.map((id) => { const u = USERS.find((x) => x.id === id)!; return { userId: id, name: u.name, employeeCode: u.employeeCode, role: u.role, branchIds: u.branchIds, acked: !!n.acks[id], ...(n.acks[id] ? { ackedAt: n.acks[id] } : {}) }; });
    return HttpResponse.json({ items });
  }),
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
// ---- settings: one value of every type in field-api's catalog (string, bool, int, enum, list, json), some changed and some per branch
type SType = 'string' | 'bool' | 'int' | 'enum' | 'list' | 'json';
const SHIFT0 = { start: '09:00', end: '17:00', weeklyOff: ['fri'], lateGraceMin: 15, breakLimitMin: 60 };
// key, type, default, enum, branch-overridable (mirrors field-api microfinance/catalog.ts)
const SETTINGS: { key: string; type: SType; default: unknown; enum?: string[]; branch?: boolean }[] = ([
  ['mf.org.nameBn', 'string', 'আশার আলো সার্বিক গ্রাম উন্নয়ন সমবায় সমিতি লিঃ'], ['mf.org.nameEn', 'string', 'Ashar Alo Sarbik Gram Unnayan Samabay Samity Ltd.'], ['mf.org.registrationNo', 'string', ''], ['mf.org.hotline', 'string', ''],
  ['mf.customers.staffVisibility', 'enum', 'branch', ['branch', 'assigned'], true], ['mf.customers.nidMask', 'bool', true], ['mf.customers.nidRequired', 'bool', true], ['mf.customers.samityRequired', 'bool', false], ['mf.customers.photoEnabled', 'bool', false],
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
  ...mfListsHandlers,
  ...memberSamityHandlers,
  ...mfAttendanceHandlers(USERS, BRANCHES),
  ...noticeHandlers,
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
    return HttpResponse.json({ items: items.map(withSamities), nextCursor: null, total: items.length });
  }),

  http.post(`${BASE}/users`, async ({ request }) => {
    const b = (await request.json()) as Record<string, unknown>;
    const bad = checkUserSamities(b.branchIds as string[], b.samityIds);
    if (bad) return bad;
    const u = { id: `u-new-${USERS.length + 1}`, active: true, linkedFosUserId: null, lastLoginAt: null, shiftId: null, weeklyOffDays: null, ...b } as unknown as (typeof USERS)[number];
    USERS.push(u);
    return HttpResponse.json({ user: u, temporaryPassword: 'Tmp-Pass-123' }, { status: 201 });
  }),
  http.patch(`${BASE}/users/:id`, async ({ request, params }) => {
    const u = USERS.find((x) => x.id === params.id);
    if (!u) return problem(404, 'NOT_FOUND', 'User not found');
    const body = (await request.json()) as { branchIds?: string[]; samityIds?: unknown };
    const bad = checkUserSamities(body.branchIds ?? u.branchIds, body.samityIds);
    if (bad) return bad;
    Object.assign(u, body);
    pruneUserSamities(u);
    return HttpResponse.json(withSamities(u));
  }),
  http.post(`${BASE}/users/:id/:action`, ({ params }) => {
    const u = USERS.find((x) => x.id === params.id);
    if (!u) return problem(404, 'NOT_FOUND', 'User not found');
    if (params.action === 'deactivate') u.active = false;
    if (params.action === 'activate') u.active = true;
    return params.action === 'reset-password' ? HttpResponse.json({ temporaryPassword: 'Tmp-Pass-456' }) : new HttpResponse(null, { status: 204 });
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
    if (q.get('status')) rows = rows.filter((c) => c.status === q.get('status'));
    if (q.get('assigneeId')) rows = rows.filter((c) => c.assignee.id === q.get('assigneeId'));
    rows = rows.filter((c) => samityMatches(c.id, q.get('samityId')));
    if (q.get('q')) { const s = q.get('q')!.toLowerCase(); rows = rows.filter((c) => `${c.name.bn} ${c.name.en} ${c.code} ${c.phone} ${c.fatherName}`.toLowerCase().includes(s) || samityCodeHas(c.id, s)); }
    const sort = q.get('sort');
    if (sort === '-daysOverdue') rows.sort((a, b) => b.daysOverdue - a.daysOverdue);
    else if (sort === '-outstandingPoisha') rows.sort((a, b) => b.outstanding - a.outstanding);
    else if (sort === 'maturityDate') rows.sort((a, b) => (a.payState === 'dueToday' ? 0 : 3) - (b.payState === 'dueToday' ? 0 : 3));
    else if (sort === 'name') rows.sort((a, b) => a.name.bn.localeCompare(b.name.bn, 'bn'));
    const { slice, nextCursor } = page(rows, q);
    const out: Record<string, unknown> = { items: slice.map(listItem), nextCursor };
    if (q.get('includeTotal')) { out.total = rows.length; out.totals = { customers: rows.length, outstandingPoisha: rows.reduce((s, c) => s + c.outstanding, 0), arrearsPoisha: rows.reduce((s, c) => s + c.arrears, 0) }; }
    return HttpResponse.json(out);
  }),
  // add a member (FR-MF-040/041): duplicate check by NID / mobile, create with an idempotency key, one scripted server failure
  http.post(`${BASE}/customers/duplicates-check`, async ({ request }) => {
    await delay(150);
    const b = (await request.json()) as { nid?: string; phone?: string; guarantorPhone?: string };
    const last10 = (x?: string) => (x ?? '').replace(/\D/g, '').slice(-10);
    const hit = (x?: string) => (last10(x).length === 10 ? CUSTOMERS.filter((c) => last10(c.phone) === last10(x)).slice(0, 2) : []);
    const phones = [...hit(b.phone), ...hit(b.guarantorPhone)];
    return HttpResponse.json({ nidTaken: (b.nid ?? '') === MOCK_TAKEN_NID, phoneMatches: phones.map(listItem) });
  }),
  http.post(`${BASE}/customers`, async ({ request }) => {
    await delay(500);
    const key = request.headers.get('idempotency-key') ?? '';
    const b = (await request.json()) as { branchId: string; samityId?: string | null; name: { bn: string; en?: string }; fatherName?: string; motherName?: string; phone: string; nid?: string; guarantor?: { name?: string; phone?: string; address?: string; relation?: string }; loan: { openingReceivablePoisha: number; takenOn: string; maturityDate: string; bookLoanNo?: string; plan?: { instalmentAmountPoisha: number; frequency: string; firstDueDate?: string } } };
    (globalThis as { __mfLastCreate?: unknown }).__mfLastCreate = b; // lets e2e check what the form sent (the service worker hides the body from Playwright)
    if (CREATED.has(key)) return HttpResponse.json(CREATED.get(key), { status: 200 }); // replay: the same member, never a second one
    if (b.name.en === MOCK_FAIL_NAME && !FAILED.has(key)) {
      FAILED.add(key);
      return HttpResponse.json({ code: 'INTERNAL', status: 500, title: 'Server error', requestId: 'req-mock-5xx-0001' }, { status: 500 });
    }
    if (b.nid === MOCK_TAKEN_NID) return problem(409, 'NID_DUPLICATE', 'NID already in use');
    const sp = samityProblem(b.branchId, b.samityId, settingValues['mf.customers.samityRequired'] === true);
    if (sp) return sp;
    const br = BRANCHES.find((x) => x.id === b.branchId);
    if (!br) return problem(422, 'VALIDATION_FAILED', 'Unknown branch');
    const n = CUSTOMERS.length + 1;
    const c: Cust = { ...CUSTOMERS[0]!, id: `c-${n}`, code: `${br.code}-${String(100000 + n).slice(1)}`, memberNo: `M-${2000 + n}`, branch: ref(br), name: { bn: b.name.bn, en: b.name.en ?? '' }, fatherName: b.fatherName ?? '', motherName: b.motherName ?? '', phone: b.phone, nidLast4: (b.nid ?? '0000').slice(-4), hasPin: false, status: 'active', payState: 'onTrack', outstanding: b.loan.openingReceivablePoisha, arrears: 0, daysOverdue: 0, loanTotal: b.loan.openingReceivablePoisha, createdAt: new Date().toISOString() };
    CUSTOMERS.unshift(c);
    setMemberSamity(c.id, b.samityId ?? null);
    const out = { ...customerDetail(c), loans: [{ ...loanOf(c), loanNo: `LN-${c.code}`, openingReceivablePoisha: b.loan.openingReceivablePoisha, takenOn: b.loan.takenOn, maturityDate: b.loan.maturityDate, ...(b.loan.bookLoanNo ? { bookLoanNo: b.loan.bookLoanNo } : {}), plan: b.loan.plan }], warnings: [] };
    CREATED.set(key, out);
    return HttpResponse.json(out, { status: 201 });
  }),
  http.get(`${BASE}/customers/:id/timeline`, ({ params }) => { const c = CUSTOMERS.find((x) => x.id === params.id); return c ? HttpResponse.json({ items: timelineOf(c), nextCursor: null }) : problem(404, 'NOT_FOUND', 'Customer not found'); }),
  http.get(`${BASE}/customers/:id/history`, ({ params }) => { const c = CUSTOMERS.find((x) => x.id === params.id); return c ? HttpResponse.json({ items: historyOf(c) }) : problem(404, 'NOT_FOUND', 'Customer not found'); }),
  http.get(`${BASE}/customers/:id/notes`, ({ params }) => { const c = CUSTOMERS.find((x) => x.id === params.id); return c ? HttpResponse.json({ items: notesOf(c), nextCursor: null }) : problem(404, 'NOT_FOUND', 'Customer not found'); }),
  http.post(`${BASE}/customers/:id/phones`, async ({ params, request }) => {
    const c = CUSTOMERS.find((x) => x.id === params.id);
    if (!c) return problem(404, 'NOT_FOUND', 'Customer not found');
    const b = (await request.json()) as { numbers: { number: string; label: string; of: string }[] };
    EXTRA_PHONES.set(c.id, [...(EXTRA_PHONES.get(c.id) ?? []), ...b.numbers.map((n) => ({ ...n, addedAt: new Date().toISOString(), addedBy: userRef(OFFICE[0]!) }))]);
    return HttpResponse.json(customerDetail(c));
  }),
  http.delete(`${BASE}/customers/:id/phones/:number`, ({ params }) => {
    const c = CUSTOMERS.find((x) => x.id === params.id);
    if (!c) return problem(404, 'NOT_FOUND', 'Customer not found');
    const n = decodeURIComponent(String(params.number));
    EXTRA_PHONES.set(c.id, (EXTRA_PHONES.get(c.id) ?? []).filter((p) => p.number !== n));
    return HttpResponse.json(customerDetail(c));
  }),
  http.put(`${BASE}/customers/:id/assignee`, async ({ params, request }) => {
    const c = CUSTOMERS.find((x) => x.id === params.id);
    if (!c) return problem(404, 'NOT_FOUND', 'Customer not found');
    const { assigneeId } = (await request.json()) as { assigneeId: string | null };
    c.assignee = STAFF.find((u) => u.id === assigneeId) ?? c.assignee;
    return HttpResponse.json(customerDetail(c));
  }),
  http.post(`${BASE}/customers/:id/location`, async ({ params, request }) => {
    const c = CUSTOMERS.find((x) => x.id === params.id);
    if (!c) return problem(404, 'NOT_FOUND', 'Customer not found');
    PIN_OVERRIDE.set(c.id, (await request.json()) as { lat: number; lng: number });
    return HttpResponse.json({ location: PIN_OVERRIDE.get(c.id) });
  }),
  http.delete(`${BASE}/customers/:id/location`, ({ params }) => { PIN_OVERRIDE.set(String(params.id), null); return HttpResponse.json({ location: null }); }),
  http.post(`${BASE}/customers/:id/close`, ({ params }) => { const c = CUSTOMERS.find((x) => x.id === params.id); if (!c) return problem(404, 'NOT_FOUND', 'Customer not found'); c.status = 'closed'; return HttpResponse.json(customerDetail(c)); }),
  http.post(`${BASE}/customers/:id/reopen`, ({ params }) => { const c = CUSTOMERS.find((x) => x.id === params.id); if (!c) return problem(404, 'NOT_FOUND', 'Customer not found'); c.status = 'active'; return HttpResponse.json(customerDetail(c)); }),
  http.patch(`${BASE}/customers/:id`, async ({ params, request }) => {
    const c = CUSTOMERS.find((x) => x.id === params.id);
    if (!c) return problem(404, 'NOT_FOUND', 'Customer not found');
    const b = (await request.json()) as { name?: { bn: string; en?: string }; fatherName?: string; motherName?: string; samityId?: string | null };
    if (b.samityId !== undefined) {
      const sp = samityProblem(c.branch.id, b.samityId, settingValues['mf.customers.samityRequired'] === true);
      if (sp) return sp;
      recordSamityChange(c.id, samityFields(c.id).samityId, b.samityId);
      setMemberSamity(c.id, b.samityId);
    }
    if (b.name) c.name = { bn: b.name.bn, en: b.name.en ?? c.name.en };
    if (b.fatherName) c.fatherName = b.fatherName;
    if (b.motherName) c.motherName = b.motherName;
    return HttpResponse.json(customerDetail(c));
  }),
  http.get(`${BASE}/pin-proposals`, () => HttpResponse.json({ items: pinProposals })),
  http.post(`${BASE}/pin-proposals/:id/decision`, async ({ params, request }) => {
    const p = pinProposals.find((x) => x.id === params.id);
    if (!p) return problem(404, 'NOT_FOUND', 'Proposal not found');
    const b = (await request.json()) as { decision: string; reason?: string };
    Object.assign(p, { status: b.decision === 'approve' ? 'approved' : 'rejected', decidedBy: userRef(OFFICE[0]!), decidedAt: new Date().toISOString(), ...(b.reason ? { reason: b.reason } : {}) });
    return HttpResponse.json(p);
  }),
  http.get(`${BASE}/visits`, ({ request }) => { const id = new URL(request.url).searchParams.get('customerId'); const c = CUSTOMERS.find((x) => x.id === id); return HttpResponse.json({ items: c ? visitsOf(c) : [], nextCursor: null }); }),
  http.get(`${BASE}/promises`, ({ request }) => { const id = new URL(request.url).searchParams.get('customerId'); const c = CUSTOMERS.find((x) => x.id === id); return HttpResponse.json({ items: c ? promisesOf(c) : [], nextCursor: null }); }),
  http.get(`${BASE}/loans/:id/schedule`, ({ params }) => { const f = findLoan(String(params.id)); return f ? HttpResponse.json(scheduleOf(f.loan as ReturnType<typeof loanOf>)) : problem(404, 'NOT_FOUND', 'Loan not found'); }),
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
    const f = findLoan(String(params.id));
    return f ? HttpResponse.json({ ...f.loan, adjustments: [], collections: COLLECTIONS.filter((x) => x.customerId === f.c.id).slice(0, 50) }) : problem(404, 'NOT_FOUND', 'Loan not found');
  }),

  http.get(`${BASE}/collections/conflicts`, ({ request }) => {
    const { slice, nextCursor } = page(COLLECTIONS.filter((c) => c.status === 'conflict'), new URL(request.url).searchParams);
    return HttpResponse.json({ items: slice, nextCursor });
  }),
  http.get(`${BASE}/collections`, async ({ request }) => {
    await delay(120);
    const q = new URL(request.url).searchParams;
    const rows = COLLECTIONS.filter((c) => (['status', 'method', 'branchId', 'customerId'] as const).every((k) => !q.get(k) || c[k] === q.get(k))
      && (!q.get('collectorId') || c.collector.id === q.get('collectorId')) && (!q.get('flag') || c.flags.includes(q.get('flag')!))
      && (!q.get('from') || c.businessDate >= q.get('from')!) && (!q.get('to') || c.businessDate <= q.get('to')!));
    const { slice, nextCursor } = page(rows, q);
    const byMethod: Record<string, number> = {}, byCollector: Record<string, number> = {};
    for (const c of rows.filter((x) => x.counted)) { byMethod[c.method] = (byMethod[c.method] ?? 0) + c.amountPoisha; byCollector[c.collector.id] = (byCollector[c.collector.id] ?? 0) + c.amountPoisha; }
    return HttpResponse.json({ items: slice, nextCursor, totals: { countedPoisha: Object.values(byMethod).reduce((a, b) => a + b, 0), byMethod, byCollector } });
  }),
  http.get(`${BASE}/collections/:id`, ({ params }) => {
    const c = COLLECTIONS.find((x) => x.id === params.id);
    return c ? HttpResponse.json(c) : problem(404, 'NOT_FOUND', 'Collection not found');
  }),
  http.post(`${BASE}/collections/:id/void`, async ({ request, params }) => {
    const c = COLLECTIONS.find((x) => x.id === params.id);
    if (!c) return problem(404, 'NOT_FOUND', 'Collection not found');
    const b = (await request.json()) as { reason: string };
    Object.assign(c, { status: 'voided', counted: false, void: { by: userRef(OFFICE[0]!), at: new Date().toISOString(), reason: b.reason } });
    return HttpResponse.json(c);
  }),
  http.post(`${BASE}/collections/:id/resolve`, async ({ request, params }) => {
    const c = COLLECTIONS.find((x) => x.id === params.id);
    if (!c) return problem(404, 'NOT_FOUND', 'Collection not found');
    const b = (await request.json()) as { action: string; note: string };
    const to = ({ apply_anyway: 'resolved_applied', apply_to_loan: 'resolved_applied', refund: 'resolved_refunded', void: 'resolved_voided' } as Record<string, string>)[b.action]!;
    Object.assign(c, { status: to, counted: to === 'resolved_applied', conflictCode: undefined, resolution: { action: b.action, by: userRef(OFFICE[0]!), at: new Date().toISOString(), note: b.note } });
    return HttpResponse.json(c);
  }),
  http.get(`${BASE}/reports/collections`, ({ request }) => {
    const q = new URL(request.url).searchParams;
    const g = q.get('groupBy') ?? 'day';
    const rows = COLLECTIONS.filter((c) => c.counted && (!q.get('from') || c.businessDate >= q.get('from')!) && (!q.get('to') || c.businessDate <= q.get('to')!) && (!q.get('branchId') || c.branchId === q.get('branchId')));
    const m = new Map<string, { key: string; name?: unknown; count: number; totalPoisha: number }>();
    for (const c of rows) {
      const k = g === 'staff' ? c.collector.id : g === 'method' ? c.method : c.businessDate;
      const v = m.get(k) ?? { key: k, ...(g === 'staff' ? { name: c.collector.name } : {}), count: 0, totalPoisha: 0 };
      v.count += 1; v.totalPoisha += c.amountPoisha; m.set(k, v);
    }
    const items = [...m.values()];
    return HttpResponse.json({ from: q.get('from'), to: q.get('to'), groupBy: g, totals: { count: rows.length, totalPoisha: rows.reduce((s, c) => s + c.amountPoisha, 0) }, items, rows: items });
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
