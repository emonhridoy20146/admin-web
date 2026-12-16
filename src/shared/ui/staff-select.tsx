'use client';
import { useQuery } from '@tanstack/react-query';
import { fetchAllUsers } from '@/shared/api/all-users';
import { useTranslation } from 'react-i18next';
import { useBranchId, useUi } from '../lib/ui-store';
import { pickText } from '../lib/format';
import { cn } from '../lib/cn';
import { Select } from './form';

/** Field staff of the selected branch (active), for "who" filters on lists. */
export function useFieldStaffOptions(everyone = false) {
  const branchId = useBranchId();
  return useQuery({
    queryKey: ['shared', everyone ? 'all-users' : 'field-staff', branchId],
    queryFn: () => fetchAllUsers(everyone ? { branchId, active: true } : { branchId, role: 'field_staff', active: true }),
    staleTime: 5 * 60_000,
  });
}

/**
 * FR-W-063: "All staff" or one person. A person in the link who is not in the list (inactive, another branch) is kept
 * as an option so the filter still shows what it filters by.
 */
export function StaffSelect({ value, onChange, className, label, knownName, everyone, allLabel }: { value: string; onChange: (id: string | null) => void; className?: string; label?: string; knownName?: string; /** every active user (managers, admins), not only field staff */ everyone?: boolean; allLabel?: string }) {
  const { t } = useTranslation();
  const locale = useUi((s) => s.locale);
  const staff = useFieldStaffOptions(everyone);
  const items = staff.data ?? [];
  const missing = value && !items.some((u) => u.id === value);
  return (
    <Select aria-label={label ?? t('staffFilter.label')} value={value} onChange={(e) => onChange(e.target.value || null)} className={cn('h-9 sm:w-52', className)} data-testid="staff-select">
      <option value="">{allLabel ?? t('staffFilter.all')}</option>
      {missing && <option value={value}>{knownName ?? t('staffFilter.one')}</option>}
      {items.map((u) => (
        <option key={u.id} value={u.id}>{pickText(u.name, locale)}</option>
      ))}
    </Select>
  );
}
