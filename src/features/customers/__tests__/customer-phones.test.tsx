import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { initI18n, i18n } from '@/shared/i18n';
import { setFormatPrefs } from '@/shared/lib/format';
import { useSession } from '@/shared/auth/session';
import { useUi } from '@/shared/lib/ui-store';
import bn from '../i18n/bn.json';
import en from '../i18n/en.json';
import { CustomerPhones } from '../components/customer-phones';
import type { CustomerDetail } from '../api/customers';

/** FR-CUS-016 (contract 1.70.0): the pencil is only on added numbers; the edit form is prefilled and checks like add. */
const c = {
  id: 'c1',
  code: 'C-1',
  phone: '01711000001',
  phones: ['01711000001', '01811000004'],
  phoneDetails: [
    { number: '01711000001', source: 'erp', primary: true },
    { number: '01811000004', source: 'field', primary: false, label: 'wife' },
  ],
} as unknown as CustomerDetail;

function view(perms: string[]) {
  useSession.setState({ permissions: new Set(['customer.view', ...perms]), user: { id: 'me' } as never });
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity, enabled: false } } });
  return render(<QueryClientProvider client={qc}><CustomerPhones c={c} /></QueryClientProvider>);
}

beforeAll(() => {
  initI18n({ customers: { bn, en } }, 'en');
});
beforeEach(() => setFormatPrefs({ locale: 'en', bnDigits: false }));
afterEach(async () => {
  cleanup();
  useUi.setState({ locale: 'en' });
  await act(() => i18n.changeLanguage('en'));
});

describe('CustomerPhones edit', () => {
  it('shows a pencil on the added number only, and none for a reader', () => {
    view(['customer.phone.manage', 'customer.phone.change']);
    expect(screen.getByRole('button', { name: 'Edit the number 01811000004' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Edit the number 01711000001' })).toBeNull();
    cleanup();
    view([]);
    expect(screen.queryByRole('button', { name: /Edit the number/ })).toBeNull();
  });

  it('adding numbers is not enough to change or remove one (customer.phone.change, field-api 1.71.0)', () => {
    view(['customer.phone.manage']);
    expect(screen.queryByRole('button', { name: /Edit the number/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /Remove the number|Remove/ })).toBeNull();
    expect(screen.getByRole('button', { name: /Add/ })).toBeInTheDocument();
  });

  it('opens prefilled, names a bad number, and closes on the same number without asking the server', () => {
    view(['customer.phone.manage', 'customer.phone.change']);
    fireEvent.click(screen.getByRole('button', { name: 'Edit the number 01811000004' }));
    const input = screen.getByLabelText(/Mobile number/) as HTMLInputElement;
    expect(input.value).toBe('01811000004');
    fireEvent.change(input, { target: { value: '01234' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(screen.getByText('Enter a Bangladesh mobile number (01XXXXXXXXX)')).toBeInTheDocument();
    fireEvent.change(input, { target: { value: '01711000001' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(screen.getByText('The customer already has this number')).toBeInTheDocument();
    fireEvent.change(input, { target: { value: ' 01811000004 ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(screen.queryByLabelText(/Mobile number/)).toBeNull();
  });
});
