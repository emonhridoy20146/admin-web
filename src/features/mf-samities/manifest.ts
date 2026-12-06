import { Network } from 'lucide-react';
import type { FeatureManifest } from '@/shared/feature/types';
import bn from './i18n/bn.json';
import en from './i18n/en.json';

/**
 * Samities (clusters) of an Ashar Alo branch: each branch has several, a member belongs to one, and a staff member can be
 * limited to some of them. Keys `mf.samity.view` / `mf.samity.manage`.
 */
export const mfSamitiesManifest: FeatureManifest = {
  name: 'mf-samities',
  flag: 'module.microfinance',
  routes: [{ path: '/mf/samities', title: 'mf-samities:nav.title', permission: 'mf.samity.view', navGroup: 'business', icon: Network, order: 15 }],
  permissions: ['mf.samity.view', 'mf.samity.manage'],
  commands: [{ id: 'mf-samities.open', title: 'mf-samities:nav.title', icon: Network, href: '/mf/samities/', permission: 'mf.samity.view' }],
  messages: { bn, en },
};
