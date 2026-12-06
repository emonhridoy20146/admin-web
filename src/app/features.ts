/**
 * The ONLY feature list (CLAUDE.md §2.3). Adding a feature = add its manifest here + thin route files.
 * Order here is the default order of dashboard widgets/tabs when they share an `order` value.
 */
import { registerFeatures } from '@/shared/feature/registry';
import type { FeatureManifest } from '@/shared/feature/types';
import { authManifest } from '@/features/auth';
import { shellManifest } from '@/features/shell';
import { dashboardManifest } from '@/features/dashboard';
import { inboxManifest } from '@/features/inbox';
import { customersManifest } from '@/features/customers';
import { tagsManifest } from '@/features/tags';
import { collectionsManifest } from '@/features/collections';
import { cashManifest } from '@/features/cash';
import { adminUsersManifest } from '@/features/admin-users';
import { adminRbacManifest } from '@/features/admin-rbac';
import { adminFlagsManifest } from '@/features/admin-flags';
import { adminSettingsManifest } from '@/features/admin-settings';
import { auditManifest } from '@/features/audit';
import { handoversManifest } from '@/features/handovers';
import { promisesManifest } from '@/features/promises';
import { visitsManifest } from '@/features/visits';
import { attendanceManifest } from '@/features/attendance';
import { staffManifest } from '@/features/staff';
import { assignmentsManifest } from '@/features/assignments';
import { locationManifest } from '@/features/location';
import { adminDevicesManifest } from '@/features/admin-devices';
import { systemManifest } from '@/features/system';
import { reportsManifest } from '@/features/reports';
import { coworkManifest } from '@/features/cowork';
import { targetsManifest } from '@/features/targets';
import { noticesManifest } from '@/features/notices';
import { tasksManifest } from '@/features/tasks';
import { activityManifest } from '@/features/activity';
import { placesManifest } from '@/features/places';
import { prospectsManifest } from '@/features/prospects';
import { requestsManifest } from '@/features/requests';
import { hrManifest } from '@/features/hr';
import { mfSessionManifest } from '@/features/mf-session';
import { mfAdminManifest } from '@/features/mf-admin';
import { mfSamitiesManifest } from '@/features/mf-samities';
import { mfCustomersManifest } from '@/features/mf-customers';
import { mfPlacesManifest } from '@/features/mf-places';
import { mfLoansManifest } from '@/features/mf-loans';
import { mfCollectionsManifest } from '@/features/mf-collections';
import { mfFieldManifest } from '@/features/mf-field';
import { mfAttendanceManifest } from '@/features/mf-attendance';
import { mfReportsManifest } from '@/features/mf-reports';

export const features: FeatureManifest[] = [authManifest, shellManifest, dashboardManifest, inboxManifest, requestsManifest, activityManifest, noticesManifest, customersManifest, prospectsManifest, tagsManifest, collectionsManifest, cashManifest, promisesManifest, visitsManifest, coworkManifest, tasksManifest, placesManifest, assignmentsManifest, locationManifest, handoversManifest, staffManifest, targetsManifest, hrManifest, attendanceManifest, reportsManifest, adminUsersManifest, adminDevicesManifest, adminRbacManifest, adminSettingsManifest, adminFlagsManifest, systemManifest, auditManifest, mfSessionManifest, mfCustomersManifest, mfPlacesManifest, mfLoansManifest, mfCollectionsManifest, mfFieldManifest, mfAttendanceManifest, mfReportsManifest, mfAdminManifest, mfSamitiesManifest];

registerFeatures(features);

export const messages = Object.fromEntries(features.map((f) => [f.name, f.messages]));
