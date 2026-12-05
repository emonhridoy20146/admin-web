import { describe, expect, it } from 'vitest';
import { clearDraft, loadDraft, saveDraft, buildSchedule, digitsOnly, maskNid, stepErrors, stepOf, takaToPoisha, validateNewCustomer, type NewCustomerForm } from '../model/new-customer';

const ok: NewCustomerForm = {
  branchId: 'b1', nameBn: 'রহিমা', nameEn: '', fatherName: 'করিম', motherName: 'জোবেদা', phone: '01700000011', village: '', line: 'চরকাজল', union: '', upazila: '', district: '', nid: '1990123456789',
  gName: 'সেলিম', gPhone: '01700000012', gAddress: 'চরকাজল', receivableTaka: '15,000', takenOn: '2026-08-01', maturityDate: '2027-07-31', planOn: false, instalmentTaka: '', frequency: 'weekly', firstDueDate: '',
};
describe('new customer form (FR-MF-040/041)', () => {
  it('taka → poisha integers, Bangla digits, commas, at most two decimals', () => {
    expect(takaToPoisha('15,000')).toBe(1_500_000);
    expect(takaToPoisha('১৫০০.5')).toBe(150_050);
    expect(takaToPoisha('0')).toBeNull();
    expect(takaToPoisha('1.234')).toBeNull();
    expect(takaToPoisha('abc')).toBeNull();
  });
  it('a complete form has no errors', () => expect(validateNewCustomer(ok, '2026-12-04')).toEqual({}));
  it('every owner field is required', () => {
    const e = validateNewCustomer({ ...ok, nameBn: '', fatherName: '', motherName: '', gName: '', gAddress: '', line: '' }, '2026-12-04');
    expect(Object.keys(e).sort()).toEqual(['fatherName', 'gAddress', 'gName', 'line', 'motherName', 'nameBn']);
  });
  it('mobile, NID and the guarantor rules', () => {
    expect(validateNewCustomer({ ...ok, phone: '0123' }, '2026-12-04').phone).toBe('mobile');
    expect(validateNewCustomer({ ...ok, nid: '123' }, '2026-12-04').nid).toBe('nid');
    expect(validateNewCustomer({ ...ok, nid: '' }, '2026-12-04').nid).toBe('required');
    expect(validateNewCustomer({ ...ok, nid: '' }, '2026-12-04', false).nid).toBeUndefined();
    expect(validateNewCustomer({ ...ok, gPhone: '+8801700000011' }, '2026-12-04').gPhone).toBe('sameMobile');
  });
  it('dates and plan', () => {
    expect(validateNewCustomer({ ...ok, takenOn: '2026-12-05' }, '2026-12-04').takenOn).toBe('future');
    expect(validateNewCustomer({ ...ok, maturityDate: '2026-08-01' }, '2026-12-04').maturityDate).toBe('afterTaken');
    expect(validateNewCustomer({ ...ok, planOn: true, instalmentTaka: '500', firstDueDate: '2028-01-01' }, '2026-12-04').firstDueDate).toBe('afterMaturity');
    expect(validateNewCustomer({ ...ok, planOn: true, instalmentTaka: '', firstDueDate: '2026-12-17' }, '2026-12-04').instalmentTaka).toBe('amount');
  });
});

describe('wizard helpers', () => {
  it('maps fields to steps and filters errors per step', () => {
    expect(stepOf('nid')).toBe('contact');
    expect(stepOf('firstDueDate')).toBe('loan');
    const all = validateNewCustomer({ ...ok, nameBn: '', gName: '' }, '2026-12-04');
    expect(Object.keys(stepErrors(all, 'member'))).toEqual(['nameBn']);
    expect(Object.keys(stepErrors(all, 'guarantor'))).toEqual(['gName']);
    expect(stepErrors(all, 'loan')).toEqual({});
  });
  it('NID is masked to its last four digits and typed digits are normalised', () => {
    expect(maskNid('1990123456789')).toBe('••••••••• 6789');
    expect(maskNid('1990123456789')).not.toContain('1990');
    expect(digitsOnly('১৯৯০ 12-34', 17)).toBe('19901234');
    expect(digitsOnly('+8801700000011', 13)).toBe('8801700000011');
  });
  it('schedule: weekly, monthly with month ends, and off/short plans', () => {
    const p = { ...ok, planOn: true, instalmentTaka: '500', receivableTaka: '5,000', frequency: 'weekly' as const, firstDueDate: '2026-08-08', maturityDate: '2026-10-09' };
    const w = buildSchedule(p)!;
    expect(w).toMatchObject({ count: 9, instalmentPoisha: 50_000, totalPoisha: 450_000, firstDue: '2026-08-08', lastDue: '2026-10-03', diffPoisha: -50_000 });
    const m = buildSchedule({ ...p, frequency: 'monthly', firstDueDate: '2026-01-31', maturityDate: '2026-04-30' })!;
    expect(m.count).toBe(4);
    expect(m.lastDue).toBe('2026-04-30');
    expect(buildSchedule({ ...p, planOn: false })).toBeNull();
    expect(buildSchedule({ ...p, firstDueDate: '2027-01-01' })).toBeNull();
    expect(buildSchedule({ ...p, instalmentTaka: '' })).toBeNull();
  });
});

describe('draft', () => {
  it('never keeps the NID, restores it empty', () => {
    const store = new Map<string, string>();
    (globalThis as { sessionStorage?: unknown }).sessionStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) };
    expect(saveDraft(ok, 'contact')).toBe(true);
    expect([...store.values()].join('')).not.toContain(ok.nid);
    expect(loadDraft()?.form.nid).toBe('');
    expect(loadDraft()?.form.phone).toBe(ok.phone);
    clearDraft();
    expect(loadDraft()).toBeNull();
  });
});
