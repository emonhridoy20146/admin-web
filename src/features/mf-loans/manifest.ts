import { Landmark } from 'lucide-react';
import type { FeatureManifest } from '@/shared/feature/types';
import bn from './i18n/bn.json';
import en from './i18n/en.json';

/** Ashar Alo loans (roadmap W2, FR-MF-060..067): list, detail, adjustment / close / write-off dialogs. */
export const mfLoansManifest: FeatureManifest = {
  name: 'mf-loans',
  flag: 'module.microfinance',
  routes: [
    { path: '/mf/loans', title: 'mf-loans:title', permission: 'mf.loan.view', flag: 'mf.module.customers', navGroup: 'business', icon: Landmark, order: 6 },
    { path: '/mf/loans/view', title: 'mf-loans:title', permission: 'mf.loan.view', flag: 'mf.module.customers', icon: Landmark, hidden: true },
  ],
  permissions: ['mf.loan.view', 'mf.loan.adjust'],
  commands: [{ id: 'mf-loans.open', title: 'mf-loans:title', icon: Landmark, href: '/mf/loans/', permission: 'mf.loan.view' }],
  messages: { bn, en },
};
