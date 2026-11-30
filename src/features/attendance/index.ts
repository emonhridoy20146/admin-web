export { attendanceManifest } from './manifest';
export { AttendancePage } from './pages/attendance-page';
export { LeavePage } from './pages/leave-page';
export { WorkCalendarPage } from './pages/calendar-page';
/** Shifts for the user form (admin-users): a user's shift is `shiftId` on the user. */
export { useShifts, type Shift } from './api/leave';
/** FR-W-079 (contract 1.57.0): the staff member's phone status, for the staff and user drawers. */
export { DeviceHealthPanel } from './components/device-health-panel';
