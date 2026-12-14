import { describe, expect, it } from 'vitest';
import { addressLine, roundPoint } from '../address-hint';

const a = { line: 'House 4, Road 2, Galachipa', lineBn: 'বাড়ি ৪, রোড ২, গলাচিপা', area: 'Galachipa', city: 'Galachipa', district: 'Patuakhali', postCode: '8640' };

describe('address suggestion at a pin (FR-SET-006)', () => {
  it('asks by the point the server caches by (4 decimals)', () => {
    expect(roundPoint({ lat: 22.712345, lng: 90.360049 })).toEqual({ lat: 22.7123, lng: 90.36 });
    expect(roundPoint({ lat: 22.71231, lng: 90.36 })).toEqual(roundPoint({ lat: 22.71234, lng: 90.36001 }));
  });
  it('reads the Bangla line in Bangla when there is one, else the Latin line, else the parts', () => {
    expect(addressLine(a, 'bn')).toBe(a.lineBn);
    expect(addressLine(a, 'en')).toBe(a.line);
    expect(addressLine({ ...a, lineBn: null }, 'bn')).toBe(a.line);
    expect(addressLine({ ...a, line: null, lineBn: null }, 'en')).toBe('Galachipa, Galachipa, Patuakhali, 8640');
    expect(addressLine({ line: null, lineBn: null, area: null, city: null, district: null, postCode: null }, 'en')).toBeNull();
    expect(addressLine(null, 'bn')).toBeNull();
  });
});
