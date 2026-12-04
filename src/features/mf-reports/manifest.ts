import { BarChart3, LayoutDashboard } from 'lucide-react';
import type { FeatureManifest } from '@/shared/feature/types';
import bn from './i18n/bn.json';
import en from './i18n/en.json';

/** Ashar Alo dashboard and reports (roadmap W6, FR-MF-200…202): KPI tiles that open their lists, portfolio and collections reports. */
export const mfReportsManifest: FeatureManifest = {
  name: 'mf-reports',
  flag: 'module.microfinance',
  routes: [
    { path: '/mf/dashboard', title: 'mf-reports:dashboard.title', permission: 'mf.report.view', navGroup: 'business', icon: LayoutDashboard, order: 1 },
    { path: '/mf/reports', title: 'mf-reports:reports.title', permission: 'mf.report.view', navGroup: 'business', icon: BarChart3, order: 14 },
  ],
  permissions: ['mf.report.view'],
  commands: [{ id: 'mf-reports.dashboard', title: 'mf-reports:dashboard.title', icon: LayoutDashboard, href: '/mf/dashboard/', permission: 'mf.report.view' }],
  messages: { bn, en },
};
