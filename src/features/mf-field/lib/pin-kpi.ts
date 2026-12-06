import { haversineM } from '@/shared/map/geo';
import type { MfPinRow } from '../api/hooks';

/** The two numbers about the waiting queue that the list itself gives (known only while the pending tab is open). */
export function pendingPinsKpi(pending: MfPinRow[] | undefined) {
  if (!pending) return { known: false, far: 0, oldest: null as string | null };
  const far = pending.filter((p) => (p.distanceM ?? (p.currentPoint ? haversineM(p.currentPoint, p.point) : 0)) > 500).length;
  const oldest = pending.map((p) => p.createdAt).filter((x): x is string => !!x).sort()[0] ?? null;
  return { known: true, far, oldest };
}
