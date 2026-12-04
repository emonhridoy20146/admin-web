import type { FeatureManifest } from '@/shared/feature/types';
import bn from './i18n/bn.json';
import en from './i18n/en.json';

/** Owns the MF session (token, exchange, client live in `shared/auth/mf-session`); no page of its own. */
export const mfSessionManifest: FeatureManifest = {
  name: 'mf-session',
  flag: 'module.microfinance',
  routes: [],
  permissions: [],
  messages: { bn, en },
};
