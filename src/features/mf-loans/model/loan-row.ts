import { addDays, todayDhaka } from '@/shared/lib/time';

export interface LoanRowLike {
  id: string;
  loanNo: string;
  branchId: string;
  takenOn: string;
  maturityDate: string;
  principalPoisha: number;
  openingReceivablePoisha: number;
  outstandingPoisha: number;
  arrearsPoisha: number;
  daysOverdue: number;
  maturedUnpaid: boolean;
  dueToday: boolean;
  status: string;
  plan?: { frequency: string; firstDueDate: string } | null;
  customer: { id: string; name: { bn: string; en?: string }; code: string };
}

const MONTH_MS = 86400_000;
const addMonths = (d: string, n: number) => {
  const [y, m, day] = d.split('-').map(Number) as [number, number, number];
  const dt = new Date(Date.UTC(y, m - 1 + n, day));
  return dt.toISOString().slice(0, 10);
};

/**
 * The next instalment date, worked out from the plan (the list endpoint does not send the schedule): the first due date
 * plus whole periods, the first one that is not before today. Null for a loan that is not active or past its maturity.
 */
export function nextDueOf(l: Pick<LoanRowLike, 'plan' | 'status' | 'maturityDate'>, today: string = todayDhaka()): string | null {
  if (l.status !== 'active' || !l.plan?.firstDueDate) return null;
  const first = l.plan.firstDueDate;
  let d = first;
  if (d < today) {
    if (l.plan.frequency === 'monthly') { let k = 0; while (d < today && k < 600) { k += 1; d = addMonths(first, k); } }
    else {
      const step = l.plan.frequency === 'daily' ? 1 : 7;
      const days = Math.ceil((Date.parse(today) - Date.parse(first)) / MONTH_MS / step) * step;
      d = addDays(first, days);
    }
  }
  return d <= l.maturityDate ? d : null;
}

export const LOAN_SORTS = ['loanNo', 'name', 'takenOn', 'maturityDate', 'principalPoisha', 'outstandingPoisha', 'arrearsPoisha', 'daysOverdue'] as const;
export type LoanSortKey = (typeof LOAN_SORTS)[number];

const valueOf = (l: LoanRowLike, k: LoanSortKey): string | number => (k === 'name' ? l.customer.name.bn : l[k]);

/** Sort a copy; `-key` is descending. Equal rows keep the order they came in. */
export function sortLoans<T extends LoanRowLike>(rows: T[], sort: string): T[] {
  const desc = sort.startsWith('-');
  const key = sort.replace(/^-/, '') as LoanSortKey;
  if (!(LOAN_SORTS as readonly string[]).includes(key)) return rows;
  const out = rows.map((r, i) => [r, i] as const);
  out.sort(([a, i], [b, j]) => {
    const x = valueOf(a, key), y = valueOf(b, key);
    const c = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), 'bn');
    return (desc ? -c : c) || i - j;
  });
  return out.map(([r]) => r);
}

export function totalsOf(rows: LoanRowLike[]) {
  return {
    count: rows.length,
    principalPoisha: rows.reduce((s, l) => s + l.principalPoisha, 0),
    outstandingPoisha: rows.reduce((s, l) => s + Math.max(0, l.outstandingPoisha), 0),
    arrearsPoisha: rows.reduce((s, l) => s + l.arrearsPoisha, 0),
    overdue: rows.filter((l) => l.daysOverdue > 0).length,
    maturedUnpaid: rows.filter((l) => l.maturedUnpaid).length,
  };
}
