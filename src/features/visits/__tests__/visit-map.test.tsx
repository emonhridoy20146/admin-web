import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { initI18n, i18n } from '@/shared/i18n';
import bn from '../i18n/bn.json';
import en from '../i18n/en.json';
import type { Visit } from '../api/visits';

// Leaflet needs a real browser; the map itself is a visual aid, so the test checks what it is given.
const mapProps = vi.hoisted(() => ({ last: null as null | { markers?: { id: string }[]; lines?: unknown[] } }));
vi.mock('@/shared/map/map-view', () => ({
  MapView: (p: { label: string; markers?: { id: string }[]; lines?: unknown[] }) => {
    mapProps.last = p;
    return <div role="img" aria-label={p.label} />;
  },
}));
const gate = vi.hoisted(() => ({ perms: new Set<string>(['customer.view', 'location.history.view']) }));
vi.mock('@/shared/feature/useGate', () => ({ useGate: () => ({ can: (k: string) => gate.perms.has(k), flag: () => true }) }));

const { VisitMap } = await import('../components/visit-map');

const visit = (over: Partial<Visit> = {}): Visit => ({
  id: 'v1',
  clientId: '0190a0b0-0000-7000-8000-000000000001',
  customerId: 'c1',
  userId: 'u1',
  checkInAt: '2026-11-15T04:00:00Z',
  businessDate: '2026-11-15',
  outcome: 'not_home',
  geo: { lat: 22.7115, lng: 90.3702, accuracyM: 12, mock: false },
  customerPin: { lat: 22.7105, lng: 90.3702 },
  distanceToPinM: 111,
  flags: [],
  customer: { id: 'c1', name: { bn: 'করিম', en: 'Karim' }, code: 'C-1' },
  user: { id: 'u1', name: 'Rakib' },
  ...over,
});

beforeAll(() => {
  initI18n({ visits: { bn, en } }, 'en');
});
afterEach(cleanup);

describe('VisitMap (FR-VIS-007)', () => {
  it('draws the visit point and the customer pin joined by a line, with the distance and the route link', async () => {
    await i18n.changeLanguage('en');
    render(<VisitMap visit={visit()} />);
    expect(screen.getByRole('img', { name: /Map of the visit point/ })).toBeInTheDocument();
    expect(mapProps.last?.markers?.map((m) => m.id)).toEqual(['pin', 'visit']);
    expect(mapProps.last?.lines).toHaveLength(1);
    expect(screen.getByTestId('visit-map-caption')).toHaveTextContent('111 m from the pin');
    expect(screen.getByRole('link', { name: 'Open in the big map' })).toHaveAttribute('href', expect.stringMatching(/^\/routes\/?\?user=u1&date=2026-11-15$/));
  });

  it('falls back to the customer map, and says why there is no point', async () => {
    await i18n.changeLanguage('en');
    gate.perms = new Set(['customer.view']);
    render(<VisitMap visit={visit({ geo: null, geoUnavailableReason: 'off_duty', distanceToPinM: null })} />);
    expect(mapProps.last?.markers?.map((m) => m.id)).toEqual(['pin']);
    expect(screen.getByTestId('visit-map-caption')).toHaveTextContent('No visit location; customer pin only');
    expect(screen.getByRole('link', { name: 'Open in the big map' })).toHaveAttribute('href', expect.stringMatching(/^\/map\/?\?at=22\.71050,90\.37020,17&drawer=customer:c1$/)); // Link drops the trailing slash in tests
    gate.perms = new Set(['customer.view', 'location.history.view']);
  });

  it('shows nothing without a point or a pin, and no link without permission', async () => {
    const { container } = render(<VisitMap visit={visit({ geo: null, customerPin: null, distanceToPinM: null })} />);
    expect(container).toBeEmptyDOMElement();
    gate.perms = new Set();
    render(<VisitMap visit={visit()} />);
    expect(screen.queryByRole('link')).toBeNull();
    gate.perms = new Set(['customer.view', 'location.history.view']);
  });

  it('speaks Bangla', async () => {
    await i18n.changeLanguage('bn');
    render(<VisitMap visit={visit()} />);
    expect(screen.getByText('বড় ম্যাপে দেখুন')).toBeInTheDocument();
    expect(screen.getByTestId('visit-map-caption').textContent).toMatch(/^পিন থেকে দূরত্ব .+ মি$/);
  });
});
