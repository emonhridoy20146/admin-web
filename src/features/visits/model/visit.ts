import { addDays, todayDhaka } from '@/shared/lib/time';
import { boundsOf, haversineM, readLatLng, viewpointParam, type Bounds, type LatLng } from '@/shared/map/geo';
import type { Visit, VisitOutcome } from '../api/visits';

export const RANGES = ['today', 'yesterday', '7d', '30d'] as const;
export type Range = (typeof RANGES)[number];

export function rangeFor(r: Range, today: string): { from: string; to: string } {
  switch (r) {
    case 'today':
      return { from: today, to: today };
    case 'yesterday':
      return { from: addDays(today, -1), to: addDays(today, -1) };
    case '7d':
      return { from: addDays(today, -6), to: today };
    case '30d':
      return { from: addDays(today, -29), to: today };
  }
}

export const OUTCOMES: VisitOutcome[] = ['paid', 'partial_paid', 'promised', 'not_home', 'refused', 'shifted_address', 'customer_dead', 'product_returned_request', 'runaway', 'other'];

/** Whole minutes between check-in and check-out; null while the visit is still open. */
export function durationMin(v: Pick<Visit, 'checkInAt' | 'checkOutAt'>): number | null {
  if (!v.checkOutAt) return null;
  return Math.max(0, Math.round((Date.parse(v.checkOutAt) - Date.parse(v.checkInAt)) / 60_000));
}

export type GeoState = 'ok' | 'far' | 'nopin' | 'uncertain' | 'mock' | 'none';

/** One location verdict per visit, worst first: fake GPS, no fix, far from the customer's pin, fine. */
export function geoState(v: Pick<Visit, 'geo' | 'flags' | 'distanceToPinM'> & { pinCheck?: Visit['pinCheck'] }, farM = 300): GeoState {
  if (v.geo?.mock || v.flags?.includes('mock_location')) return 'mock';
  // contract 1.96.0: the server's one answer to "recorded at the customer's pin?" (distance AND fix accuracy)
  switch (v.pinCheck) {
    case 'near':
      return 'ok';
    case 'far':
      return 'far';
    case 'no_pin':
      return 'nopin';
    case 'no_location':
      return 'none';
    case 'uncertain':
      return 'uncertain';
  }
  // older server: worked out here
  if (!v.geo) return 'none';
  if (v.flags?.includes('far_from_pin') || (v.distanceToPinM ?? 0) > farM) return 'far';
  // recorded with a location, but the customer has no pin to compare with: not "near the pin"
  if (v.distanceToPinM == null) return 'nopin';
  return 'ok';
}

/** Visit kind filter (FR-CW-004): recorded alone, or together with co-work partners. */
export const KINDS = ['single', 'joint'] as const;

/** FR-CW-003: a joint visit, a single one, or one that claimed co-work the server could not confirm (kept as single). */
export function coWorkState(v: Pick<Visit, 'coWork' | 'flags'>): 'joint' | 'single' | 'invalid' {
  if (v.flags?.includes('cowork_invalid')) return 'invalid';
  return v.coWork ? 'joint' : 'single';
}

/** The visit point, the customer pin it was measured to and the distance (FR-VIS-007, contract 1.81.0). */
export interface VisitPlace {
  point: LatLng | null;
  pin: LatLng | null;
  distanceM: number | null;
  /** bounds holding both points (or the one there is), for the small map */
  fit: Bounds | null;
}

type PlaceSource = Pick<Visit, 'geo' | 'distanceToPinM'> & { customerPin?: LatLng | null };

/** Null when the visit has neither a point nor a customer pin: there is nothing to draw. */
export function visitPlace(v: PlaceSource): VisitPlace | null {
  const point = readLatLng(v.geo);
  const pin = readLatLng(v.customerPin);
  if (!point && !pin) return null;
  // Older servers send no pin; the distance is still the server's (it measured to the pin it had then).
  const distanceM = v.distanceToPinM ?? (point && pin ? Math.round(haversineM(point, pin)) : null);
  return { point, pin, distanceM, fit: boundsOf([point, pin].filter((p): p is LatLng => !!p), 0.0015) };
}

/**
 * "Open in the big map": the staff member's route of that day (it shows the visit among the stops) when the viewer may
 * see route history, else the customer map at the visit point with the customer open; null when neither is allowed.
 */
export function bigMapHref(
  v: Pick<Visit, 'userId' | 'customerId' | 'businessDate' | 'checkInAt'> & { user?: { id?: string } | null; customer?: { id?: string } | null },
  place: VisitPlace,
  can: { routes: boolean; customerMap: boolean },
): string | null {
  const userId = v.user?.id ?? v.userId;
  const date = v.businessDate ?? (v.checkInAt ? todayDhaka(new Date(v.checkInAt)) : null);
  if (can.routes && userId && date) return `/routes/?user=${encodeURIComponent(userId)}&date=${date}`;
  const at = place.point ?? place.pin;
  const customerId = v.customer?.id ?? v.customerId;
  if (can.customerMap && at) return `/map/?at=${viewpointParam({ center: at, zoom: 17 })}${customerId ? `&drawer=customer:${encodeURIComponent(customerId)}` : ''}`;
  return null;
}
