import { Building2, CalendarDays, Gauge, History, KeyRound, ListChecks, Smartphone, ToggleRight, UsersRound, Wrench } from 'lucide-react';
import type { FeatureManifest } from '@/shared/feature/types';
import bn from './i18n/bn.json';
import en from './i18n/en.json';

/**
 * Microfinance administration (roadmap W1, FR-MF-012/013/016/021–029): one feature for the nine admin pages, because
 * they share one session, one API layer and one permission namespace (`mf.*`, checked against the MF catalog).
 * Gated by the Howlader master flag; every page also checks its `mf.*` key from the MF session.
 */
export const mfAdminManifest: FeatureManifest = {
  name: 'mf-admin',
  flag: 'module.microfinance',
  routes: [
    { path: '/mf/admin/branches', title: 'mf-admin:nav.branches', permission: 'mf.branch.view', navGroup: 'business', icon: Building2, order: 10 },
    { path: '/mf/admin/users', title: 'mf-admin:nav.users', permission: 'mf.user.view', navGroup: 'business', icon: UsersRound, order: 20 },
    { path: '/mf/admin/permissions', title: 'mf-admin:nav.permissions', permission: 'mf.rbac.view', navGroup: 'business', icon: KeyRound, order: 30 },
    { path: '/mf/admin/devices', title: 'mf-admin:nav.devices', permission: 'mf.device.manage', navGroup: 'business', icon: Smartphone, order: 40 },
    { path: '/mf/admin/settings', title: 'mf-admin:nav.settings', permission: 'mf.settings.manage', navGroup: 'business', icon: ListChecks, order: 50 },
    { path: '/mf/admin/calendar', title: 'mf-admin:nav.calendar', permission: 'mf.settings.manage', navGroup: 'business', icon: CalendarDays, order: 60 },
    { path: '/mf/admin/flags', title: 'mf-admin:nav.flags', permission: 'mf.flag.manage', navGroup: 'business', icon: ToggleRight, order: 70 },
    { path: '/mf/admin/audit', title: 'mf-admin:nav.audit', permission: 'mf.audit.view', navGroup: 'business', icon: History, order: 80 },
    { path: '/mf/admin/system', title: 'mf-admin:nav.system', permission: 'mf.settings.manage', navGroup: 'business', icon: Gauge, order: 90 },
  ],
  permissions: ['mf.branch.view', 'mf.user.view', 'mf.rbac.view', 'mf.device.manage', 'mf.settings.manage', 'mf.flag.manage', 'mf.audit.view'],
  commands: [
    { id: 'mf-admin.users', title: 'mf-admin:nav.users', icon: Wrench, href: '/mf/admin/users/', permission: 'mf.user.view' },
    { id: 'mf-admin.branches', title: 'mf-admin:nav.branches', icon: Building2, href: '/mf/admin/branches/', permission: 'mf.branch.view' },
  ],
  messages: { bn, en },
};
