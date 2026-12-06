import { describe, expect, it } from 'vitest';
import { defOf, effective, groupOf, parse, same, SETTINGS, toForm, type SettingDef } from '../model/settings-catalog';
import en from '../i18n/en.json';
import bn from '../i18n/bn.json';

const d = (k: string) => defOf(k) as SettingDef;
const at = (o: unknown, path: string) => path.split('.').reduce<unknown>((x, k) => (x as Record<string, unknown> | undefined)?.[k], o);

describe('MF settings model', () => {
  it('groups by the key prefix, with a few prefixes folded into a wider area', () => {
    expect(groupOf('mf.attendance.defaultShift')).toBe('attendance');
    expect(groupOf('mf.tracking.gpsOffAlertMin')).toBe('location');
    expect(groupOf('mf.geofenceRadiusM')).toBe('location');
    expect(groupOf('mf.auth.linkableRoles')).toBe('security');
  });
  it('every setting has a label and help in Bangla and English', () => {
    for (const s of SETTINGS) {
      for (const l of [en, bn]) {
        expect(at(l.settings.f, `${s.id}.label`), s.key).toBeTruthy();
        expect(at(l.settings.f, `${s.id}.help`), s.key).toBeTruthy();
      }
    }
  });
  it('money is edited in taka and stored in poisha', () => {
    const m = d('mf.collections.largeAmountWarnPoisha');
    expect(toForm(m, 5000000)).toBe('50000');
    expect(parse(m, '1250.50').value).toBe(125050);
    expect(parse(m, '12.505').errors['']?.key).toBe('money');
  });
  it('numbers are checked against their range', () => {
    const g = d('mf.geofenceRadiusM');
    expect(parse(g, '300').value).toBe(300);
    expect(parse(g, '10').errors['']).toEqual({ key: 'range', p: { min: 50, max: 5000 } });
    expect(parse(g, '').errors['']?.key).toBe('required');
    expect(parse(g, '1.5').errors['']?.key).toBe('whole');
  });
  it('the shift form names its parts and rejects an end before the start', () => {
    const s = d('mf.attendance.defaultShift');
    const f = toForm(s, { start: '10:00' }) as Record<string, unknown>;
    expect(f).toMatchObject({ start: '10:00', end: '17:00', lateGraceMin: '15', weeklyOff: ['fri'] });
    expect(parse(s, { ...(f as object), end: '09:00' } as never).errors.end?.key).toBe('endAfterStart');
    expect(parse(s, { ...(f as object), weeklyOff: ['sat', 'fri'] } as never).value).toEqual({ start: '10:00', end: '17:00', weeklyOff: ['fri', 'sat'], lateGraceMin: 15, breakLimitMin: 60 });
  });
  it('sampling steps must not shrink', () => {
    const s = d('mf.location.sampling');
    const f = toForm(s, {}) as Record<string, string>;
    expect(parse(s, f as never).value).toEqual({ fastSec: 15, slowSec: 45, stillSec: 180, distanceFilterM: 25, maxAccuracyM: 50 });
    expect(parse(s, { ...f, fastSec: '60' } as never).errors.slowSec?.key).toBe('notBelow');
  });
  it('quiet hours round-trip, lists keep the options order, versions need three numbers', () => {
    expect(toForm(d('mf.notifications.quietHours'), '21:00-08:00')).toEqual({ from: '21:00', to: '08:00' });
    expect(parse(d('mf.notifications.quietHours'), { from: '21:00', to: '21:00' }).errors['']?.key).toBe('sameTime');
    expect(parse(d('mf.collections.methods'), ['nagad', 'cash']).value).toEqual(['cash', 'nagad']);
    expect(parse(d('mf.collections.methods'), []).errors['']?.key).toBe('atLeastOne');
    expect(parse(d('mf.app.minVersion'), '1.2').errors['']?.key).toBe('version');
    expect(parse(d('mf.loans.numberFormat'), 'GLC-1').errors['']?.key).toBe('pattern');
  });
  it('a JSON setting holding only some parts equals the default; order does not matter', () => {
    const s = d('mf.location.sampling');
    expect(same(s, {}, s.default)).toBe(true);
    expect(same(d('mf.collections.methods'), ['nagad', 'cash'], ['cash', 'nagad'])).toBe(true);
    expect(effective(d('mf.attendance.defaultShift'), { lateGraceMin: 5 })).toMatchObject({ start: '09:00', lateGraceMin: 5 });
  });
});
