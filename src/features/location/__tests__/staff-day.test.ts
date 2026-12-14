import { describe, expect, it } from 'vitest';
import { dayCounts, isKnownKind, itemHref } from '../model/staff-day';

describe('one person\'s day (FR-LOC-020)', () => {
  it('knows the six kinds and ignores any other the server may add', () => {
    expect(isKnownKind('visit')).toBe(true);
    expect(isKnownKind('gps_off')).toBe(true);
    expect(isKnownKind('teleport')).toBe(false);
    const c = dayCounts([{ kind: 'visit' }, { kind: 'visit' }, { kind: 'stop' }, { kind: 'teleport' }, { kind: 'silent' }]);
    expect(c).toEqual({ attendance: 0, visit: 2, collection: 0, stop: 1, gps_off: 0, silent: 1 });
  });
  it('opens the visit, the collection or the customer a stop was at; nothing else links', () => {
    expect(itemHref({ kind: 'visit', refId: 'v-1' })).toBe('/visits/?drawer=v-1');
    expect(itemHref({ kind: 'collection', refId: 'c 1' })).toBe('/collections/?drawer=collection:c%201');
    expect(itemHref({ kind: 'stop', data: { customerId: 'cu-9' } })).toBe('/customers/cu-9/');
    expect(itemHref({ kind: 'stop', data: { customerId: null } })).toBeNull();
    expect(itemHref({ kind: 'attendance', refId: 'a-1' })).toBeNull();
    expect(itemHref({ kind: 'visit', refId: null })).toBeNull();
  });
});
