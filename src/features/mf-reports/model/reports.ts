/**
 * What each Ashar Alo report is made of (FR-MF-200..209): the catalog, the shapes field-api answers, and the pure builders that turn
 * those answers into the one table shape (`ReportData`). Report-only lists that the server has no report for (members in arrears,
 * attendance by person, loans reaching maturity) are built here from the existing list endpoints. No React, no network.
 */
import { arrearsTone, maskPhone, pct, rateTone, type ChartSpec, type Col, type Kpi, type ReportData, type Row, type Section } from './table';

type Name = { bn?: string; en?: string } | null | undefined;

// ---- catalog --------------------------------------------------------------------------------------------------------
export const REPORT_IDS = ['collections-day', 'collections-staff', 'collections-method', 'collections-branch', 'portfolio', 'arrears', 'maturity', 'staff', 'promises', 'attendance'] as const;
export type ReportId = (typeof REPORT_IDS)[number];
export type RangeKind = 'range' | 'month' | 'maturity' | 'none';
export interface ReportDef {
  id: ReportId;
  group: 'collections' | 'portfolio' | 'people';
  /** the key the signed-in user needs besides `mf.report.view` (the lists these reports are built from) */
  needs?: string;
  period: RangeKind;
  branch: boolean;
  staff: boolean;
  /** an `mf.module.*` flag the report needs */
  flag?: string;
}
export const REPORTS: ReportDef[] = [
  { id: 'collections-day', group: 'collections', period: 'range', branch: true, staff: false },
  { id: 'collections-staff', group: 'collections', period: 'range', branch: true, staff: true },
  { id: 'collections-method', group: 'collections', period: 'range', branch: true, staff: false },
  { id: 'collections-branch', group: 'collections', period: 'range', branch: false, staff: false },
  { id: 'portfolio', group: 'portfolio', period: 'range', branch: true, staff: false },
  { id: 'arrears', group: 'portfolio', needs: 'mf.customer.view', period: 'none', branch: true, staff: true },
  { id: 'maturity', group: 'portfolio', needs: 'mf.loan.view', period: 'maturity', branch: true, staff: false },
  { id: 'staff', group: 'people', period: 'month', branch: true, staff: true },
  { id: 'promises', group: 'people', period: 'month', branch: true, staff: true },
  { id: 'attendance', group: 'people', needs: 'mf.attendance.view', flag: 'mf.module.attendance', period: 'month', branch: true, staff: true },
];
export const GROUPS = ['collections', 'portfolio', 'people'] as const;
export const reportOf = (id: string): ReportDef | undefined => REPORTS.find((r) => r.id === id);

/** The reports a person may open: `mf.report.view` is checked by the page; each report also needs the key of the lists behind it and its module flag. */
export function visibleReports(can: (key: string) => boolean, flag: (key: string) => boolean): ReportDef[] {
  return can('mf.report.view') ? REPORTS.filter((r) => (!r.needs || can(r.needs)) && (!r.flag || flag(r.flag))) : [];
}

// ---- shapes field-api answers (src/modules/microfinance/reports.ts) ---------------------------------------------------------
export interface PortfolioRaw {
  branches: { branchId: string; name?: Name; loans: number; outstandingPoisha: number; principalPoisha: number; activeLoans?: number; arrearsPoisha?: number }[];
  ageing?: { key: string; loans: number; outstandingPoisha: number; arrearsPoisha: number }[];
  trend: { date: string; outstandingPoisha: number; arrearsPoisha: number; activeLoans: number; membersInArrears: number }[];
}
export interface CollectionsRaw { items: { key: string; name?: Name; code?: string | null; count: number; totalPoisha: number; expectedPoisha?: number }[] }
export interface StaffPerfRaw { rows: { userId: string; name?: Name; receipts: number; collectedPoisha: number; promises: number }[] }
export interface PromisesRaw {
  rows: { status: string; count: number; promisedPoisha: number; paidPoisha: number }[];
  totals: { count: number; promisedPoisha: number; paidPoisha: number };
  keptRatePct: number | null;
  brokenWithoutFollowUp: number;
  byStaff: { staff: { id: string; name?: Name }; employeeCode?: string; made: number; kept: number; partiallyKept: number; broken: number; resolved: number; promisedPoisha: number; paidPoisha: number }[];
}
export interface MemberRow {
  id: string; code?: string; name?: Name; phone?: string; payState: string; branch?: { id: string; code?: string; name?: Name };
  totals?: { arrearsPoisha?: number; outstandingPoisha?: number; daysOverdue?: number; nextDueDate?: string | null };
  assignee?: { id: string; name?: Name } | null;
}
export interface ArrearsRaw { items: MemberRow[]; total: number | null; truncated: boolean }
export interface AttendanceRaw {
  staff: { id: string; name?: Name; code?: string; branchIds: string[] }[];
  days: { userId: string; date: string; status: string; lateMin?: number }[];
}
export interface LoanRow {
  id: string; loanNo: string; customer?: { id: string; name?: Name; code?: string }; branchId?: string; takenOn?: string; maturityDate: string;
  principalPoisha?: number; openingReceivablePoisha?: number; paidPoisha?: number; outstandingPoisha?: number; arrearsPoisha?: number; daysOverdue?: number; maturedUnpaid?: boolean; status?: string;
}
export interface MaturityRaw { items: LoanRow[]; total: number | null; truncated: boolean }

export interface Ctx {
  t: (key: string, vars?: Record<string, string | number>) => string;
  name: (n: Name) => string;
  branchName: (id: string | undefined) => string;
  /** a staff id the page is narrowed to ('' = everyone) */
  staffId: string;
  today: string;
}

const sum = <T,>(xs: T[], f: (x: T) => number) => xs.reduce((s, x) => s + f(x), 0);
const col = (id: string, kind: Col['kind'], priority?: Col['priority']): Col => ({ id, kind, ...(priority ? { priority } : {}) });
const barOf = (rows: { key: string; label: string; value: number }[], valueKind: 'money' | 'pct' | 'int', max = 12): ChartSpec => ({ kind: 'bar', valueKind, points: rows.slice(0, max) });
const empty: Pick<ReportData, 'notes'> = { notes: [] };
const share = (v: number, total: number) => pct(v, total);

// ---- collections ---------------------------------------------------------------------------------------------------------
export function buildCollections(groupBy: 'day' | 'staff' | 'method' | 'branch', raw: CollectionsRaw, ctx: Ctx): ReportData {
  let items = raw.items;
  if (groupBy === 'staff' && ctx.staffId) items = items.filter((i) => i.key === ctx.staffId);
  const count = sum(items, (i) => i.count);
  const total = sum(items, (i) => i.totalPoisha);
  const avg = count ? Math.round(total / count) : null;
  if (groupBy === 'day') {
    const expected = sum(items, (i) => i.expectedPoisha ?? 0);
    const rate = pct(total, expected);
    const rows: Row[] = items.map((i): Row => {
      const r = pct(i.totalPoisha, i.expectedPoisha ?? 0);
      return { key: i.key, cells: { date: i.key, count: i.count, expected: i.expectedPoisha ?? 0, total: i.totalPoisha, rate: r }, tones: { rate: rateTone(r) } };
    });
    const chart: ChartSpec = {
      kind: 'line', valueKind: 'money',
      series: [{ key: 'total', token: '--chart-1' }, { key: 'expected', token: '--fg-tertiary', dashed: true }],
      points: items.map((i) => ({ key: i.key, label: i.key.slice(5), values: { total: i.totalPoisha, expected: i.expectedPoisha ?? 0 } })),
    };
    const kpis: Kpi[] = [
      { id: 'collected', kind: 'money', value: total },
      { id: 'expected', kind: 'money', value: expected },
      { id: 'rate', kind: 'pct', value: rate, tone: rateTone(rate) },
      { id: 'receipts', kind: 'int', value: count },
      { id: 'avgReceipt', kind: 'money', value: avg },
      { id: 'activeDays', kind: 'int', value: items.filter((i) => i.count > 0).length },
    ];
    return { kpis, ...empty, sections: [{ id: 'main', chart, columns: [col('date', 'date', 1), col('count', 'int', 2), col('expected', 'money', 3), col('total', 'money', 1), col('rate', 'pct', 2)], rows, totals: { count, expected, total, rate } }] };
  }
  const label = (i: CollectionsRaw['items'][number]) =>
    groupBy === 'method' ? ctx.t(`rep.method.${i.key}`, { defaultValue: i.key || '—' }) : groupBy === 'branch' ? `${ctx.name(i.name) || i.key}${i.code ? ` (${i.code})` : ''}` : ctx.name(i.name) || i.key;
  const sorted = items.slice().sort((a, b) => b.totalPoisha - a.totalPoisha);
  const rows: Row[] = sorted.map((i) => ({ key: i.key, cells: { [groupBy]: label(i), count: i.count, avg: i.count ? Math.round(i.totalPoisha / i.count) : null, total: i.totalPoisha, share: share(i.totalPoisha, total) } }));
  const top = sorted[0];
  const kpis: Kpi[] = [
    { id: 'collected', kind: 'money', value: total },
    { id: 'receipts', kind: 'int', value: count },
    { id: 'avgReceipt', kind: 'money', value: avg },
    { id: 'groups', kind: 'int', value: items.length },
    { id: 'top', kind: 'text', value: top ? label(top) : null },
    { id: 'topShare', kind: 'pct', value: top ? share(top.totalPoisha, total) : null },
  ];
  return {
    kpis, ...empty,
    sections: [{ id: 'main', chart: barOf(sorted.map((i) => ({ key: i.key, label: label(i), value: i.totalPoisha })), 'money'), columns: [col(groupBy, 'text', 1), col('count', 'int', 2), col('avg', 'money', 3), col('total', 'money', 1), col('share', 'pct', 2)], rows, totals: { count, avg, total, share: total ? 100 : null } }],
  };
}

// ---- portfolio ------------------------------------------------------------------------------------------------------------
export function buildPortfolio(raw: PortfolioRaw, ctx: Ctx): ReportData {
  const b = raw.branches;
  const loans = sum(b, (x) => x.activeLoans ?? x.loans);
  const outstanding = sum(b, (x) => x.outstandingPoisha);
  const principal = sum(b, (x) => x.principalPoisha);
  const arrears = sum(b, (x) => x.arrearsPoisha ?? 0);
  const rate = pct(arrears, outstanding);
  const rows: Row[] = b.map((x): Row => {
    const r = pct(x.arrearsPoisha ?? 0, x.outstandingPoisha);
    return { key: x.branchId, cells: { branch: ctx.name(x.name) || ctx.branchName(x.branchId), loans: x.activeLoans ?? x.loans, principal: x.principalPoisha, outstanding: x.outstandingPoisha, arrears: x.arrearsPoisha ?? 0, arrearsRate: r, share: share(x.outstandingPoisha, outstanding) }, tones: { arrears: (x.arrearsPoisha ?? 0) > 0 ? 'overdue' : undefined, arrearsRate: arrearsTone(r) } };
  }).sort((p, q) => (q.cells.outstanding as number) - (p.cells.outstanding as number));
  const ageRows: Row[] = (raw.ageing ?? []).map((a): Row => ({ key: a.key, cells: { bucket: ctx.t(`rep.ageing.${a.key}`), loans: a.loans, outstanding: a.outstandingPoisha, arrears: a.arrearsPoisha, share: share(a.outstandingPoisha, outstanding) }, tones: { arrears: a.arrearsPoisha > 0 ? 'overdue' : undefined } }));
  const trend = raw.trend;
  const trendChart: ChartSpec = {
    kind: 'line', valueKind: 'money',
    series: [{ key: 'outstanding', token: '--chart-1' }, { key: 'arrears', token: '--chart-4' }],
    points: trend.map((p) => ({ key: p.date, label: p.date.slice(5), values: { outstanding: p.outstandingPoisha, arrears: p.arrearsPoisha } })),
  };
  const trendRows: Row[] = trend.map((p): Row => {
    const r = pct(p.arrearsPoisha, p.outstandingPoisha);
    return { key: p.date, cells: { date: p.date, loans: p.activeLoans, members: p.membersInArrears, outstanding: p.outstandingPoisha, arrears: p.arrearsPoisha, arrearsRate: r }, tones: { arrears: p.arrearsPoisha > 0 ? 'overdue' : undefined, arrearsRate: arrearsTone(r) } };
  });
  const sections: Section[] = [
    { id: 'main', columns: [col('branch', 'text', 1), col('loans', 'int', 2), col('principal', 'money', 4), col('outstanding', 'money', 1), col('arrears', 'money', 2), col('arrearsRate', 'pct', 2), col('share', 'pct', 3)], rows, totals: { loans, principal, outstanding, arrears, arrearsRate: rate, share: outstanding ? 100 : null } },
  ];
  if (ageRows.length) sections.push({ id: 'ageing', columns: [col('bucket', 'text', 1), col('loans', 'int', 2), col('outstanding', 'money', 1), col('arrears', 'money', 2), col('share', 'pct', 3)], rows: ageRows, totals: { loans: sum(ageRows, (r) => r.cells.loans as number), outstanding: sum(ageRows, (r) => r.cells.outstanding as number), arrears: sum(ageRows, (r) => r.cells.arrears as number), share: outstanding ? 100 : null } });
  sections.push({ id: 'trend', chart: trendChart, columns: [col('date', 'date', 1), col('loans', 'int', 3), col('members', 'int', 3), col('outstanding', 'money', 1), col('arrears', 'money', 2), col('arrearsRate', 'pct', 2)], rows: trendRows });
  const kpis: Kpi[] = [
    { id: 'outstanding', kind: 'money', value: outstanding },
    { id: 'arrears', kind: 'money', value: arrears, tone: arrears > 0 ? 'overdue' : undefined },
    { id: 'arrearsRate', kind: 'pct', value: rate, tone: arrearsTone(rate) },
    { id: 'loans', kind: 'int', value: loans },
    { id: 'principal', kind: 'money', value: principal },
    { id: 'avgOutstanding', kind: 'money', value: loans ? Math.round(outstanding / loans) : null },
  ];
  return { kpis, sections, notes: [] };
}

// ---- members in arrears (built from GET /mf/customers) ------------------------------------------------------------------------
export const PAY_STATES = ['dueToday', 'missedOne', 'missedMany', 'bad'] as const;
export const DEFAULT_PAY = ['missedOne', 'missedMany', 'bad'];
const payTone = (s: string) => (s === 'bad' || s === 'missedMany' ? 'overdue' : s === 'missedOne' ? 'dueToday' : undefined);
export function buildArrears(raw: ArrearsRaw, ctx: Ctx): ReportData {
  const items = raw.items.map((c) => ({ c, arrears: c.totals?.arrearsPoisha ?? 0, outstanding: c.totals?.outstandingPoisha ?? 0, days: c.totals?.daysOverdue ?? 0 })).sort((a, b) => b.arrears - a.arrears || b.days - a.days);
  const arrears = sum(items, (i) => i.arrears);
  const outstanding = sum(items, (i) => i.outstanding);
  const rows: Row[] = items.map(({ c, arrears: a, outstanding: o, days }): Row => ({
    key: c.id,
    cells: { code: c.code ?? '', name: ctx.name(c.name), branch: c.branch ? ctx.name(c.branch.name) || c.branch.code || '' : '', staff: c.assignee ? ctx.name(c.assignee.name) : '', phone: maskPhone(c.phone), payState: ctx.t(`rep.pay.${c.payState}`), days, arrears: a, outstanding: o, nextDue: c.totals?.nextDueDate ?? null },
    tones: { arrears: a > 0 ? 'overdue' : undefined, days: days > 30 ? 'danger' : days > 0 ? 'warning' : undefined, payState: payTone(c.payState) },
  }));
  const byState = new Map<string, { n: number; arrears: number; outstanding: number }>();
  for (const i of items) { const v = byState.get(i.c.payState) ?? { n: 0, arrears: 0, outstanding: 0 }; v.n += 1; v.arrears += i.arrears; v.outstanding += i.outstanding; byState.set(i.c.payState, v); }
  const stateRows: Row[] = [...byState.entries()].sort((a, b) => b[1].arrears - a[1].arrears).map(([s, v]): Row => ({ key: s, cells: { payState: ctx.t(`rep.pay.${s}`), members: v.n, arrears: v.arrears, outstanding: v.outstanding, share: share(v.arrears, arrears) }, tones: { arrears: v.arrears > 0 ? 'overdue' : undefined, payState: payTone(s) } }));
  const kpis: Kpi[] = [
    { id: 'members', kind: 'int', value: raw.total ?? items.length },
    { id: 'arrears', kind: 'money', value: arrears, tone: arrears > 0 ? 'overdue' : undefined },
    { id: 'outstanding', kind: 'money', value: outstanding },
    { id: 'arrearsRate', kind: 'pct', value: pct(arrears, outstanding), tone: arrearsTone(pct(arrears, outstanding)) },
    { id: 'avgArrears', kind: 'money', value: items.length ? Math.round(arrears / items.length) : null },
    { id: 'maxDays', kind: 'int', value: items.reduce((m, i) => Math.max(m, i.days), 0) },
  ];
  const sections: Section[] = [
    { id: 'main', columns: [col('code', 'text', 2), col('name', 'text', 1), col('branch', 'text', 3), col('staff', 'text', 3), col('phone', 'text', 4), col('payState', 'text', 2), col('days', 'int', 2), col('arrears', 'money', 1), col('outstanding', 'money', 3), col('nextDue', 'date', 4)], rows, totals: { arrears, outstanding } },
  ];
  if (stateRows.length > 1) sections.push({ id: 'byState', columns: [col('payState', 'text', 1), col('members', 'int', 2), col('arrears', 'money', 1), col('outstanding', 'money', 3), col('share', 'pct', 2)], rows: stateRows, totals: { members: items.length, arrears, outstanding, share: arrears ? 100 : null } });
  return { kpis, sections, notes: raw.truncated ? [{ id: 'truncated', vars: { n: items.length, total: raw.total ?? items.length } }] : [] };
}

// ---- staff performance ------------------------------------------------------------------------------------------------------
export function buildStaff(raw: StaffPerfRaw, ctx: Ctx, staffName: (id: string) => string): ReportData {
  const items = (ctx.staffId ? raw.rows.filter((r) => r.userId === ctx.staffId) : raw.rows).slice().sort((a, b) => b.collectedPoisha - a.collectedPoisha);
  const total = sum(items, (r) => r.collectedPoisha);
  const receipts = sum(items, (r) => r.receipts);
  const nameOf = (r: StaffPerfRaw['rows'][number]) => ctx.name(r.name) || staffName(r.userId);
  const rows: Row[] = items.map((r) => ({ key: r.userId, cells: { name: nameOf(r), receipts: r.receipts, avg: r.receipts ? Math.round(r.collectedPoisha / r.receipts) : null, collected: r.collectedPoisha, promises: r.promises, share: share(r.collectedPoisha, total) } }));
  const kpis: Kpi[] = [
    { id: 'collected', kind: 'money', value: total },
    { id: 'receipts', kind: 'int', value: receipts },
    { id: 'staffCount', kind: 'int', value: items.length },
    { id: 'avgPerStaff', kind: 'money', value: items.length ? Math.round(total / items.length) : null },
    { id: 'avgReceipt', kind: 'money', value: receipts ? Math.round(total / receipts) : null },
    { id: 'promises', kind: 'int', value: sum(items, (r) => r.promises) },
  ];
  return { kpis, ...empty, sections: [{ id: 'main', chart: barOf(items.map((r) => ({ key: r.userId, label: nameOf(r), value: r.collectedPoisha })), 'money'), columns: [col('name', 'text', 1), col('receipts', 'int', 2), col('avg', 'money', 3), col('collected', 'money', 1), col('promises', 'int', 3), col('share', 'pct', 2)], rows, totals: { receipts, avg: receipts ? Math.round(total / receipts) : null, collected: total, promises: sum(items, (r) => r.promises), share: total ? 100 : null } }] };
}

// ---- promises ----------------------------------------------------------------------------------------------------------------
export function buildPromises(raw: PromisesRaw, ctx: Ctx, staffName: (id: string) => string): ReportData {
  const staff = ctx.staffId ? raw.byStaff.filter((s) => s.staff.id === ctx.staffId) : raw.byStaff;
  const judged = (s: { kept: number; partiallyKept: number; broken: number }) => s.kept + s.partiallyKept + s.broken;
  const staffRows: Row[] = staff.map((s): Row => {
    const r = pct(s.kept, judged(s));
    return { key: s.staff.id, cells: { name: ctx.name(s.staff.name) || staffName(s.staff.id), made: s.made, kept: s.kept, partiallyKept: s.partiallyKept, broken: s.broken, resolved: s.resolved, keptRate: r, promised: s.promisedPoisha, paid: s.paidPoisha }, tones: { keptRate: rateTone(r), broken: s.broken > 0 ? 'overdue' : undefined } };
  }).sort((a, b) => (b.cells.made as number) - (a.cells.made as number));
  const tot = staff.reduce((a, s) => ({ made: a.made + s.made, kept: a.kept + s.kept, partiallyKept: a.partiallyKept + s.partiallyKept, broken: a.broken + s.broken, resolved: a.resolved + s.resolved, promised: a.promised + s.promisedPoisha, paid: a.paid + s.paidPoisha }), { made: 0, kept: 0, partiallyKept: 0, broken: 0, resolved: 0, promised: 0, paid: 0 });
  const keptRate = ctx.staffId ? pct(tot.kept, tot.kept + tot.partiallyKept + tot.broken) : raw.keptRatePct;
  const statusRows: Row[] = raw.rows.map((r): Row => ({ key: r.status, cells: { status: ctx.t(`rep.promiseStatus.${r.status}`), count: r.count, promised: r.promisedPoisha, paid: r.paidPoisha, share: share(r.count, raw.totals.count) }, tones: { status: r.status === 'broken' ? 'overdue' : r.status === 'kept' ? 'success' : undefined } }));
  const kpis: Kpi[] = [
    { id: 'keptRate', kind: 'pct', value: keptRate, tone: rateTone(keptRate) },
    { id: 'made', kind: 'int', value: ctx.staffId ? tot.made : raw.totals.count },
    { id: 'broken', kind: 'int', value: tot.broken, tone: tot.broken > 0 ? 'overdue' : undefined },
    { id: 'brokenNoFollowUp', kind: 'int', value: raw.brokenWithoutFollowUp, tone: raw.brokenWithoutFollowUp > 0 ? 'danger' : undefined },
    { id: 'promised', kind: 'money', value: ctx.staffId ? tot.promised : raw.totals.promisedPoisha },
    { id: 'paid', kind: 'money', value: ctx.staffId ? tot.paid : raw.totals.paidPoisha },
  ];
  const sections: Section[] = [
    { id: 'main', chart: barOf(staffRows.filter((r) => r.cells.keptRate != null).map((r) => ({ key: r.key, label: r.cells.name as string, value: r.cells.keptRate as number })), 'pct'), columns: [col('name', 'text', 1), col('made', 'int', 2), col('kept', 'int', 2), col('partiallyKept', 'int', 3), col('broken', 'int', 2), col('resolved', 'int', 4), col('keptRate', 'pct', 1), col('promised', 'money', 3), col('paid', 'money', 3)], rows: staffRows, totals: { made: tot.made, kept: tot.kept, partiallyKept: tot.partiallyKept, broken: tot.broken, resolved: tot.resolved, keptRate, promised: tot.promised, paid: tot.paid } },
  ];
  if (statusRows.length) sections.push({ id: 'byStatus', columns: [col('status', 'text', 1), col('count', 'int', 1), col('promised', 'money', 2), col('paid', 'money', 2), col('share', 'pct', 3)], rows: statusRows, totals: { count: raw.totals.count, promised: raw.totals.promisedPoisha, paid: raw.totals.paidPoisha, share: raw.totals.count ? 100 : null } });
  return { kpis, sections, notes: raw.brokenWithoutFollowUp > 0 ? [{ id: 'brokenNoFollowUp', vars: { n: raw.brokenWithoutFollowUp } }] : [] };
}

// ---- attendance summary (built from GET /mf/attendance/days) ----------------------------------------------------------------
export function buildAttendance(raw: AttendanceRaw, ctx: Ctx): ReportData {
  const by = new Map<string, { present: number; late: number; absent: number; leave: number; lateMin: number }>();
  for (const d of raw.days) {
    const v = by.get(d.userId) ?? { present: 0, late: 0, absent: 0, leave: 0, lateMin: 0 };
    if (d.status === 'present' || d.status === 'half_day') v.present += 1;
    else if (d.status === 'late') { v.late += 1; v.lateMin += d.lateMin ?? 0; }
    else if (d.status === 'absent') v.absent += 1;
    else if (d.status === 'leave') v.leave += 1;
    by.set(d.userId, v);
  }
  const people = raw.staff.filter((s) => !ctx.staffId || s.id === ctx.staffId);
  const rows: Row[] = people.map((s): Row => {
    const v = by.get(s.id) ?? { present: 0, late: 0, absent: 0, leave: 0, lateMin: 0 };
    const r = pct(v.present + v.late, v.present + v.late + v.absent);
    return { key: s.id, cells: { code: s.code ?? '', name: ctx.name(s.name) || s.id, branch: ctx.branchName(s.branchIds[0]), present: v.present, late: v.late, absent: v.absent, leave: v.leave, lateMin: v.lateMin, attRate: r }, tones: { absent: v.absent > 0 ? 'overdue' : undefined, late: v.late > 0 ? 'warning' : undefined, attRate: rateTone(r) } };
  }).sort((a, b) => (a.cells.code as string).localeCompare(b.cells.code as string));
  const t = rows.reduce((a, r) => ({ present: a.present + (r.cells.present as number), late: a.late + (r.cells.late as number), absent: a.absent + (r.cells.absent as number), leave: a.leave + (r.cells.leave as number), lateMin: a.lateMin + (r.cells.lateMin as number) }), { present: 0, late: 0, absent: 0, leave: 0, lateMin: 0 });
  const rate = pct(t.present + t.late, t.present + t.late + t.absent);
  const kpis: Kpi[] = [
    { id: 'staffCount', kind: 'int', value: rows.length },
    { id: 'present', kind: 'int', value: t.present },
    { id: 'late', kind: 'int', value: t.late, tone: t.late > 0 ? 'warning' : undefined },
    { id: 'absent', kind: 'int', value: t.absent, tone: t.absent > 0 ? 'overdue' : undefined },
    { id: 'leave', kind: 'int', value: t.leave },
    { id: 'attRate', kind: 'pct', value: rate, tone: rateTone(rate) },
  ];
  return { kpis, ...empty, sections: [{ id: 'main', columns: [col('code', 'text', 2), col('name', 'text', 1), col('branch', 'text', 3), col('present', 'int', 1), col('late', 'int', 1), col('absent', 'int', 1), col('leave', 'int', 2), col('lateMin', 'int', 3), col('attRate', 'pct', 2)], rows, totals: { ...t, attRate: rate } }] };
}

// ---- loans reaching maturity (built from GET /mf/loans) ------------------------------------------------------------------------
const dayDiff = (a: string, b: string) => Math.round((Date.parse(`${a}T00:00:00Z`) - Date.parse(`${b}T00:00:00Z`)) / 86400_000);
export function buildMaturity(raw: MaturityRaw, ctx: Ctx): ReportData {
  const items = raw.items.slice().sort((a, b) => a.maturityDate.localeCompare(b.maturityDate) || (b.outstandingPoisha ?? 0) - (a.outstandingPoisha ?? 0));
  const outstanding = sum(items, (l) => l.outstandingPoisha ?? 0);
  const arrears = sum(items, (l) => l.arrearsPoisha ?? 0);
  const unpaid = items.filter((l) => l.maturedUnpaid).length;
  const rows: Row[] = items.map((l): Row => {
    const left = dayDiff(l.maturityDate, ctx.today);
    return {
      key: l.id,
      cells: { loanNo: l.loanNo, name: l.customer ? ctx.name(l.customer.name) : '', code: l.customer?.code ?? '', branch: ctx.branchName(l.branchId), taken: l.takenOn ?? null, maturity: l.maturityDate, left, paid: l.paidPoisha ?? 0, outstanding: l.outstandingPoisha ?? 0, arrears: l.arrearsPoisha ?? 0, state: ctx.t(l.maturedUnpaid ? 'rep.maturity.unpaid' : left < 0 ? 'rep.maturity.past' : 'rep.maturity.upcoming') },
      tones: { left: left < 0 ? 'danger' : left <= 7 ? 'warning' : undefined, arrears: (l.arrearsPoisha ?? 0) > 0 ? 'overdue' : undefined, state: l.maturedUnpaid ? 'overdue' : undefined },
    };
  });
  const kpis: Kpi[] = [
    { id: 'loans', kind: 'int', value: raw.total ?? items.length },
    { id: 'outstanding', kind: 'money', value: outstanding },
    { id: 'arrears', kind: 'money', value: arrears, tone: arrears > 0 ? 'overdue' : undefined },
    { id: 'unpaid', kind: 'int', value: unpaid, tone: unpaid > 0 ? 'overdue' : undefined },
    { id: 'principal', kind: 'money', value: sum(items, (l) => l.principalPoisha ?? 0) },
    { id: 'soon', kind: 'int', value: items.filter((l) => { const d = dayDiff(l.maturityDate, ctx.today); return d >= 0 && d <= 7; }).length },
  ];
  return { kpis, sections: [{ id: 'main', columns: [col('loanNo', 'text', 1), col('name', 'text', 1), col('code', 'text', 3), col('branch', 'text', 3), col('taken', 'date', 4), col('maturity', 'date', 1), col('left', 'int', 2), col('paid', 'money', 3), col('outstanding', 'money', 1), col('arrears', 'money', 2), col('state', 'text', 2)], rows, totals: { paid: sum(items, (l) => l.paidPoisha ?? 0), outstanding, arrears } }], notes: raw.truncated ? [{ id: 'truncated', vars: { n: items.length, total: raw.total ?? items.length } }] : [] };
}
