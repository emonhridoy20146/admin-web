import { describe, expect, it } from 'vitest';
import { takaToPoisha, validateNewCustomer, type NewCustomerForm } from '../model/new-customer';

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
