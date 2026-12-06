import { Footprints, Handshake, MapPin } from 'lucide-react';
import type { FeatureManifest } from '@/shared/feature/types';
import bn from './i18n/bn.json';
import en from './i18n/en.json';

/** Ashar Alo field work (roadmap W4, FR-MF-106, 120–124, 142): visits, promises (broken without follow-up), pin approvals. */
export const mfFieldManifest: FeatureManifest = {
  name: 'mf-field',
  flag: 'module.microfinance',
  routes: [
    { path: '/mf/visits', title: 'mf-field:visits.title', permission: 'mf.visit.view', flag: 'mf.module.visits', navGroup: 'business', icon: Footprints, order: 8 },
    { path: '/mf/promises', title: 'mf-field:promises.title', permission: 'mf.promise.view', flag: 'mf.module.promises', navGroup: 'business', icon: Handshake, order: 9 },
    { path: '/mf/pins', title: 'mf-field:pins.title', permission: 'mf.pin.approve', flag: 'mf.module.customers', navGroup: 'business', icon: MapPin, order: 10 },
  ],
  permissions: ['mf.visit.view', 'mf.promise.view', 'mf.promise.create', 'mf.promise.resolve', 'mf.pin.approve'],
  commands: [
    { id: 'mf-field.visits', title: 'mf-field:visits.title', icon: Footprints, href: '/mf/visits/', permission: 'mf.visit.view' },
    { id: 'mf-field.promises', title: 'mf-field:promises.title', icon: Handshake, href: '/mf/promises/', permission: 'mf.promise.view' },
  ],
  messages: { bn, en },
};
