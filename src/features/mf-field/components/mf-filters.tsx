'use client';
import { useTranslation } from 'react-i18next';
import { cn } from '@/shared/lib/cn';
import { useUi } from '@/shared/lib/ui-store';
import { pickText } from '@/shared/lib/format';
import { Select, SearchInput } from '@/shared/ui/form';
import { useMfBranches, useMfFieldStaff } from '../api/hooks';

/** "All branches" or one; the value is the MF branch id in the link. */
export function BranchFilter({ value, onChange, className }: { value: string; onChange: (id: string | null) => void; className?: string }) {
  const { t } = useTranslation('mf-field');
  const locale = useUi((s) => s.locale);
  const q = useMfBranches();
  return (
    <Select aria-label={t('filters.branch')} value={value} onChange={(e) => onChange(e.target.value || null)} className={cn('h-9 sm:w-44', className)} data-testid="mf-branch-filter">
      <option value="">{t('filters.allBranches')}</option>
      {(q.data ?? []).map((b) => <option key={b.id} value={b.id}>{pickText(b.name, locale)}</option>)}
    </Select>
  );
}

/** "All staff" or one field staff member by name (never an id). */
export function StaffFilter({ value, branchId, onChange, label, className }: { value: string; branchId?: string; onChange: (id: string | null) => void; label?: string; className?: string }) {
  const { t } = useTranslation('mf-field');
  const locale = useUi((s) => s.locale);
  const q = useMfFieldStaff(branchId || undefined);
  const items = q.data ?? [];
  return (
    <Select aria-label={label ?? t('filters.staff')} value={value} onChange={(e) => onChange(e.target.value || null)} className={cn('h-9 sm:w-48', className)} data-testid="mf-staff-filter">
      <option value="">{t('filters.allStaff')}</option>
      {value && !items.some((u) => u.id === value) && <option value={value}>{t('filters.oneStaff')}</option>}
      {items.map((u) => <option key={u.id} value={u.id}>{pickText(u.name, locale)}</option>)}
    </Select>
  );
}

/** A search box for the member (name, code, phone); the caller writes it to the link. */
export function MemberSearch({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  return <SearchInput value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} aria-label={placeholder} className="w-full sm:w-56 [&_input]:h-9" />;
}
