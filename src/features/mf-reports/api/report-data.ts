import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { mfApi, unwrapMf } from '@/shared/api/mf-client';
import type { ArrearsRaw, AttendanceRaw, CollectionsRaw, LoanRow, MaturityRaw, MemberRow, PortfolioRaw, PromisesRaw, ReportId, StaffPerfRaw } from '../model/reports';

/**
 * Report data (FR-MF-200..209). The report endpoints answer one report each; the three lists field-api has no report for
 * (members in arrears, attendance by person, loans reaching maturity) are read page by page from the existing list endpoints:
 * at most `MAX_ROWS` rows, with progress while pages load, and a note when the list was cut.
 */
const K = 'mf-reports';
export const PAGE = 100;
export const MAX_ROWS = 3000;

export interface Params {
  from: string;
  to: string;
  month: string;
  branch: string;
  staff: string;
  /** pay states of the arrears list */
  pay: string[];
  today: string;
}
export interface Progress { loaded: number; total: number | null }

const q = <T extends Record<string, unknown>>(o: T) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== '' && v != null)) as never;
const get = async <T,>(path: string, query: Record<string, unknown>): Promise<T> =>
  (await unwrapMf((mfApi.GET as unknown as (p: string, o: unknown) => Promise<{ data?: unknown; error?: unknown; response: Response }>)(path, { params: { query: q(query) } }))) as unknown as T;

/** Pages of a list (`items` + `nextCursor`), up to MAX_ROWS; `onProgress` reports how many rows are in. */
async function pages<T>(path: string, query: Record<string, unknown>, onProgress: (p: Progress) => void): Promise<{ items: T[]; total: number | null; truncated: boolean }> {
  const items: T[] = [];
  let cursor: string | null = null;
  let total: number | null = null;
  for (let n = 0; n < MAX_ROWS / PAGE + 1; n++) {
    const r: { items: T[]; nextCursor?: string | null; total?: number } = await get(path, { ...query, limit: PAGE, ...(cursor ? { cursor } : {}), ...(n === 0 ? { includeTotal: true } : {}) });
    items.push(...r.items);
    if (typeof r.total === 'number') total = r.total;
    onProgress({ loaded: items.length, total });
    cursor = r.nextCursor ?? null;
    if (!cursor) return { items, total, truncated: false };
    if (items.length >= MAX_ROWS) return { items: items.slice(0, MAX_ROWS), total, truncated: true };
  }
  return { items, total, truncated: true };
}

export const groupOf = (id: ReportId): 'day' | 'staff' | 'method' | 'branch' | null => (id.startsWith('collections-') ? (id.slice(12) as 'day' | 'staff' | 'method' | 'branch') : null);

/** The month of a day or month string and the days of a month up to `today`. */
export const monthEnd = (month: string): string => new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0)).toISOString().slice(0, 10);

export type RawOf = CollectionsRaw | PortfolioRaw | ArrearsRaw | MaturityRaw | StaffPerfRaw | PromisesRaw | AttendanceRaw;

async function load(id: ReportId, p: Params, onProgress: (x: Progress) => void): Promise<RawOf> {
  const branch = p.branch;
  const g = groupOf(id);
  if (g) return get<CollectionsRaw>('/mf/reports/collections', { from: p.from, to: p.to, branchId: branch, groupBy: g });
  switch (id) {
    case 'portfolio': {
      const [pf, trend] = await Promise.all([
        get<Omit<PortfolioRaw, 'trend'>>('/mf/reports/portfolio', { branchId: branch }),
        get<{ items: PortfolioRaw['trend'] }>('/mf/reports/portfolio-trend', { from: p.from, to: p.to, branchId: branch }),
      ]);
      return { branches: pf.branches, ageing: pf.ageing, trend: trend.items };
    }
    case 'arrears': {
      const r = await pages<MemberRow>('/mf/customers', { branchId: branch, status: 'active', payState: p.pay.join(','), assigneeId: p.staff, sort: '-arrearsPoisha' }, onProgress);
      return { ...r, items: r.items.filter((c) => (c.totals?.arrearsPoisha ?? 0) > 0) } satisfies ArrearsRaw;
    }
    case 'maturity': {
      const r = await pages<LoanRow>('/mf/loans', { branchId: branch, status: 'active', maturityFrom: p.from, maturityTo: p.to }, onProgress);
      // the server narrows by these; a client that gets more (an older server) still shows only what the filters say
      return { ...r, items: r.items.filter((l) => (!p.from || l.maturityDate >= p.from) && (!p.to || l.maturityDate <= p.to) && (!l.status || l.status === 'active')) } satisfies MaturityRaw;
    }
    case 'staff': return get<StaffPerfRaw>('/mf/reports/staff-performance', { month: p.month, branchId: branch });
    case 'promises': return get<PromisesRaw>('/mf/reports/promises', { month: p.month, branchId: branch });
    case 'attendance': {
      const [days, users] = await Promise.all([
        get<{ items: AttendanceRaw['days'] }>('/mf/attendance/days', { from: `${p.month}-01`, to: monthEnd(p.month) < p.today ? monthEnd(p.month) : p.today, branchId: branch }),
        get<{ items: { id: string; name?: AttendanceRaw['staff'][number]['name']; employeeCode?: string; active?: boolean; branchIds?: string[] }[] }>('/mf/users', { role: 'mf_field_staff', branchId: branch, limit: 100 }),
      ]);
      return { days: days.items, staff: users.items.filter((u) => u.active !== false).map((u) => ({ id: u.id, name: u.name, code: u.employeeCode, branchIds: u.branchIds ?? [] })) };
    }
  }
  throw new Error(`unknown report ${id}`);
}

/** One report's raw answer. Cached per report and filters; `progress` counts rows while a paged list loads. */
export function useRawReport(id: ReportId, p: Params, enabled = true) {
  const [progress, setProgress] = useState<Progress | null>(null);
  // the day is not a filter: a report keeps its answer when the clock passes midnight until it is refetched
  const key = useMemo(() => ({ ...p, today: undefined }), [p]);
  const query = useQuery({
    queryKey: [K, 'report', id, key],
    enabled,
    staleTime: 60_000,
    queryFn: async () => {
      setProgress(null);
      try { return await load(id, p, setProgress); } finally { setProgress(null); }
    },
  });
  return { ...query, progress };
}

/** id → name of the field staff, so a report shows a person and not an id; also the options of the staff filter. */
export function useReportStaff() {
  const query = useQuery({ queryKey: [K, 'staff'], staleTime: 120_000, queryFn: () => get<{ items: { id: string; name?: { bn?: string; en?: string }; employeeCode?: string; branchIds?: string[]; role?: string }[] }>('/mf/users', { role: 'mf_field_staff', limit: 100 }) });
  return { list: query.data?.items ?? [], isLoading: query.isLoading };
}
