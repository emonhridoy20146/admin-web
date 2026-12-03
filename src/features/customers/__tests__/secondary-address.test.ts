import { describe, expect, it } from 'vitest';
import { ApiError } from '@/shared/api/problem';
import {
  addressActions, addressAuthor, addressErrorOf, addressTextProblem, normalizeAddress, outcomeMessage, personLine, secondaryOf, sortRequests,
  type SecondaryAddress, type SecondaryAddressPending, type SecondaryAddressRequestItem,
} from '../model/secondary-address';

/** FR-W-085 (contract 1.65.0, FR-CUS-025): the secondary address rules the panel shows. */
const karim = { id: 'u1', name: 'Karim', branchCode: 'BRL01' };
const office = { id: 'm1', name: 'Mahmud', branchCode: null };
const addr: SecondaryAddress = { text: 'Bazar road', addedBy: karim, addedAt: '2026-12-01T04:00:00Z', updatedBy: null, updatedAt: null, source: 'field' };
const pending: SecondaryAddressPending = { requestId: 'r1', kind: 'edit', text: 'New road', reason: 'Moved house', requestedBy: karim, requestedAt: '2026-12-02T04:00:00Z', offlineConflict: false };
const can = (...keys: string[]) => (k: string) => keys.includes(k);

describe('secondary address model', () => {
  it('normalizes like the server and names text problems', () => {
    expect(normalizeAddress('  Bazar \n  road\t 5 ')).toBe('Bazar road 5');
    expect(addressTextProblem('   ')).toBe('empty');
    expect(addressTextProblem('x'.repeat(501))).toBe('tooLong');
    expect(addressTextProblem('x'.repeat(500))).toBeNull();
    expect(addressTextProblem(' Bazar  road ', 'Bazar road')).toBe('same');
    expect(addressTextProblem('Bazar road 2', 'Bazar road')).toBeNull();
  });

  it('person line is "name · branch", the name alone without a branch, a dash when gone', () => {
    expect(personLine(karim)).toBe('Karim · BRL01');
    expect(personLine(office)).toBe('Mahmud');
    expect(personLine({ id: 'x', name: '', branchCode: null })).toBe('—');
    expect(personLine(null)).toBe('—');
  });

  it('older servers omit the fields: none', () => {
    expect(secondaryOf({})).toEqual({ current: null, pending: null });
  });

  it('who typed it: the add, or the last change', () => {
    expect(addressAuthor(addr)).toEqual({ by: karim, at: addr.addedAt, changed: false });
    expect(addressAuthor({ ...addr, updatedBy: office, updatedAt: '2026-12-03T00:00:00Z' })).toEqual({ by: office, at: '2026-12-03T00:00:00Z', changed: true });
  });

  it('buttons by permission: manage adds, edits and removes any time', () => {
    const m = can('customer.address.manage', 'customer.address.request');
    expect(addressActions({ current: null, pending: null }, m)).toMatchObject({ add: 'manage', edit: false, remove: false, requestChange: false });
    expect(addressActions({ current: addr, pending }, m, 'other')).toEqual({ add: null, edit: true, remove: true, requestChange: false, blockedBy: null });
  });

  it('request-only adds once, then asks; someone else\'s waiting request blocks the ask', () => {
    const r = can('customer.address.request');
    expect(addressActions({ current: null, pending: null }, r).add).toBe('request');
    expect(addressActions({ current: addr, pending: null }, r)).toMatchObject({ add: null, edit: false, remove: false, requestChange: true, blockedBy: null });
    expect(addressActions({ current: addr, pending }, r, 'me').blockedBy).toEqual(karim);
    expect(addressActions({ current: addr, pending }, r, 'u1').blockedBy).toBeNull();
  });

  it('read only: no buttons but history', () => {
    expect(addressActions({ current: addr, pending: null }, can('customer.view'))).toEqual({ add: null, edit: false, remove: false, requestChange: false, blockedBy: null });
    expect(addressActions({ current: null, pending: null }, can('customer.view')).add).toBeNull();
  });

  it('errors in words: 409 pending, 422 reason, 409 decided, 403, 404, 400', () => {
    expect(addressErrorOf(new ApiError({ status: 409, code: 'INVALID_STATE', details: { reason: 'ADDRESS_REQUEST_PENDING' } }))).toBe('requestPending');
    expect(addressErrorOf(new ApiError({ status: 422, code: 'BUSINESS_RULE', details: { reason: 'REASON_REQUIRED' } }))).toBe('reasonRequired');
    expect(addressErrorOf(new ApiError({ status: 409, code: 'INVALID_STATE', details: { reason: 'ALREADY_DECIDED' } }))).toBe('alreadyDecided');
    expect(addressErrorOf(new ApiError({ status: 403, code: 'FORBIDDEN' }))).toBe('forbidden');
    expect(addressErrorOf(new ApiError({ status: 404, code: 'NOT_FOUND' }))).toBe('notFound');
    expect(addressErrorOf(new ApiError({ status: 400, code: 'VALIDATION_FAILED' }))).toBe('invalid');
    expect(addressErrorOf(new ApiError({ status: 500, code: 'INTERNAL' }))).toBeNull();
    expect(addressErrorOf(new Error('x'))).toBeNull();
  });

  it('the toast says what the server did', () => {
    expect(outcomeMessage({ outcome: 'requested', offlineConflict: true, secondaryAddress: addr })).toBe('conflict');
    expect(outcomeMessage({ outcome: 'applied', offlineConflict: false, secondaryAddress: null })).toBe('removed');
    expect(outcomeMessage({ outcome: 'applied', offlineConflict: false, secondaryAddress: addr })).toBe('applied');
    expect(outcomeMessage({ outcome: 'added', offlineConflict: false, secondaryAddress: addr })).toBe('added');
    expect(outcomeMessage({ outcome: 'unchanged', offlineConflict: false, secondaryAddress: addr })).toBe('unchanged');
  });

  it('pending offline conflicts first, then newest', () => {
    const base = { customerId: 'c', kind: 'edit', mode: 'request', text: 't', previousText: null, reason: 'r', source: 'field', status: 'pending', requestedBy: karim, decidedBy: null, decidedAt: null, decisionReason: null, customer: { id: 'c', name: {}, code: 'C', address: '', secondaryAddress: null } } as const;
    const rows = [
      { ...base, id: 'old', offlineConflict: false, requestedAt: '2026-12-01T00:00:00Z' },
      { ...base, id: 'new', offlineConflict: false, requestedAt: '2026-12-03T00:00:00Z' },
      { ...base, id: 'conflict', offlineConflict: true, requestedAt: '2026-11-30T00:00:00Z' },
    ] as SecondaryAddressRequestItem[];
    expect(sortRequests(rows).map((r) => r.id)).toEqual(['conflict', 'new', 'old']);
  });
});
