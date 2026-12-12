import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { initI18n } from '@/shared/i18n';
import { setFormatPrefs } from '@/shared/lib/format';
import { UpdatedAt } from '../updated-at';

/** FR-W-088: when the list was last read (Asia/Dhaka), whether it reloads by itself, and a button to reload now. */
const AT = Date.parse('2026-12-12T04:42:00.000Z'); // 10:42 AM in Dhaka

beforeAll(() => {
  initI18n({}, 'en');
  setFormatPrefs({ locale: 'en', bnDigits: false });
});
afterEach(cleanup);

describe('UpdatedAt', () => {
  it('shows nothing before the first answer', () => {
    const { container } = render(<UpdatedAt at={0} state="on" />);
    expect(container).toBeEmptyDOMElement();
  });

  it('shows the Dhaka time and that the list refreshes by itself', () => {
    render(<UpdatedAt at={AT} state="on" />);
    expect(screen.getByTestId('updated-at')).toHaveTextContent(/Updated 10:42 AM\s*· refreshes by itself/);
  });

  it('says it is waiting while a record is open', () => {
    render(<UpdatedAt at={AT} state="paused" />);
    expect(screen.getByTestId('updated-at')).toHaveTextContent('waiting while a record is open');
  });

  it('shows only the time when there is no timer, and reloads on the button', () => {
    const onRefresh = vi.fn();
    render(<UpdatedAt at={AT} state="off" onRefresh={onRefresh} />);
    expect(screen.getByTestId('updated-at')).toHaveTextContent(/^Updated 10:42 AM$/);
    fireEvent.click(screen.getByRole('button', { name: 'Refresh now' }));
    expect(onRefresh).toHaveBeenCalledOnce();
  });

  it('disables the button while a reload is running', () => {
    render(<UpdatedAt at={AT} state="on" fetching onRefresh={() => {}} />);
    expect(screen.getByRole('button', { name: 'Refresh now' })).toBeDisabled();
  });
});
