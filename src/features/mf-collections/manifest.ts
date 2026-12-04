import { Coins } from 'lucide-react';
import type { FeatureManifest } from '@/shared/feature/types';
import bn from './i18n/bn.json';
import en from './i18n/en.json';

/** Ashar Alo collections (roadmap W3, FR-MF-073..080): list with totals, void dialog, conflicts with resolve. */
export const mfCollectionsManifest: FeatureManifest = {
  name: 'mf-collections',
  flag: 'module.microfinance',
  routes: [
    { path: '/mf/collections', title: 'mf-collections:title', permission: 'mf.collection.view', flag: 'mf.module.collections', navGroup: 'business', icon: Coins, order: 7 },
    { path: '/mf/collections/conflicts', title: 'mf-collections:conflictsTitle', permission: 'mf.collection.resolve', flag: 'mf.module.collections', icon: Coins, hidden: true },
  ],
  permissions: ['mf.collection.view', 'mf.collection.void', 'mf.collection.resolve'],
  commands: [{ id: 'mf-collections.open', title: 'mf-collections:title', icon: Coins, href: '/mf/collections/', permission: 'mf.collection.view' }],
  messages: { bn, en },
};
