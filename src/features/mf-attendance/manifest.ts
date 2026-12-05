import { CalendarCheck, CalendarOff, Radar, Route, SatelliteDish } from 'lucide-react';
import type { FeatureManifest } from '@/shared/feature/types';
import bn from './i18n/bn.json';
import en from './i18n/en.json';

/** Ashar Alo attendance and live duty (roadmap W5, FR-MF-160–170): day grid with override, leave queue, on-duty staff list. */
export const mfAttendanceManifest: FeatureManifest = {
  name: 'mf-attendance',
  flag: 'module.microfinance',
  routes: [
    { path: '/mf/attendance', title: 'mf-attendance:title', permission: 'mf.attendance.view', flag: 'mf.module.attendance', navGroup: 'business', icon: CalendarCheck, order: 11 },
    { path: '/mf/leave', title: 'mf-attendance:leave.title', permission: 'mf.attendance.manage', flag: 'mf.module.attendance', navGroup: 'business', icon: CalendarOff, order: 12 },
    { path: '/mf/live', title: 'mf-attendance:live.title', permission: 'mf.location.view', flag: 'mf.module.location', navGroup: 'business', icon: Radar, order: 13 },
    { path: '/mf/tracking', title: 'location:tracking.title', permission: 'mf.location.view', flag: 'mf.module.location', navGroup: 'business', icon: SatelliteDish, order: 15 },
    { path: '/mf/routes', title: 'location:routes.title', permission: 'mf.location.history.view', flag: 'mf.module.location', navGroup: 'business', icon: Route, order: 14 },
  ],
  permissions: ['mf.attendance.view', 'mf.attendance.manage', 'mf.location.view'],
  commands: [
    { id: 'mf-attendance.days', title: 'mf-attendance:title', icon: CalendarCheck, href: '/mf/attendance/', permission: 'mf.attendance.view' },
  ],
  messages: { bn, en },
};
