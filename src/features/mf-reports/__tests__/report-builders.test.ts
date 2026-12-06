import { describe, expect, it } from 'vitest';
import { buildArrears, buildAttendance, buildCollections, buildMaturity, buildPortfolio, buildPromises, buildStaff, visibleReports, type Ctx } from '../model/reports';

const ctx = (over: Partial<Ctx> = {}): Ctx => ({
  t: (k, v) => (k.endsWith('weird') ? String(v?.defaultValue) : k),
  name: (n) => n?.bn ?? '',
  branchName: (id) => (id ? `শাখা ${id}` : ''),
  staffId: '',
  today: '2026-12-06',
  ...over,
});
const nm = (bn: string) => ({ bn });

describe('catalog', () => {
  it('shows nothing without mf.report.view, and hides a report whose list key or module is missing', () => {
    expect(visibleReports(() => false, () => true)).toEqual([]);
    const some = visibleReports((k) => k === 'mf.report.view', () => true).map((r) => r.id);
    expect(some).toContain('collections-day');
    expect(some).toContain('promises');
    expect(some).not.toContain('arrears');
    expect(some).not.toContain('attendance');
    expect(visibleReports(() => true, () => false).map((r) => r.id)).not.toContain('attendance');
    expect(visibleReports(() => true, () => true)).toHaveLength(10);
  });
});

describe('collections', () => {
  const raw = { items: [
    { key: '2026-12-01', count: 4, totalPoisha: 900000, expectedPoisha: 1000000 },
    { key: '2026-12-02', count: 0, totalPoisha: 0, expectedPoisha: 500000 },
    { key: '2026-12-03', count: 2, totalPoisha: 600000, expectedPoisha: 400000 },
  ] };
  it('by day: expected, collected and rate per row, and the rate of the totals', () => {
    const d = buildCollections('day', raw, ctx());
    const rows = d.sections[0]!.rows;
    expect(rows.map((r) => r.cells.rate)).toEqual([90, 0, 150]);
    expect(rows.map((r) => r.tones?.rate)).toEqual(['success', 'danger', 'success']);
    expect(d.sections[0]!.totals).toEqual({ count: 6, expected: 1900000, total: 1500000, rate: 78.9 });
    const k = Object.fromEntries(d.kpis.map((x) => [x.id, x]));
    expect(k.collected!.value).toBe(1500000);
    expect(k.rate!.tone).toBe('warning');
    expect(k.avgReceipt!.value).toBe(250000);
    expect(k.activeDays!.value).toBe(2);
    expect(d.sections[0]!.chart?.kind).toBe('line');
  });
  it('a day with nothing due has no rate, not a division by zero', () => {
    const d = buildCollections('day', { items: [{ key: '2026-12-01', count: 1, totalPoisha: 100, expectedPoisha: 0 }] }, ctx());
    expect(d.sections[0]!.rows[0]!.cells.rate).toBeNull();
    expect(d.kpis.find((x) => x.id === 'rate')!.value).toBeNull();
  });
  it('by staff: sorted by amount with shares, and narrowed to one person', () => {
    const r = { items: [{ key: 'u1', name: nm('করিম'), count: 1, totalPoisha: 100 }, { key: 'u2', name: nm('রহিম'), count: 3, totalPoisha: 300 }] };
    const all = buildCollections('staff', r, ctx());
    expect(all.sections[0]!.rows.map((x) => x.cells.staff)).toEqual(['রহিম', 'করিম']);
    expect(all.sections[0]!.rows.map((x) => x.cells.share)).toEqual([75, 25]);
    const one = buildCollections('staff', r, ctx({ staffId: 'u1' }));
    expect(one.sections[0]!.rows).toHaveLength(1);
    expect(one.sections[0]!.totals?.total).toBe(100);
  });
  it('by method and branch name their groups', () => {
    const m = buildCollections('method', { items: [{ key: 'cash', count: 1, totalPoisha: 100 }, { key: 'weird', count: 1, totalPoisha: 50 }] }, ctx());
    expect(m.sections[0]!.rows.map((x) => x.cells.method)).toEqual(['rep.method.cash', 'weird']);
    const b = buildCollections('branch', { items: [{ key: 'b1', name: nm('গলাচিপা'), code: 'GLC', count: 1, totalPoisha: 100 }] }, ctx());
    expect(b.sections[0]!.rows[0]!.cells.branch).toBe('গলাচিপা (GLC)');
  });
});

describe('portfolio', () => {
  const raw = {
    branches: [
      { branchId: 'b1', name: nm('এক'), loans: 10, outstandingPoisha: 1000000, principalPoisha: 1500000, activeLoans: 10, arrearsPoisha: 40000 },
      { branchId: 'b2', name: nm('দুই'), loans: 5, outstandingPoisha: 3000000, principalPoisha: 4000000, activeLoans: 5, arrearsPoisha: 900000 },
    ],
    ageing: [{ key: 'current', loans: 12, outstandingPoisha: 3500000, arrearsPoisha: 0 }, { key: 'd1_7', loans: 3, outstandingPoisha: 500000, arrearsPoisha: 940000 }],
    trend: [{ date: '2026-12-01', outstandingPoisha: 4100000, arrearsPoisha: 900000, activeLoans: 15, membersInArrears: 4 }],
  };
  it('arrears rate per branch with a colour, biggest branch first, totals add up', () => {
    const d = buildPortfolio(raw, ctx());
    const main = d.sections[0]!;
    expect(main.rows.map((r) => r.cells.branch)).toEqual(['দুই', 'এক']);
    expect(main.rows.map((r) => r.cells.arrearsRate)).toEqual([30, 4]);
    expect(main.rows.map((r) => r.tones?.arrearsRate)).toEqual(['danger', 'success']);
    expect(main.totals).toMatchObject({ loans: 15, outstanding: 4000000, arrears: 940000, arrearsRate: 23.5 });
    expect(d.kpis.find((k) => k.id === 'arrearsRate')!.tone).toBe('danger');
    expect(d.kpis.find((k) => k.id === 'avgOutstanding')!.value).toBe(266667);
  });
  it('has an ageing table and a trend section with a line chart', () => {
    const d = buildPortfolio(raw, ctx());
    expect(d.sections.map((s) => s.id)).toEqual(['main', 'ageing', 'trend']);
    expect(d.sections[1]!.totals).toMatchObject({ loans: 15, outstanding: 4000000, arrears: 940000 });
    expect(d.sections[2]!.chart?.kind).toBe('line');
    expect(d.sections[2]!.rows[0]!.cells.arrearsRate).toBe(22);
  });
  it('an older server without arrears numbers still reports the portfolio', () => {
    const d = buildPortfolio({ branches: [{ branchId: 'b1', loans: 2, outstandingPoisha: 100, principalPoisha: 200 }], trend: [] }, ctx());
    expect(d.sections.map((s) => s.id)).toEqual(['main', 'trend']);
    expect(d.sections[0]!.rows[0]!.cells.arrears).toBe(0);
  });
});

describe('customers in arrears', () => {
  const raw = {
    total: 3,
    truncated: false,
    items: [
      { id: 'c1', code: 'GLC-1', name: nm('রহিম'), phone: '+8801712345678', payState: 'missedOne', branch: { id: 'b1', name: nm('গলাচিপা') }, assignee: { id: 'u1', name: nm('কর্মী এক') }, totals: { arrearsPoisha: 50000, outstandingPoisha: 400000, daysOverdue: 5, nextDueDate: '2026-12-08' } },
      { id: 'c2', code: 'GLC-2', name: nm('করিম'), phone: '01812345678', payState: 'bad', totals: { arrearsPoisha: 900000, outstandingPoisha: 1000000, daysOverdue: 70 } },
      { id: 'c3', code: 'GLC-3', name: nm('সালমা'), payState: 'missedMany', totals: { arrearsPoisha: 900000, outstandingPoisha: 2000000, daysOverdue: 20 } },
    ],
  };
  it('lists the biggest arrears first (ties by delay), masks phones and never carries an NID', () => {
    const d = buildArrears(raw, ctx());
    const rows = d.sections[0]!.rows;
    expect(rows.map((r) => r.key)).toEqual(['c2', 'c3', 'c1']);
    expect(rows.map((r) => r.cells.phone)).toEqual(['018****5678', '', '017****5678']);
    expect(JSON.stringify(d)).not.toMatch(/01712345678|01812345678|nid/i);
    expect(d.sections[0]!.columns.map((c) => c.id)).not.toContain('nid');
    expect(rows[0]!.tones).toMatchObject({ arrears: 'overdue', days: 'danger', payState: 'overdue' });
  });
  it('totals, kpis and a summary by pay state', () => {
    const d = buildArrears(raw, ctx());
    expect(d.sections[0]!.totals).toEqual({ arrears: 1850000, outstanding: 3400000 });
    expect(d.kpis.find((k) => k.id === 'members')!.value).toBe(3);
    expect(d.kpis.find((k) => k.id === 'maxDays')!.value).toBe(70);
    expect(d.sections[1]!.id).toBe('byState');
    expect(d.sections[1]!.rows.map((r) => r.key)).toEqual(['bad', 'missedMany', 'missedOne']);
    expect(d.sections[1]!.totals?.share).toBe(100);
  });
  it('says so when the list was cut', () => {
    expect(buildArrears({ ...raw, truncated: true, total: 9000 }, ctx()).notes).toEqual([{ id: 'truncated', vars: { n: 3, total: 9000 } }]);
    expect(buildArrears(raw, ctx()).notes).toEqual([]);
  });
});

describe('staff performance and promises', () => {
  it('staff: sorted by collected with the share of the total', () => {
    const d = buildStaff({ rows: [{ userId: 'u1', name: nm('এক'), receipts: 2, collectedPoisha: 100, promises: 1 }, { userId: 'u2', name: null, receipts: 6, collectedPoisha: 300, promises: 2 }] }, ctx(), (id) => `ID:${id}`);
    expect(d.sections[0]!.rows.map((r) => r.cells.name)).toEqual(['ID:u2', 'এক']);
    expect(d.sections[0]!.rows.map((r) => r.cells.share)).toEqual([75, 25]);
    expect(d.sections[0]!.rows[0]!.cells.avg).toBe(50);
  });
  const p = {
    rows: [{ status: 'kept', count: 6, promisedPoisha: 600, paidPoisha: 600 }, { status: 'broken', count: 2, promisedPoisha: 200, paidPoisha: 0 }],
    totals: { count: 8, promisedPoisha: 800, paidPoisha: 600 },
    keptRatePct: 75,
    brokenWithoutFollowUp: 1,
    byStaff: [
      { staff: { id: 'u1', name: nm('এক') }, made: 5, kept: 4, partiallyKept: 0, broken: 1, resolved: 0, promisedPoisha: 500, paidPoisha: 400 },
      { staff: { id: 'u2', name: nm('দুই') }, made: 3, kept: 2, partiallyKept: 0, broken: 1, resolved: 0, promisedPoisha: 300, paidPoisha: 200 },
    ],
  };
  it('promises: kept rate per person and overall, broken and broken without follow-up', () => {
    const d = buildPromises(p, ctx(), (id) => id);
    expect(d.sections[0]!.rows.map((r) => r.cells.keptRate)).toEqual([80, 66.7]);
    expect(d.kpis.find((k) => k.id === 'keptRate')!.value).toBe(75);
    expect(d.kpis.find((k) => k.id === 'brokenNoFollowUp')!.tone).toBe('danger');
    expect(d.sections.map((s) => s.id)).toEqual(['main', 'byStatus']);
    expect(d.notes).toEqual([{ id: 'brokenNoFollowUp', vars: { n: 1 } }]);
  });
  it('promises narrowed to one person works out that person\'s own rate', () => {
    const d = buildPromises(p, ctx({ staffId: 'u2' }), (id) => id);
    expect(d.kpis.find((k) => k.id === 'keptRate')!.value).toBe(66.7);
    expect(d.sections[0]!.rows).toHaveLength(1);
  });
});

describe('attendance summary', () => {
  const staff = [{ id: 'u2', name: nm('দুই'), code: 'FS-002', branchIds: ['b1'] }, { id: 'u1', name: nm('এক'), code: 'FS-001', branchIds: ['b1'] }];
  const days = [
    { userId: 'u1', date: '2026-12-01', status: 'present' },
    { userId: 'u1', date: '2026-12-02', status: 'late', lateMin: 20 },
    { userId: 'u1', date: '2026-12-03', status: 'absent' },
    { userId: 'u1', date: '2026-12-04', status: 'half_day' },
    { userId: 'u1', date: '2026-12-05', status: 'off' },
    { userId: 'u2', date: '2026-12-01', status: 'leave' },
  ];
  it('counts present (with half days), late, absent and leave per person; weekly offs count for nothing', () => {
    const d = buildAttendance({ staff, days }, ctx());
    const [u1, u2] = d.sections[0]!.rows;
    expect(u1!.key).toBe('u1');
    expect(u1!.cells).toMatchObject({ present: 2, late: 1, absent: 1, leave: 0, lateMin: 20, attRate: 75 });
    expect(u2!.cells).toMatchObject({ present: 0, late: 0, absent: 0, leave: 1, attRate: null });
    expect(d.sections[0]!.totals).toMatchObject({ present: 2, late: 1, absent: 1, leave: 1, attRate: 75 });
    expect(d.kpis.find((k) => k.id === 'attRate')!.tone).toBe('warning');
  });
  it('a person with no days still appears with zeros; one person can be picked', () => {
    expect(buildAttendance({ staff, days: [] }, ctx()).sections[0]!.rows).toHaveLength(2);
    expect(buildAttendance({ staff, days }, ctx({ staffId: 'u2' })).sections[0]!.rows.map((r) => r.key)).toEqual(['u2']);
  });
});

describe('loans reaching maturity', () => {
  const raw = {
    total: 3, truncated: false,
    items: [
      { id: 'l2', loanNo: 'LN-2', customer: { id: 'c2', name: nm('করিম'), code: 'C2' }, branchId: 'b1', takenOn: '2026-06-01', maturityDate: '2026-12-20', paidPoisha: 100, outstandingPoisha: 900, arrearsPoisha: 0, maturedUnpaid: false },
      { id: 'l1', loanNo: 'LN-1', customer: { id: 'c1', name: nm('রহিম'), code: 'C1' }, branchId: 'b1', maturityDate: '2026-12-01', paidPoisha: 500, outstandingPoisha: 500, arrearsPoisha: 200, maturedUnpaid: true },
      { id: 'l3', loanNo: 'LN-3', branchId: 'b2', maturityDate: '2026-12-08', outstandingPoisha: 300, arrearsPoisha: 0 },
    ],
  };
  it('orders by maturity date, counts the days left against today and flags matured unpaid', () => {
    const d = buildMaturity(raw, ctx());
    const rows = d.sections[0]!.rows;
    expect(rows.map((r) => r.key)).toEqual(['l1', 'l3', 'l2']);
    expect(rows.map((r) => r.cells.left)).toEqual([-5, 2, 14]);
    expect(rows[0]!.tones).toMatchObject({ left: 'danger', arrears: 'overdue', state: 'overdue' });
    expect(rows[1]!.tones?.left).toBe('warning');
    expect(rows[0]!.cells.state).toBe('rep.maturity.unpaid');
    expect(d.sections[0]!.totals).toEqual({ paid: 600, outstanding: 1700, arrears: 200 });
    expect(d.kpis.find((k) => k.id === 'soon')!.value).toBe(1);
    expect(d.kpis.find((k) => k.id === 'unpaid')!.value).toBe(1);
  });
});
