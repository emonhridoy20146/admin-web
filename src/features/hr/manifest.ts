import { DatabaseZap, Goal, ReceiptText } from 'lucide-react';
import type { FeatureManifest } from '@/shared/feature/types';
import { useIsSuperAdmin } from './api/hr';
import { useHrProbeOff } from './components/hr-common';
import { HrAttendanceTab } from './components/attendance-tab';
import { HrAdvanceTab, HrPayslipTab } from './components/payslip-tab';
import { HrRulesTab } from './components/rules-tab';
import { HrTargetTab } from './components/target-tab';
import bn from './i18n/bn.json';
import en from './i18n/en.json';

/** Hidden once field-api says HR is off (403 FEATURE_DISABLED, setting `erp.hrSync`). */
const useOff = (userId: string) => useHrProbeOff(userId);
/** The first HR tab stays for a super admin and shows the "ERP HR is off" note instead. */
function useOffForOthers(userId: string) {
  const off = useHrProbeOff(userId);
  const sa = useIsSuperAdmin();
  return off && !sa;
}

/**
 * FR-W-081 (contract 1.59.1, field-api FR-HR-001..006): the ERP's attendance, payroll, advances, targets and shift
 * rules of field staff. Lives in the Staff section (team targets, payroll) and the Admin section (data quality), and
 * adds tabs to the staff drawer. Behind the attendance module flag; the server setting `erp.hrSync` switches it on.
 */
export const hrManifest: FeatureManifest = {
  name: 'hr',
  flag: 'module.attendance',
  routes: [
    { path: '/hr/targets', title: 'hr:targets.title', permission: 'target.view', navGroup: 'people', icon: Goal, order: 32 },
    { path: '/hr/payroll', title: 'hr:payroll.title', permission: 'payroll.view', navGroup: 'people', icon: ReceiptText, order: 34 },
    { path: '/admin/hr', title: 'hr:dq.title', permission: 'report.view', navGroup: 'admin', icon: DatabaseZap, order: 80 },
  ],
  permissions: ['attendance.view', 'attendance.manage', 'payroll.view', 'target.view', 'target.manage', 'report.view', 'user.manage', 'settings.manage'],
  commands: [
    { id: 'hr.targets', title: 'hr:targets.title', icon: Goal, href: '/hr/targets/', permission: 'target.view' },
    { id: 'hr.payroll', title: 'hr:payroll.title', icon: ReceiptText, href: '/hr/payroll/', permission: 'payroll.view' },
    { id: 'hr.dataQuality', title: 'hr:dq.title', icon: DatabaseZap, href: '/admin/hr/', permission: 'report.view' },
  ],
  widgets: {
    staffTabs: [
      { id: 'hr-attendance', title: 'hr:tabs.attendance', order: 10, permission: 'attendance.view', component: HrAttendanceTab, useHidden: useOffForOthers },
      { id: 'hr-payslip', title: 'hr:tabs.payslip', order: 20, permission: 'payroll.view', component: HrPayslipTab, useHidden: useOff },
      { id: 'hr-advance', title: 'hr:tabs.advance', order: 30, permission: 'payroll.view', component: HrAdvanceTab, useHidden: useOff },
      { id: 'hr-target', title: 'hr:tabs.target', order: 40, permission: 'target.view', component: HrTargetTab, useHidden: useOff },
      { id: 'hr-rules', title: 'hr:tabs.rules', order: 50, permission: 'attendance.manage', component: HrRulesTab, useHidden: useOff },
    ],
  },
  messages: { bn, en },
};
