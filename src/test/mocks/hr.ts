/**
 * Mock of field-api's ERP HR answers (contract 1.59.0, FR-HR-001..006), deterministic per person and month, for the
 * admin's ERP HR screens (FR-W-081). Owner rules as the ERP applies them: per day = gross ÷ 30, absent −1 day, big late
 * = half day, 3 small lates = 1 day, off-day duty (in before 16:00 on a weekly off) = +৳300 or the person's own rate,
 * overtime on an off day after 21:00. One total target per person; achievement per branch.
 */
import type { components, paths } from '@/shared/api/schema';
import * as db from './db';

type S = components['schemas'];
type HrSettings = paths['/hr/settings']['get']['responses'][200]['content']['application/json'];

function hash(s: string): number {
  let h = 2166136261;
  for (const ch of s) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  return h;
}
const rnd = (s: string) => (hash(s) % 10_000) / 10_000;
const daysIn = (month: string) => new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0)).getUTCDate();
const weekday = (d: string) => new Date(`${d}T00:00:00Z`).getUTCDay();
const fetchedAt = () => new Date(Date.now() - 4 * 60_000).toISOString();

/** ERP rules per employee (userId → override) and per branch (FOS branch id → rule). */
export const empRules = new Map<string, { shift?: { start: string; end: string; graceMin: number | null }; weeklyOffs?: number[]; rate?: string }>();
const BRANCH_SHIFT: Record<number, { start: string; end: string; graceMin: number | null }> = { 0: { start: '10:00', end: '19:00', graceMin: 10 }, 1: { start: '09:30', end: '18:30', graceMin: 10 } };
const BRANCH_OFFS: Record<number, number[]> = { 0: [5], 1: [5], 2: [5, 6] };
const DEFAULT_SHIFT = { start: '10:00', end: '19:00', graceMin: 5 };
const DEFAULT_RATE = '300.00';
const HOLIDAYS = [
  { date: '2026-11-20', name: 'Local fair' },
  { date: '2026-12-16', name: 'Victory Day' },
  { date: '2026-12-25', name: 'Christmas Day' },
];
const branchIndex = (u: db.MockUser) => Math.max(0, db.branches.findIndex((b) => b.id === u.branchIds?.[0]));
export const linked = (u: db.MockUser) => !!u.erpEmployeeId;

// the second active field staff member of the first branch has their own rule (shift, Thursday + Friday off, own rate)
{
  const s = db.staff.filter((x) => x.active && x.branchIds?.[0] === db.branches[0]!.id)[1];
  if (s) empRules.set(s.id!, { shift: { start: '09:00', end: '18:00', graceMin: 5 }, weeklyOffs: [4, 5], rate: '400.00' });
}

export function rulesOf(u: db.MockUser): S['HrRules'] {
  const own = empRules.get(u.id!);
  const bi = branchIndex(u);
  const bShift = BRANCH_SHIFT[bi];
  const shift: S['HrShift'] = own?.shift ? { scope: 'employee', ...own.shift } : bShift ? { scope: 'branch', ...bShift } : { scope: 'default', ...DEFAULT_SHIFT };
  const offs = own?.weeklyOffs ? { weeklyOffs: own.weeklyOffs, weeklyOffsScope: 'employee' as const } : BRANCH_OFFS[bi] ? { weeklyOffs: BRANCH_OFFS[bi]!, weeklyOffsScope: 'branch' as const } : { weeklyOffs: [], weeklyOffsScope: 'none' as const };
  return { userId: u.id!, erpFetchedAt: fetchedAt(), stale: false, shift, ...offs, offDayDutyRate: own?.rate ?? DEFAULT_RATE, offDayDutyRateIsDefault: !own?.rate };
}

export function hrSettings(): HrSettings {
  const shifts: HrSettings['shifts'] = db.branches.flatMap((b, i) => (BRANCH_SHIFT[i] ? [{ id: `erp:${10 + i}`, scope: 'branch' as const, erpBranchId: b.erpBranchId ?? null, branchId: b.id!, erpEmployeeId: null, ...BRANCH_SHIFT[i]! }] : []));
  const weeklyOffs: HrSettings['weeklyOffs'] = db.branches.map((b, i) => ({ id: `erp:${20 + i}`, scope: 'branch' as const, erpBranchId: b.erpBranchId ?? null, branchId: b.id!, erpEmployeeId: null, weekdays: BRANCH_OFFS[i] ?? [] }));
  for (const [userId, r] of empRules) {
    const u = db.userById(userId);
    if (!u) continue;
    if (r.shift) shifts.push({ id: `erp:e${u.erpEmployeeId}`, scope: 'employee', erpBranchId: null, branchId: null, erpEmployeeId: u.erpEmployeeId ?? null, ...r.shift });
    if (r.weeklyOffs) weeklyOffs.push({ id: `erp:w${u.erpEmployeeId}`, scope: 'employee', erpBranchId: null, branchId: null, erpEmployeeId: u.erpEmployeeId ?? null, weekdays: r.weeklyOffs });
  }
  return { erpFetchedAt: fetchedAt(), stale: false, defaults: DEFAULT_SHIFT, shifts, weeklyOffs, holidays: HOLIDAYS.map((h) => ({ ...h, erpBranchIds: [] })) };
}

const at = (date: string, hm: string) => `${date}T${hm}:00+06:00`;
const addMin = (hm: string, min: number) => {
  const t = Number(hm.slice(0, 2)) * 60 + Number(hm.slice(3, 5)) + min;
  return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
};

/** The ERP's month for one person (days up to today). */
export function hrMonth(u: db.MockUser, month: string): S['HrAttendanceMonth'] {
  const today = db.today();
  const r = rulesOf(u);
  const rate = Number(r.offDayDutyRate ?? DEFAULT_RATE);
  const shift = r.shift!;
  const days: S['HrDay'][] = [];
  const last = month < today.slice(0, 7) ? daysIn(month) : month === today.slice(0, 7) ? Number(today.slice(8, 10)) : 0;
  // months before last month are finalized in the ERP
  const locked = month < shiftM(today.slice(0, 7), -1);
  for (let i = 1; i <= last; i++) {
    const date = `${month}-${String(i).padStart(2, '0')}`;
    const x = rnd(`${u.id}:${date}`);
    const hol = HOLIDAYS.find((h) => h.date === date);
    const off = r.weeklyOffs.includes(weekday(date));
    const base: S['HrDay'] = {
      businessDate: date, status: 'present', dayKind: off ? 'weekly_off' : hol ? 'holiday' : 'working', holidayName: hol?.name ?? null,
      shiftStart: shift.start, shiftEnd: shift.end, firstIn: null, lastOut: null, lateMin: 0, lateKind: 'none', halfDay: false,
      offDayDuty: false, overtimeMin: 0, planChoice: null, source: 'app', corrected: false, correction: null, locked,
    };
    if (date === today) days.push({ ...base, status: off || hol ? (off ? 'weekly_off' : 'holiday') : 'pending', source: 'none' });
    else if (hol) days.push({ ...base, status: 'holiday', source: 'none' });
    else if (off) {
      if (x < 0.25) days.push({ ...base, status: 'off_day_duty', offDayDuty: true, planChoice: 'work', firstIn: at(date, '10:05'), lastOut: at(date, x < 0.12 ? '21:40' : '19:10'), overtimeMin: x < 0.12 ? 40 : 0 });
      else days.push({ ...base, status: 'weekly_off', planChoice: x < 0.5 ? 'off' : null, source: 'none' });
    } else if (x < 0.06) days.push({ ...base, status: 'absent', source: 'none' });
    else if (x < 0.12) days.push({ ...base, status: 'half_day', lateMin: 150, lateKind: 'big', halfDay: true, firstIn: at(date, addMin(shift.start, 150)), lastOut: at(date, shift.end) });
    else if (x < 0.27) days.push({ ...base, lateMin: 25, lateKind: 'small', firstIn: at(date, addMin(shift.start, 25)), lastOut: at(date, shift.end) });
    else if (x < 0.3) days.push({ ...base, firstIn: at(date, shift.start), lastOut: at(date, addMin(shift.end, 30)), corrected: true, source: 'correction', correction: { reason: 'Forgot to work out; confirmed by manager', byName: 'Mahmudul Hasan', at: `${date}T14:00:00.000Z` } });
    else days.push({ ...base, firstIn: at(date, addMin(shift.start, -5)), lastOut: at(date, addMin(shift.end, x > 0.9 ? 20 : 2)), overtimeMin: x > 0.9 ? 20 : 0 });
  }
  const c = (s: string) => days.filter((d) => d.status === s).length;
  const smallLates = days.filter((d) => d.lateKind === 'small').length;
  const offDayDuties = c('off_day_duty');
  const summary: S['HrSummary'] = {
    presentDays: c('present') + offDayDuties, absentDays: c('absent'), halfDays: c('half_day'), manualHalfDays: 0, holidays: c('holiday'), weeklyOffs: c('weekly_off'),
    offDayDuties, pendingDays: c('pending'), smallLates, bigLates: days.filter((d) => d.lateKind === 'big').length, lateDeductionDays: Math.floor(smallLates / 3),
    overtimeNormalMin: days.filter((d) => d.status === 'present').reduce((a, d) => a + d.overtimeMin, 0),
    overtimeOffDayMin: days.filter((d) => d.status === 'off_day_duty').reduce((a, d) => a + d.overtimeMin, 0),
    overtimeDays: days.filter((d) => d.overtimeMin > 0).length,
    payableDays: 30 - c('absent') - c('half_day') / 2 - Math.floor(smallLates / 3),
    offDayDutyRate: r.offDayDutyRate, offDayDutyPayPoisha: Math.round(offDayDuties * rate * 100), locked,
  };
  if (!linked(u)) {
    // FOS's own days; pay fields null (05-api-contract §3.9t)
    return { month, source: 'local', reason: 'not_linked', erpFetchedAt: null, stale: false, days: days.map((d) => ({ ...d, locked: false })), summary: { ...summary, payableDays: null, offDayDutyRate: null, offDayDutyPayPoisha: null, locked: false } };
  }
  return { month, source: 'erp', reason: null, erpFetchedAt: fetchedAt(), stale: false, days, summary };
}

export function shiftM(month: string, delta: number) {
  const [y, m] = month.split('-').map(Number) as [number, number];
  const i = y * 12 + (m - 1) + delta;
  return `${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}`;
}

function advancesOf(u: db.MockUser): S['HrPayslips']['advances'] {
  if (rnd(`adv:${u.id}`) > 0.35) return { outstandingPoisha: 0, advancedPoisha: 0, recoveredPoisha: 0, plannedNextDeductionPoisha: 0, items: [] };
  const amount = 500_000;
  const recovered = 100_000 * (1 + (hash(`adv:${u.id}`) % 3));
  const prev = shiftM(db.today().slice(0, 7), -3);
  return {
    outstandingPoisha: amount - recovered, advancedPoisha: amount, recoveredPoisha: recovered, plannedNextDeductionPoisha: Math.min(100_000, amount - recovered),
    items: [{ id: `${40 + (hash(u.id!) % 50)}`, date: `${prev}-10`, amountPoisha: amount, plannedMonthlyDeductionPoisha: 100_000, notes: rnd(`advn:${u.id}`) < 0.5 ? 'Family need' : null }],
  };
}

/** The ERP payroll of one person and month; the current month (and later) has none yet. */
export function payslips(u: db.MockUser, month: string): S['HrPayslips'] {
  const advances = advancesOf(u);
  const cur = db.today().slice(0, 7);
  if (!linked(u)) return { month, linked: false, erpFetchedAt: null, stale: false, items: [], advances: { outstandingPoisha: 0, advancedPoisha: 0, recoveredPoisha: 0, plannedNextDeductionPoisha: 0, items: [] } };
  if (month >= cur) return { month, linked: true, erpFetchedAt: fetchedAt(), stale: false, items: [], advances };
  const m = hrMonth(u, month);
  const s = m.summary!;
  const gross = (15_000 + (hash(`gross:${u.id}`) % 11) * 1_000) * 100;
  const parts = { house_rent_allowance: Math.round(gross * 0.25), medical_allowance: Math.round(gross * 0.05), transport_allowance: Math.round(gross * 0.1) };
  // the ERP's per-day rate (gross ÷ 30), in whole taka here
  const perDay = Math.round(gross / 30 / 100) * 100;
  const absent = perDay * s.absentDays;
  const half = Math.round((perDay * s.halfDays) / 2);
  const late = perDay * s.lateDeductionDays;
  const total = absent + half + late;
  const offDayPay = s.offDayDutyPayPoisha ?? 0;
  const bonus = rnd(`bonus:${u.id}:${month}`) < 0.3 ? 50_000 : 0;
  const advCut = advances.outstandingPoisha > 0 ? Math.min(100_000, advances.outstandingPoisha) : 0;
  const net = gross - total + offDayPay + bonus - advCut;
  const finalized = month < shiftM(cur, -1) || rnd(`fin:${u.id}:${month}`) < 0.6;
  const paid = month < shiftM(cur, -1) ? net : finalized && rnd(`paid:${u.id}:${month}`) < 0.5 ? net : finalized ? Math.round(net / 2 / 10_000) * 10_000 : 0;
  return {
    month, linked: true, erpFetchedAt: fetchedAt(), stale: false, advances,
    items: [{
      month, status: finalized ? 'finalized' : 'draft', finalizedAt: finalized ? `${shiftM(month, 1)}-03T06:00:00.000Z` : null,
      components: [{ key: 'basic_salary', amountPoisha: gross - parts.house_rent_allowance - parts.medical_allowance - parts.transport_allowance }, ...Object.entries(parts).map(([key, amountPoisha]) => ({ key, amountPoisha }))],
      grossPoisha: gross, perDayRatePoisha: perDay,
      attendance: { daysInMonth: daysIn(month), notEmployedDays: 0, absentDays: s.absentDays, halfDays: s.halfDays, smallLates: s.smallLates, smallLateDeductionDays: s.lateDeductionDays, holidays: s.holidays, weeklyOffs: s.weeklyOffs, offDayDuties: s.offDayDuties, pendingDays: 0 },
      deductions: { absentPoisha: absent, halfDayPoisha: half, latePoisha: late, notEmployedPoisha: 0, totalPoisha: total, appliedPoisha: total, capped: false },
      additions: { offDayPayPoisha: offDayPay, performanceBonusPoisha: bonus, overtimeBonusPoisha: 0, totalPoisha: offDayPay + bonus },
      advance: { outstandingPoisha: advances.outstandingPoisha, plannedPoisha: advCut, deductionPoisha: advCut, carriedForwardPoisha: advances.outstandingPoisha - advCut },
      netPoisha: net, paidPoisha: paid, unpaidPoisha: net - paid, updatedAt: `${shiftM(month, 1)}-02T10:00:00.000Z`,
    }],
  };
}

/** ERP targets set from the admin (`userId:month` → totals); others are seeded. */
export const targets = new Map<string, { sales: number | null; collection: number | null; notes: string | null }>();
function targetOf(u: db.MockUser, month: string) {
  const k = `${u.id}:${month}`;
  if (targets.has(k)) return targets.get(k)!;
  if (month > db.today().slice(0, 7) || rnd(`tgt:${k}`) < 0.15) return { sales: null, collection: null, notes: null };
  return { sales: (300_000 + (hash(`ts:${k}`) % 5) * 100_000) * 100, collection: (200_000 + (hash(`tc:${k}`) % 4) * 50_000) * 100, notes: rnd(`tn:${k}`) < 0.2 ? 'Festival month' : null };
}

export function performance(u: db.MockUser, month: string): S['HrPerformance'] {
  const t = targetOf(u, month);
  const base = { userId: u.id!, month, erpFetchedAt: fetchedAt(), stale: false };
  if (!linked(u)) return { ...base, linked: false, erpFetchedAt: null, salesTargetPoisha: null, collectionTargetPoisha: null, notes: null, salesPoisha: 0, collectionsPoisha: 0, salesAchievementPct: null, collectionAchievementPct: null, branches: [] };
  const cur = db.today().slice(0, 7);
  const share = month > cur ? 0 : month === cur ? Number(db.today().slice(8, 10)) / daysIn(month) : 1;
  const k = `${u.id}:${month}`;
  const sales = Math.round(((t.sales ?? 400_000_00) * (0.5 + rnd(`s:${k}`) * 0.8) * share) / 100) * 100;
  const collections = Math.round(((t.collection ?? 250_000_00) * (0.5 + rnd(`c:${k}`) * 0.8) * share) / 100) * 100;
  const home = db.branches.find((b) => b.id === u.branchIds?.[0]) ?? db.branches[0]!;
  const other = db.branches.find((b) => b.id !== home.id)!;
  const split = rnd(`br:${u.id}`) < 0.3 && sales > 0;
  const branches = split
    ? [
        { branchId: home.id!, erpBranchId: home.erpBranchId!, name: home.name!, erpBranchName: home.name!.en!, salesPoisha: Math.round(sales * 0.7), salesCount: 5, collectionsPoisha: Math.round(collections * 0.8) },
        { branchId: other.id!, erpBranchId: other.erpBranchId!, name: other.name!, erpBranchName: other.name!.en!, salesPoisha: sales - Math.round(sales * 0.7), salesCount: 2, collectionsPoisha: collections - Math.round(collections * 0.8) },
      ]
    : sales > 0
      ? [{ branchId: home.id!, erpBranchId: home.erpBranchId!, name: home.name!, erpBranchName: home.name!.en!, salesPoisha: sales, salesCount: 6, collectionsPoisha: collections }]
      : [];
  const pct = (done: number, target: number | null) => (target ? Math.round((done / target) * 10_000) / 100 : null);
  return {
    ...base, linked: true, salesTargetPoisha: t.sales, collectionTargetPoisha: t.collection, notes: t.notes, salesPoisha: sales, collectionsPoisha: collections,
    salesAchievementPct: pct(sales, t.sales), collectionAchievementPct: pct(collections, t.collection), branches,
  };
}

/** GET /hr/data-quality: unlinked field staff with waiting events, and refused / given-up attendance. */
export function dataQuality(scope: string[]) {
  const unlinked = db.staff
    .filter((u) => u.active && !linked(u) && scope.includes(u.branchIds?.[0] ?? ''))
    .map((u) => ({ userId: u.id!, name: { bn: u.name?.bn ?? '', en: u.name?.en ?? '' }, employeeCode: u.employeeCode ?? '', branchId: u.branchIds?.[0] ?? null, waitingEvents: 2 + (hash(u.id!) % 9), oldestDate: shiftM(db.today().slice(0, 7), 0) + '-01' }));
  const people = db.staff.filter((u) => u.active && linked(u) && scope.includes(u.branchIds?.[0] ?? ''));
  const prev = shiftM(db.today().slice(0, 7), -1);
  const problems = people.slice(2, 4).map((u, i) => ({
    id: `${i ? 'event' : 'correction'}:${u.id}`, kind: (i ? 'event' : 'correction') as 'event' | 'correction', userId: u.id!, branchId: u.branchIds?.[0] ?? null,
    businessDate: `${prev}-${i ? '18' : '13'}`, status: (i ? 'failed' : 'rejected') as 'failed' | 'rejected', code: i ? null : 'LOCKED',
    message: i ? 'ERP did not answer for 24 hours' : 'Payroll month is locked', at: new Date(Date.now() - (i + 1) * 3_600_000).toISOString(),
  }));
  // 1.60.0 (FR-ATT-017): day overrides the ERP refused
  const overrides = [...db.attendanceOverrides.entries()].flatMap(([key, o]) => {
    const [userId, businessDate] = key.split(':') as [string, string];
    const u = db.userById(userId);
    if (o.erpSync?.state !== 'refused' || !u || !scope.includes(u.branchIds?.[0] ?? '')) return [];
    return [{ id: `override:${key}`, kind: 'override' as const, userId, branchId: u.branchIds?.[0] ?? null, businessDate, status: 'rejected' as const, code: o.erpSync.code, message: o.erpSync.message, at: o.erpSync.at ?? new Date().toISOString() }];
  });
  return { hrSync: true, unlinked, problems: [...problems, ...overrides] };
}
