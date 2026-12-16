import { Map as MapIcon, MapPinHouse, MapPinned, Users } from 'lucide-react';
import type { FeatureManifest } from '@/shared/feature/types';
import { EV } from '@/shared/feature/events';
import bn from './i18n/bn.json';
import en from './i18n/en.json';
import { useProposals } from './api/customers';
import { usePendingAddressRequests } from './api/secondary-address';

/** Nav badge: pin proposals waiting for a decision. */
function usePendingPins(): number | undefined {
  return useProposals('pending').data?.length || undefined;
}

export const customersManifest: FeatureManifest = {
  name: 'customers',
  flag: 'module.customers',
  routes: [
    { path: '/customers', title: 'customers:title', permission: 'customer.view', navGroup: 'field', icon: Users, order: 10 },
    { path: '/customers/view', title: 'customers:title', permission: 'customer.view', hidden: true },
    { path: '/map', title: 'customers:map.title', permission: 'customer.view', navGroup: 'field', icon: MapIcon, order: 11 },
    { path: '/pin-approvals', title: 'customers:pins.title', permission: 'customer.location.approve', navGroup: 'field', icon: MapPinned, order: 12, useBadge: usePendingPins },
    // FR-W-085 (contract 1.65.0): not under /customers/ — hosts rewrite /customers/<anything>/ to the customer page (ADR-W41)
    { path: '/address-requests', title: 'customers:addr.req.title', permission: 'customer.address.approve', navGroup: 'field', icon: MapPinHouse, order: 12.5, useBadge: usePendingAddressRequests },
  ],
  permissions: ['customer.view', 'customer.export', 'customer.location.approve', 'customer.phone.manage', 'customer.phone.change', 'customer.address.request', 'customer.address.approve', 'customer.address.manage', 'assignment.manage'],
  events: { emits: [EV.customerAddressChanged], listens: [EV.customerTagged, EV.collectionResolved, EV.assignmentChanged] },
  commands: [
    { id: 'customers.map', title: 'customers:map.title', icon: MapIcon, href: '/map/', permission: 'customer.view' },
    { id: 'customers.pins', title: 'customers:pins.title', icon: MapPinned, href: '/pin-approvals/', permission: 'customer.location.approve' },
    { id: 'customers.addressRequests', title: 'customers:addr.req.title', icon: MapPinHouse, href: '/address-requests/', permission: 'customer.address.approve' },
  ],
  messages: { bn, en },
};
