import { describe, expect, it } from 'vitest';
import { ApiError } from '@/shared/api/problem';
import { countDay, lateTiers } from '../model/attendance';
import { countedPresent, isOverridden, overrideChoices, overrideError, overrideErrorCode, overrideView } from '../model/override';
import type { AttendanceDay } from '../api/attendance';

/** FR-W-082 (contract 1.60.0, field-api FR-ATT-017): admin day override. */
const ov = { status: 'absent' as const, reason: 'অফিসে ছিল না', byName: 'Super Admin', at: '2026-12-02T05:00:00.000Z' };
const day: AttendanceDay = {
  userId: 'u1', businessDate: '2026-12-01', status: 'absent', firstIn: '2026-12-01T03:05:00.000Z', lastOut: '2026-12-01T12:10:00.000Z', lateMin: 0, lateKind: 'none',
  countedPresent: false, flags: ['overridden'], override: ov,
  overrideHistory: [
    { at: '2026-12-02T04:00:00.000Z', byName: 'Super Admin', from: null, to: 'half_day', reason: 'first' },
    { at: '2026-12-02T05:00:00.000Z', byName: 'Super Admin', from: 'half_day', to: 'absent', reason: 'second' },
  ],
  erpSync: { state: 'pending', code: null, message: null, at: '2026-12-02T05:00:00.000Z' },
};

describe('override model', () => {
  it('knows an overridden day by the object or the flag', () => {
    expect(isOverridden(day)).toBe(true);
    expect(isOverridden({ flags: ['overridden'] })).toBe(true);
    expect(isOverridden({ override: null, flags: [] })).toBe(false);
    expect(isOverridden(undefined)).toBe(false);
  });

  it('offers auto only while an override is in force, never the status already set', () => {
    expect(overrideChoices(null)).toEqual(['absent', 'present', 'half_day', 'leave', 'holiday', 'weekly_off']);
    expect(overrideChoices('absent')).toEqual(['auto', 'present', 'half_day', 'leave', 'holiday', 'weekly_off']);
  });

  it('shows the history newest first, from the GET answer when it was read', () => {
    const v = overrideView(day);
    expect(v.override?.status).toBe('absent');
    expect(v.erpSync?.state).toBe('pending');
    expect(v.history.map((c) => c.to)).toEqual(['absent', 'half_day']);
    const read = overrideView(day, { userId: 'u1', businessDate: '2026-12-01', override: null, erpSync: { state: 'synced', code: null, message: null, at: null }, items: [...day.overrideHistory!, { at: '2026-12-02T06:00:00.000Z', byName: 'SA', from: 'absent', to: 'auto', reason: 'mistake' }] });
    expect(read.override).toBeNull();
    expect(read.erpSync?.state).toBe('synced');
    expect(read.history[0]!.to).toBe('auto');
  });

  it('counts present days with countedPresent: an absent override over a check-in is not worked', () => {
    expect(countedPresent(day)).toBe(false);
    expect(countedPresent({ firstIn: null, countedPresent: true, status: 'present' })).toBe(true);
    expect(countedPresent({ firstIn: '2026-12-01T03:05:00.000Z', status: 'present' })).toBe(true);
    const c = countDay([day, { userId: 'u2', businessDate: '2026-12-01', status: 'present', countedPresent: true }, { userId: 'u3', businessDate: '2026-12-01', status: 'late', lateMin: 20 }]);
    expect(c.worked).toBe(2);
    expect(c.absent).toBe(1);
  });

  it('keeps admin half days apart from big-late half days in the month row', () => {
    const lt = lateTiers({ userId: 'u1', present: 20, smallLateCount: 0, bigLateCount: 1, bigLateHalfDays: 1, lateDeductionDays: 0.5, manualHalfDays: 2 });
    expect(lt.halfDays).toBe(1);
    expect(lt.manualHalfDays).toBe(2);
    expect(lt.deductionDays).toBe(0.5);
    expect(lateTiers(undefined).manualHalfDays).toBe(0);
  });

  it('says FUTURE_DATE, own attendance and LOCKED in words, keeping the requestId', () => {
    const future = new ApiError({ status: 422, code: 'BUSINESS_RULE', requestId: 'r1', details: { rule: 'FUTURE_DATE' } });
    const own = new ApiError({ status: 422, code: 'BUSINESS_RULE', details: { rule: 'CANNOT_OVERRIDE_OWN_ATTENDANCE' } });
    const locked = new ApiError({ status: 409, code: 'INVALID_STATE', details: { reason: 'LOCKED' } });
    expect(overrideErrorCode(future)).toBe('FUTURE_DATE');
    expect(overrideErrorCode(own)).toBe('OWN');
    expect(overrideErrorCode(locked)).toBe('LOCKED');
    const mapped = overrideError(future) as ApiError;
    expect(mapped.code).toBe('ATT_OVERRIDE_FUTURE_DATE');
    expect(mapped.requestId).toBe('r1');
    expect(mapped.messageKey[0]).toBe('errors.ATT_OVERRIDE_FUTURE_DATE');
    const other = new ApiError({ status: 409, code: 'INVALID_STATE', details: { reason: 'OTHER' } });
    expect(overrideError(other)).toBe(other);
    expect(overrideErrorCode(new Error('x'))).toBeNull();
  });
});
