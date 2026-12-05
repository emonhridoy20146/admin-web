import { Map as MapIcon, MapPinned, UserRound, UserPlus } from 'lucide-react';
import type { FeatureManifest } from '@/shared/feature/types';
import bn from './i18n/bn.json';
import en from './i18n/en.json';

/** Ashar Alo customers (roadmap W2, FR-MF-040..053, 404, 405). Sub-flag `mf.module.customers`, keys from the MF catalog. */
export const mfCustomersManifest: FeatureManifest = {
  name: 'mf-customers',
  flag: 'module.microfinance',
  routes: [
    { path: '/mf/customers', title: 'mf-customers:title', permission: 'mf.customer.view', flag: 'mf.module.customers', navGroup: 'business', icon: UserRound, order: 5 },
    { path: '/mf/customers/map', title: 'mf-customers:map.title', permission: 'mf.customer.view', flag: 'mf.module.customers', navGroup: 'business', icon: MapIcon, order: 6 },
    { path: '/mf/customers/new', title: 'mf-customers:new', permission: 'mf.customer.create', flag: 'mf.module.customers', icon: UserPlus, hidden: true },
    { path: '/mf/customers/view', title: 'mf-customers:title', permission: 'mf.customer.view', flag: 'mf.module.customers', icon: MapPinned, hidden: true },
  ],
  permissions: ['mf.customer.view', 'mf.customer.create', 'mf.customer.edit'],
  commands: [{ id: 'mf-customers.open', title: 'mf-customers:title', icon: UserRound, href: '/mf/customers/', permission: 'mf.customer.view' }],
  messages: { bn, en },
};
