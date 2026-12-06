import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { initI18n } from '@/shared/i18n';
import bn from '../i18n/bn.json';
import en from '../i18n/en.json';
import type { Person, RawDay } from '../model/attendance';
import { DayView } from '../components/day-view';
import { DayDrawer } from '../components/day-drawer';
import { EditDialog } from '../components/edit-dialog';

beforeAll(() => { initI18n({ 'mf-attendance': { bn, en } }, 'en'); });
afterEach(cleanup);

const people: Person[] = [
  { id: 'u1', name: 'Rahim', code: 'FS-001', branchId: 'b1', branchName: 'Galachipa' },
  { id: 'u2', name: 'Karim', code: 'FS-002', branchId: 'b1', branchName: 'Galachipa' },
];
const days = new Map<string, RawDay>([['u2', { userId: 'u2', status: 'absent' }]]);
const wrap = (ui: React.ReactElement) => <QueryClientProvider client={new QueryClient()}>{ui}</QueryClientProvider>;
const dayView = (canEdit: boolean) => (
  <DayView date="2026-12-01" today="2026-12-02" people={people} byUser={days} loading={false} error={null} onRetry={() => {}} query="" filter="all" onFilter={() => {}}
    canEdit={canEdit} openId="" onOpen={() => {}} onEdit={() => {}} onAbsent={() => {}} selection={new Set()} onSelection={() => {}} onBulkAbsent={() => {}} onClearFilters={() => {}} filtersActive={false} />
);

describe('"Mark absent" entry points', () => {
  it('shows the day-list button only with mf.attendance.manage, and not for someone already absent', () => {
    render(wrap(dayView(true)));
    const buttons = screen.getAllByTestId('att-absent');
    expect(buttons.length).toBeGreaterThan(0);
    for (const b of buttons) expect(b.getAttribute('aria-label')).toBe(en.markAbsentFor.replace('{{name}}', 'Rahim')); // Karim is already absent
    cleanup();
    render(wrap(dayView(false)));
    expect(screen.queryAllByTestId('att-absent')).toHaveLength(0);
    expect(screen.queryAllByTestId('att-correct')).toHaveLength(0);
  });

  it('shows the drawer button only with the permission', () => {
    const drawer = (canEdit: boolean) => <DayDrawer person={people[0]!} date="2026-12-01" day={{ userId: 'u1', status: 'present' }} today="2026-12-02" canEdit={canEdit} canRoute={false} onEdit={() => {}} onAbsent={() => {}} onClose={() => {}} />;
    render(wrap(drawer(true)));
    expect(screen.getByTestId('att-drawer-absent')).toBeInTheDocument();
    cleanup();
    render(wrap(drawer(false)));
    expect(screen.queryByTestId('att-drawer-absent')).toBeNull();
  });
});

describe('fix attendance dialog', () => {
  it('opens on "absent" for the direct path and asks only for a reason', () => {
    render(wrap(<EditDialog person={people[0]!} date="2026-12-01" mode="status" status="absent" onClose={() => {}} />));
    expect(screen.getByTestId('att-opt-absent')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.queryByTestId('att-absent-warning')).toBeNull(); // a past day: no "shift is running" warning
    fireEvent.click(screen.getByTestId('att-edit-save'));
    expect(screen.getByText(en.edit.errors.reason)).toBeInTheDocument();
  });

  it('asks for a status when none was chosen, and fills the reason from a quick reason', () => {
    const onClose = vi.fn();
    render(wrap(<EditDialog person={people[0]!} date="2026-12-01" onClose={onClose} />));
    fireEvent.click(screen.getByTestId('att-reason-sick'));
    expect(screen.getByLabelText(/Reason/)).toHaveValue(en.edit.reasons.sick);
    fireEvent.click(screen.getByTestId('att-edit-save'));
    expect(screen.getByText(en.edit.errors.pickStatus)).toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('suggests a punch time that is not in the future and flags a later time at once', () => {
    const today = new Date(Date.now() + 6 * 3600_000).toISOString().slice(0, 10);
    const hm = new Date(Date.now() + 6 * 3600_000).toISOString().slice(11, 16);
    render(wrap(<EditDialog person={people[0]!} date={today} mode="punch" onClose={() => {}} />));
    const input = screen.getByLabelText(/Time/) as HTMLInputElement;
    expect(input.value <= hm || hm < '00:05').toBe(true);
    if (hm < '23:59') {
      fireEvent.change(input, { target: { value: '23:59' } });
      expect(screen.getByText(en.edit.errors.future)).toBeInTheDocument();
    }
  });
});
