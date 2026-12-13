import { ChartColumn, HandCoins, Hourglass, ShieldCheck, Trophy } from 'lucide-react';
import type { FeatureManifest } from '@/shared/feature/types';
import bn from './i18n/bn.json';
import en from './i18n/en.json';

export const reportsManifest: FeatureManifest = {
  name: 'reports',
  flag: 'module.reports',
  routes: [
    { path: '/reports', title: 'reports:title', permission: 'report.view', navGroup: 'insights', icon: ChartColumn, order: 30 },
    // FR-REP-014 (contract 1.91.0): what waits for a person
    { path: '/stuck', title: 'reports:stuck.title', permission: 'report.view', navGroup: 'insights', icon: Hourglass, order: 36 },
    // FR-REP-013 (contract 1.90.0): where the money of one day is now
    { path: '/money-day', title: 'reports:md.title', permission: 'report.view', navGroup: 'insights', icon: HandCoins, order: 35 },
    { path: '/leaderboard', title: 'reports:lb.title', permission: 'report.view', navGroup: 'insights', icon: Trophy, order: 40 },
    { path: '/data-quality', title: 'reports:dq.title', permission: 'report.view', navGroup: 'insights', icon: ShieldCheck, order: 50 },
  ],
  permissions: ['report.view', 'report.export', 'collection.view', 'audit.view'],
  commands: [
    { id: 'reports.open', title: 'reports:title', icon: ChartColumn, href: '/reports/', permission: 'report.view' },
    { id: 'reports.stuck', title: 'reports:stuck.title', icon: Hourglass, href: '/stuck/', permission: 'report.view' },
    { id: 'reports.moneyDay', title: 'reports:md.title', icon: HandCoins, href: '/money-day/', permission: 'report.view' },
    { id: 'reports.leaderboard', title: 'reports:lb.title', icon: Trophy, href: '/leaderboard/', permission: 'report.view' },
    { id: 'reports.dataQuality', title: 'reports:dq.title', icon: ShieldCheck, href: '/data-quality/', permission: 'report.view' },
  ],
  messages: { bn, en },
};
