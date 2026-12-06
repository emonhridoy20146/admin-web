import { describe, expect, it } from 'vitest';
import { buildSchedule, clearDraft, digitsOnly, loadDraft, maskNid, saveDraft, stepErrors, stepOf, takaToPoisha, toBody, validateNewCustomer, type NewCustomerForm } from '../model/new-customer';

const TODAY = '2026-12-04'; // always passed in: the tests never read the clock (Dhaka midnight)
const ok: NewCustomerForm = {
  branchId: 'b1', samityId: '', nameBn: 'রহিমা', nameEn: '', fatherName: 'করিম', motherName: 'জোবেদা', phone: '01700000011', line: 'চরকাজল', nid: '1990123456789',
  gName: 'সেলিম', gPhone: '01700000012', gRelation: 'ভাই', gAddress: 'চরকাজল', receivableTaka: '15,000', takenOn: '2026-08-01', maturityDate: '2027-07-31', bookLoanNo: '', planOn: false, instalmentTaka: '', frequency: 'weekly',
};
const bare: NewCustomerForm = { ...ok, nameEn: '', fatherName: '', motherName: '', line: '', nid: '', gName: '', gPhone: '', gRelation: '', gAddress: '' };
describe('new customer form (FR-MF-040/041)', () => {
  it('taka → poisha integers, Bangla digits, commas, at most two decimals', () => {
    expect(takaToPoisha('15,000')).toBe(1_500_000);
    expect(takaToPoisha('১৫০০.5')).toBe(150_050);
    expect(takaToPoisha('0')).toBeNull();
    expect(takaToPoisha('1.234')).toBeNull();
    expect(takaToPoisha('abc')).toBeNull();
  });
  it('a complete form has no errors', () => expect(validateNewCustomer(ok, TODAY)).toEqual({}));
  it('father, mother, NID, address and the whole guarantor are optional', () => expect(validateNewCustomer(bare, TODAY)).toEqual({}));
  it('only branch, Bangla name, mobile, amount and the two dates are required', () => {
    const e = validateNewCustomer({ ...bare, branchId: '', nameBn: '', phone: '', receivableTaka: '', takenOn: '', maturityDate: '' }, TODAY);
    expect(Object.keys(e).sort()).toEqual(['branchId', 'maturityDate', 'nameBn', 'phone', 'receivableTaka', 'takenOn']);
  });
  it('mobile, and NID / guarantor mobile only when given', () => {
    expect(validateNewCustomer({ ...ok, phone: '0123' }, TODAY).phone).toBe('mobile');
    expect(validateNewCustomer({ ...ok, nid: '123' }, TODAY).nid).toBe('nid');
    expect(validateNewCustomer({ ...ok, nid: '' }, TODAY).nid).toBeUndefined();
    expect(validateNewCustomer({ ...ok, gPhone: '0123' }, TODAY).gPhone).toBe('mobile');
    expect(validateNewCustomer({ ...ok, gPhone: '+8801700000011' }, TODAY).gPhone).toBe('sameMobile');
    expect(validateNewCustomer({ ...ok, gPhone: '' }, TODAY).gPhone).toBeUndefined();
  });
  it('dates: not in the future, maturity after the loan date', () => {
    expect(validateNewCustomer({ ...ok, takenOn: '2026-12-05' }, TODAY).takenOn).toBe('future');
    expect(validateNewCustomer({ ...ok, takenOn: TODAY }, TODAY).takenOn).toBeUndefined();
    expect(validateNewCustomer({ ...ok, maturityDate: '2026-08-01' }, TODAY).maturityDate).toBe('afterTaken');
    expect(validateNewCustomer({ ...ok, maturityDate: '2026-08-02' }, TODAY).maturityDate).toBeUndefined();
  });
  it('a plan needs its amount only', () => {
    expect(validateNewCustomer({ ...ok, planOn: true, instalmentTaka: '500' }, TODAY)).toEqual({});
    expect(validateNewCustomer({ ...ok, planOn: true, instalmentTaka: '' }, TODAY).instalmentTaka).toBe('amount');
  });
});

describe('wizard helpers', () => {
  it('maps fields to steps and filters errors per step', () => {
    expect(stepOf('nid')).toBe('contact');
    expect(stepOf('bookLoanNo')).toBe('loan');
    expect(stepOf('gRelation')).toBe('guarantor');
    const all = validateNewCustomer({ ...ok, nameBn: '', gPhone: '12' }, TODAY);
    expect(Object.keys(stepErrors(all, 'member'))).toEqual(['nameBn']);
    expect(Object.keys(stepErrors(all, 'guarantor'))).toEqual(['gPhone']);
    expect(stepErrors(all, 'loan')).toEqual({});
  });
  it('NID is masked to its last four digits and typed digits are normalised', () => {
    expect(maskNid('1990123456789')).toBe('••••••••• 6789');
    expect(maskNid('1990123456789')).not.toContain('1990');
    expect(digitsOnly('১৯৯০ 12-34', 17)).toBe('19901234');
    expect(digitsOnly('+8801700000011', 13)).toBe('8801700000011');
  });
  it('schedule estimate starts one period after the loan date', () => {
    const p = { ...ok, planOn: true, instalmentTaka: '500', receivableTaka: '5,000', takenOn: '2026-08-01', maturityDate: '2026-10-09' };
    const w = buildSchedule({ ...p, frequency: 'weekly' })!;
    expect(w).toMatchObject({ count: 9, firstDue: '2026-08-08', lastDue: '2026-10-03', totalPoisha: 450_000, diffPoisha: -50_000 });
    expect(buildSchedule({ ...p, frequency: 'daily', maturityDate: '2026-08-04' })).toMatchObject({ count: 3, firstDue: '2026-08-02', lastDue: '2026-08-04' });
    const m = buildSchedule({ ...p, frequency: 'monthly', takenOn: '2026-01-31', maturityDate: '2026-04-30' })!;
    expect(m).toMatchObject({ count: 3, firstDue: '2026-02-28', lastDue: '2026-04-30' });
    expect(buildSchedule({ ...p, planOn: false })).toBeNull();
    expect(buildSchedule({ ...p, maturityDate: '2026-08-01' })).toBeNull();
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

describe('samity of a new member (contract 1.77.0)', () => {
  it('is optional by default, also when the branch has samities', () => {
    expect(validateNewCustomer({ ...ok, samityId: '' }, TODAY)).toEqual({});
    expect(validateNewCustomer({ ...ok, samityId: '' }, TODAY, { samityRequired: false })).toEqual({});
  });
  it('is required on the member step when the setting is on (and the branch has an active samity)', () => {
    const e = validateNewCustomer({ ...ok, samityId: '' }, TODAY, { samityRequired: true });
    expect(e.samityId).toBe('samityRequired');
    expect(Object.keys(stepErrors(e, 'member'))).toEqual(['samityId']);
    expect(Object.keys(stepErrors(e, 'loan'))).toEqual([]);
    expect(stepOf('samityId')).toBe('member');
    expect(validateNewCustomer({ ...ok, samityId: 'sm-1' }, TODAY, { samityRequired: true })).toEqual({});
    expect(validateNewCustomer({ ...ok, samityId: '  ' }, TODAY, { samityRequired: true }).samityId).toBe('samityRequired');
  });
  it('is sent in the body only when chosen', () => {
    expect(toBody({ ...ok, samityId: 'sm-1' }) as unknown as Record<string, unknown>).toMatchObject({ branchId: 'b1', samityId: 'sm-1' });
    expect('samityId' in (toBody({ ...ok, samityId: '' }) as unknown as object)).toBe(false);
  });
  it('is kept in the draft', () => {
    const store = new Map<string, string>();
    (globalThis as { sessionStorage?: unknown }).sessionStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) };
    saveDraft({ ...ok, samityId: 'sm-2' }, 'member');
    expect(loadDraft()?.form.samityId).toBe('sm-2');
    clearDraft();
  });
});
