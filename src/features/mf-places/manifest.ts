import { MapPin } from 'lucide-react';
import type { FeatureManifest } from '@/shared/feature/types';
import bn from './i18n/bn.json';
import en from './i18n/en.json';

/** Ashar Alo places (shop, mosque, market …): a text marker on the maps. Keys `mf.place.*`; Howlader's places are shown too, read only. */
export const mfPlacesManifest: FeatureManifest = {
  name: 'mf-places',
  flag: 'module.microfinance',
  routes: [{ path: '/mf/places', title: 'mf-places:title', permission: 'mf.place.view', navGroup: 'business', icon: MapPin, order: 7 }],
  permissions: ['mf.place.view', 'mf.place.create', 'mf.place.manage'],
  commands: [{ id: 'mf-places.open', title: 'mf-places:title', icon: MapPin, href: '/mf/places/', permission: 'mf.place.view' }],
  messages: { bn, en },
};
