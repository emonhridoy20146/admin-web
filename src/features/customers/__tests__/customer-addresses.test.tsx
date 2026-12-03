import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { initI18n, i18n } from '@/shared/i18n';
import { setFormatPrefs } from '@/shared/lib/format';
import { useSession } from '@/shared/auth/session';
import { useUi } from '@/shared/lib/ui-store';
import bn from '../i18n/bn.json';
import en from '../i18n/en.json';
import { CustomerAddresses, CustomerAddressLines } from '../components/customer-addresses';
import type { CustomerDetail } from '../api/customers';

/** FR-W-085 (contract 1.65.0): the ERP and the secondary address on the customer page / drawer, with their buttons. */
const karim = { id: 'u1', name: 'Karim', branchCode: 'BRL01' };
const base: CustomerDetail = { id: 'c1', code: 'C-1', name: { en: 'Rahim', bn: 'রহিম' }, address: 'Vill Kalatala, Barishal' } as CustomerDetail;
const withAddr: CustomerDetail = {
  ...base,
  secondaryAddress: { text: 'বাজার রোড, মসজিদের পাশে', addedBy: karim, addedAt: '2026-12-01T04:00:00Z', updatedBy: null, updatedAt: null, source: 'field' },
  secondaryAddressPending: { requestId: 'r1', kind: 'edit', text: 'New road 5', reason: 'Moved house', requestedBy: { id: 'u2', name: 'Salma', branchCode: 'BRL01' }, requestedAt: '2026-12-02T04:00:00Z', offlineConflict: true },
};

function view(c: CustomerDetail, perms: string[]) {
  useSession.setState({ permissions: new Set(['customer.view', ...perms]), user: { id: 'me' } as never });
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity, enabled: false } } });
  return render(<QueryClientProvider client={qc}><CustomerAddresses c={c} /></QueryClientProvider>);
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

describe('CustomerAddresses', () => {
  it('labels the ERP address and the second address with who added it, and shows the waiting change', () => {
    view(withAddr, []);
    expect(screen.getByText('ERP')).toBeInTheDocument();
    expect(screen.getByTestId('erp-address')).toHaveTextContent('Vill Kalatala, Barishal');
    const second = screen.getByTestId('second-address');
    expect(within(second).getByText('Second address')).toBeInTheDocument();
    expect(within(second).getByText('বাজার রোড, মসজিদের পাশে')).toHaveAttribute('lang', 'bn');
    expect(second).toHaveTextContent('Added by Karim · BRL01');
    expect(within(second).getByTestId('address-pending')).toHaveTextContent('Pending approval');
    const change = screen.getByTestId('address-pending-change');
    expect(change).toHaveTextContent('Asked to change it to: New road 5');
    expect(change).toHaveTextContent('Salma · BRL01');
    expect(change).toHaveTextContent('Reason: Moved house');
    expect(change).toHaveTextContent('Added offline while another address existed');
  });

  it('a reader gets only History', () => {
    view(withAddr, []);
    expect(screen.getByRole('button', { name: 'History' })).toBeInTheDocument();
    for (const b of ['Add', 'Edit', 'Remove', 'Request change']) expect(screen.queryByRole('button', { name: b })).toBeNull();
  });

  it('manage: Edit and Remove; request-only: Request change and who blocks it; Add when there is none', () => {
    view(withAddr, ['customer.address.manage', 'customer.address.request']);
    expect(screen.getByRole('button', { name: 'Edit' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Remove' })).toBeInTheDocument();
    cleanup();
    view(withAddr, ['customer.address.request']);
    expect(screen.getByRole('button', { name: 'Request change' })).toBeInTheDocument();
    expect(screen.getByText("Salma · BRL01's request is waiting for a decision")).toBeInTheDocument();
    cleanup();
    view(base, ['customer.address.request']);
    expect(screen.getByText('No second address yet')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add' })).toBeInTheDocument();
  });

  it('edit asks for a reason and refuses the same text', async () => {
    view({ ...withAddr, secondaryAddressPending: null }, ['customer.address.manage']);
    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByRole('heading', { name: 'Change the second address' })).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save change' }));
    expect(await within(dialog).findByText('This is the address it already has')).toBeInTheDocument();
    expect(within(dialog).getByText(/at least 5/i)).toBeInTheDocument();
  });

  it('header lines in Bangla', async () => {
    await act(() => i18n.changeLanguage('bn'));
    useUi.setState({ locale: 'bn' });
    render(<CustomerAddressLines c={withAddr} />);
    const lines = screen.getByTestId('address-lines');
    expect(lines).toHaveTextContent('ERP');
    expect(lines).toHaveTextContent('দ্বিতীয় ঠিকানা');
    expect(lines).toHaveTextContent('অনুমোদনের অপেক্ষায়');
  });
});
