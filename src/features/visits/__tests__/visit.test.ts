import { describe, expect, it } from 'vitest';
import { bigMapHref, durationMin, geoState, rangeFor, visitPlace } from '../model/visit';

const geo = { lat: 22.7, lng: 90.36, accuracyM: 12, mock: false };

describe('visit model', () => {
  it('builds date ranges ending today', () => {
    expect(rangeFor('7d', '2026-11-15')).toEqual({ from: '2026-11-09', to: '2026-11-15' });
    expect(rangeFor('yesterday', '2026-11-15')).toEqual({ from: '2026-11-14', to: '2026-11-14' });
  });
  it('computes the visit duration', () => {
    expect(durationMin({ checkInAt: '2026-11-15T04:00:00Z', checkOutAt: '2026-11-15T04:12:20Z' })).toBe(12);
    expect(durationMin({ checkInAt: '2026-11-15T04:00:00Z', checkOutAt: null })).toBeNull();
  });
  it('gives one location verdict, worst first', () => {
    expect(geoState({ geo, flags: [], distanceToPinM: 40 })).toBe('ok');
    expect(geoState({ geo, flags: [], distanceToPinM: 640 })).toBe('far');
    expect(geoState({ geo, flags: ['far_from_pin'], distanceToPinM: 120 })).toBe('far');
    expect(geoState({ geo: null, flags: [], distanceToPinM: null })).toBe('none');
    // a location but no customer pin: not "near the pin"
    expect(geoState({ geo, flags: [], distanceToPinM: null })).toBe('nopin');
    expect(geoState({ geo, flags: ['far_from_pin'], distanceToPinM: null })).toBe('far');
    // contract 1.96.0: the server's pinCheck wins over working it out here
    expect(geoState({ geo, flags: [], distanceToPinM: 40, pinCheck: 'uncertain' })).toBe('uncertain');
    expect(geoState({ geo, flags: [], distanceToPinM: null, pinCheck: 'near' })).toBe('ok');
    expect(geoState({ geo: null, flags: [], distanceToPinM: null, pinCheck: 'no_location' })).toBe('none');
    expect(geoState({ geo: { ...geo, mock: true }, flags: [], distanceToPinM: 10, pinCheck: 'near' })).toBe('mock');
    expect(geoState({ geo: { ...geo, mock: true }, flags: [], distanceToPinM: 900 })).toBe('mock');
    expect(geoState({ geo, flags: ['mock_location'], distanceToPinM: 10 })).toBe('mock');
  });
});

describe('visit place (FR-VIS-007)', () => {
  const v = { geo, customerPin: { lat: 22.701, lng: 90.36 }, distanceToPinM: 111, userId: 'u1', customerId: 'c1', businessDate: '2026-11-15', checkInAt: '2026-11-15T04:00:00Z' };
  it('pairs the point with the pin and keeps the server distance', () => {
    const p = visitPlace(v)!;
    expect(p.point).toEqual({ lat: 22.7, lng: 90.36 });
    expect(p.pin).toEqual({ lat: 22.701, lng: 90.36 });
    expect(p.distanceM).toBe(111);
    expect(p.fit!.minLat).toBeLessThan(22.7);
    expect(p.fit!.maxLat).toBeGreaterThan(22.701);
  });
  it('measures the distance itself only when the server sent none', () => {
    expect(visitPlace({ ...v, distanceToPinM: null })!.distanceM).toBe(111);
    expect(visitPlace({ ...v, geo: null, distanceToPinM: null })).toMatchObject({ point: null, distanceM: null });
    expect(visitPlace({ ...v, geo: null, customerPin: null })).toBeNull();
    expect(visitPlace({ geo, distanceToPinM: 40 })).toMatchObject({ pin: null, distanceM: 40 }); // an older server: no customerPin
  });
  it('links the route of the day, else the customer map, else nothing', () => {
    const p = visitPlace(v)!;
    expect(bigMapHref(v, p, { routes: true, customerMap: true })).toBe('/routes/?user=u1&date=2026-11-15');
    expect(bigMapHref({ ...v, businessDate: undefined, checkInAt: '2026-11-15T18:30:00Z' }, p, { routes: true, customerMap: false })).toBe('/routes/?user=u1&date=2026-11-16'); // after Dhaka midnight
    expect(bigMapHref(v, p, { routes: false, customerMap: true })).toBe('/map/?at=22.70000,90.36000,17&drawer=customer:c1');
    expect(bigMapHref(v, p, { routes: false, customerMap: false })).toBeNull();
  });
});
