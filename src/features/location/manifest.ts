import { Navigation, Route, SatelliteDish } from 'lucide-react';
import type { FeatureManifest } from '@/shared/feature/types';
import bn from './i18n/bn.json';
import en from './i18n/en.json';
import { useTrackingStatus } from './api/location';
import { openIncidentCount } from './model/tracking';
import { StaffDayTab } from './components/staff-day-tab';

/** FR-W-080 nav badge: staff with an open tracking alert (GPS off, permission denied or nothing arriving). */
function useOpenTrackingIncidents(): number | undefined {
  return openIncidentCount(useTrackingStatus().data) || undefined;
}

/** field-api 1.58.0: GET /tracking/status and /tracking/gaps take location.view or attendance.view. */
const TRACKING_PERMISSION = ['location.view', 'attendance.view'];

export const locationManifest: FeatureManifest = {
  name: 'location',
  flag: 'module.location',
  routes: [
    { path: '/live', title: 'location:live.title', permission: 'location.view', navGroup: 'insights', icon: Navigation, order: 10 },
    { path: '/routes', title: 'location:routes.title', permission: 'location.history.view', navGroup: 'insights', icon: Route, order: 20 },
    { path: '/tracking', title: 'location:tracking.title', permission: TRACKING_PERMISSION, navGroup: 'insights', icon: SatelliteDish, order: 15, useBadge: useOpenTrackingIncidents },
  ],
  permissions: ['location.view', 'location.history.view', 'attendance.view'],
  commands: [
    { id: 'location.live', title: 'location:live.title', icon: Navigation, href: '/live/', permission: 'location.view' },
    { id: 'location.tracking', title: 'location:tracking.title', icon: SatelliteDish, href: '/tracking/', permission: TRACKING_PERMISSION, keywords: ['gps', 'tracking'] },
    { id: 'location.routes', title: 'location:routes.title', icon: Route, href: '/routes/', permission: 'location.history.view' },
  ],
  widgets: {
    // FR-LOC-020 (1.101.0, coordinator C4): the person's day in the staff drawer; on-duty data only
    staffTabs: [{ id: 'day', title: 'location:day.tab', order: 5, permission: 'location.history.view', component: StaffDayTab }],
  },
  messages: { bn, en },
};
