import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { mfApi, unwrapMf } from '@/shared/api/mf-client';
import type { components } from '@/shared/api/schema';
import type { LoanRowLike } from '../model/loan-row';

export type MfLoanListItem = components['schemas']['MfLoanListItem'];
/** What the server filters on the whole book (status, branch, search, maturity range). The rest is done on the page. */
export interface LoanServerFilters { q?: string; branchId?: string; status?: string; maturityFrom?: string; maturityTo?: string }

const CAP = 2000;

/**
 * Every loan of the filter, page after page. The loans endpoint pages by cursor only and has neither sort nor totals, and
 * it applies overdue / matured / due-today after paging, so the list page loads the book (capped) and sorts, filters,
 * counts and pages it itself. See the gaps in the PR.
 */
export const useAllLoans = (f: LoanServerFilters) =>
  useQuery({
    queryKey: ['mf-loans', 'all', f],
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const out: MfLoanListItem[] = [];
      let cursor: string | undefined;
      do {
        const r = await unwrapMf(mfApi.GET('/mf/loans', { params: { query: { ...f, cursor, limit: 100 } as never } }));
        out.push(...r.items);
        cursor = r.nextCursor ?? undefined;
      } while (cursor && out.length < CAP);
      return { items: out as unknown as (MfLoanListItem & LoanRowLike)[], truncated: !!cursor };
    },
  });
