import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { initI18n, i18n } from '@/shared/i18n';
import { TooltipProvider } from '@/shared/ui/primitives';
import bn from '../i18n/bn.json';
import en from '../i18n/en.json';
import { useUi } from '@/shared/lib/ui-store';
import { InboxRow, inboxHref } from '../components/inbox-item';
import type { InboxItem } from '../api/inbox';

beforeAll(() => {
  initI18n({ inbox: { bn, en } }, 'en');
});
afterEach(cleanup);

const broken: InboxItem = {
  id: 'i1',
  type: 'promise.broken',
  severity: 'medium',
  status: 'open',
  createdAt: '2026-12-02T04:00:00Z',
  link: '/customers/c1',
  summary: { en: 'Promise broken', bn: 'প্রতিশ্রুতি ভঙ্গ' },
  context: {
    customer: { id: 'c1', name: { en: 'Rahim Uddin', bn: 'রহিম উদ্দিন' }, code: 'C-1042' },
    staff: { id: 'u1', name: { en: 'Karim', bn: 'করিম' }, branchCode: 'BRL01' },
    amountPoisha: 200_000,
    date: '2026-11-20',
    breakCount: 3,
    promiseId: 'p1',
  },
};

const wrap = (item: InboxItem) => render(<TooltipProvider><ul><InboxRow item={item} /></ul></TooltipProvider>);

describe('inbox row context (FR-W-083, contract 1.62.0)', () => {
  it('a broken promise names the customer, who took the promise and the promised amount, and still opens the customer', async () => {
    await i18n.changeLanguage('en');
    wrap(broken);
    expect(screen.getByRole('link', { name: 'Rahim Uddin' })).toHaveAttribute('href', '/customers/c1');
    expect(screen.getByText('C-1042')).toBeInTheDocument();
    expect(screen.getByTestId('inbox-ctx-staff')).toHaveTextContent('Promised by Karim · BRL01');
    expect(screen.getByTestId('inbox-ctx-amount')).toHaveTextContent('Promised ৳2,000');
    expect(screen.getByText('Broken 3 times')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Open customer/ })).toHaveAttribute('href', '/customers/c1');
  });

  it('reads in Bangla', async () => {
    await i18n.changeLanguage('bn');
    useUi.setState({ locale: 'bn' });
    wrap(broken);
    expect(screen.getByRole('link', { name: 'রহিম উদ্দিন' })).toBeInTheDocument();
    expect(screen.getByTestId('inbox-ctx-staff')).toHaveTextContent('Promise নিয়েছেন করিম · BRL01');
    useUi.setState({ locale: 'en' });
    await i18n.changeLanguage('en');
  });

  it('an item from an older server without context keeps the plain summary', () => {
    wrap({ ...broken, context: undefined });
    expect(screen.getByText('Promise broken')).toBeInTheDocument();
    expect(screen.queryByTestId('inbox-ctx-staff')).toBeNull();
  });
});

describe('inbox row: second address to approve (FR-W-085, contract 1.65.0)', () => {
  it('names the customer, who asked and the asked-for address, and opens the approvals list', async () => {
    await i18n.changeLanguage('en');
    wrap({
      ...broken,
      id: 'i9', type: 'customer.address_request', severity: 'low', link: '/customers/address-requests',
      context: { customer: { id: 'c1', name: { en: 'Rahim Uddin', bn: 'রহিম উদ্দিন' }, code: 'C-1042' }, staff: { id: 'u1', name: { en: 'Karim', bn: 'করিম' }, branchCode: 'BRL01' }, text: 'বাজার রোড ৫' },
    });
    expect(screen.getByText('Second address to approve')).toBeInTheDocument();
    expect(screen.getByTestId('inbox-ctx-staff')).toHaveTextContent('Requested by Karim · BRL01');
    expect(screen.getByTestId('inbox-ctx-text')).toHaveTextContent('New address বাজার রোড ৫');
    expect(screen.getByRole('link', { name: /Review/ })).toHaveAttribute('href', expect.stringMatching(/^\/address-requests\/?$/));
  });

  it('keeps other links as they are', () => {
    expect(inboxHref('/customers/c1/')).toBe('/customers/c1/');
    expect(inboxHref('/customers/address-requests?status=pending')).toBe('/address-requests/?status=pending');
  });
});

describe('who made the promise (contract 1.106.0, owner report)', () => {
  it('names the maker as "promised by" and the assignee as follow-up when they differ', async () => {
    await i18n.changeLanguage('en');
    useUi.setState({ locale: 'en' });
    wrap({ ...broken, context: { ...broken.context!, maker: { id: 'm1', name: { en: 'Nasrin', bn: 'নাসরিন' }, branchCode: 'BRL01' } } });
    expect(screen.getByTestId('inbox-ctx-staff')).toHaveTextContent('Promised by Nasrin · BRL01');
    expect(screen.getByTestId('inbox-ctx-followup')).toHaveTextContent('Follow-up Karim');
  });
  it('no follow-up line when the maker is the assignee', async () => {
    await i18n.changeLanguage('en');
    wrap({ ...broken, context: { ...broken.context!, maker: { id: 'u1', name: { en: 'Karim', bn: 'করিম' }, branchCode: 'BRL01' } } });
    expect(screen.getByTestId('inbox-ctx-staff')).toHaveTextContent('Promised by Karim');
    expect(screen.queryByTestId('inbox-ctx-followup')).toBeNull();
  });
  it('an item raised before 1.106.0 (no maker) shows staff, as before', async () => {
    await i18n.changeLanguage('en');
    wrap(broken);
    expect(screen.getByTestId('inbox-ctx-staff')).toHaveTextContent('Promised by Karim');
    expect(screen.queryByTestId('inbox-ctx-followup')).toBeNull();
  });
});
