import { isApiError } from '@/shared/api/problem';

/**
 * field-api (2026-12-12, FR-RBAC-003): someone who holds `rbac.manage` but is not a super admin may change permissions
 * only below themselves. A refused save is 403 `FORBIDDEN` with `details.reason`, or 404 when the user or branch is
 * outside their branches. Returns the i18n key and values for a sentence that says why, or null for any other error
 * (the shared message with the request id is shown then).
 */
export type Refusal = { key: string; values?: Record<string, string> };

export function refusalOf(e: unknown): Refusal | null {
  if (!isApiError(e)) return null;
  if (e.status === 404) return { key: 'refused.OUT_OF_SCOPE' };
  if (e.status !== 403) return null;
  const d = e.details ?? {};
  switch (d.reason) {
    case 'OWN_PERMISSIONS':
      return { key: 'refused.OWN_PERMISSIONS' };
    case 'ROLE_ABOVE_YOURS':
      return { key: 'refused.ROLE_ABOVE_YOURS', values: { role: typeof d.role === 'string' ? d.role : '' } };
    case 'PERMISSION_NOT_HELD': {
      const keys = Array.isArray(d.keys) ? d.keys.filter((k): k is string => typeof k === 'string') : [];
      return { key: 'refused.PERMISSION_NOT_HELD', values: { keys: keys.join(', ') } };
    }
    default:
      return null;
  }
}
