import { todayDhaka } from '@/shared/lib/time';
import type { MfCustomerCreate } from '../api/hooks';

/** Form model for "New customer" (FR-MF-040/041): money is typed in taka and sent as poisha integers; the server validates again. */
export interface NewCustomerForm {
  branchId: string; samityId: string; nameBn: string; nameEn: string; fatherName: string; motherName: string; phone: string; line: string; nid: string;
  gName: string; gPhone: string; gRelation: string; gAddress: string; receivableTaka: string; takenOn: string; maturityDate: string; bookLoanNo: string; planOn: boolean; instalmentTaka: string; frequency: 'daily' | 'weekly' | 'monthly';
}
export type Errors = Record<string, string>;

const BN = '০১২৩৪৫৬৭৮৯';
export const latin = (s: string) => s.replace(/[০-৯]/g, (d) => String(BN.indexOf(d))).replace(/[\s,]/g, '');

/** "1,500" / "১৫০০.50" taka → poisha integer; null when not a positive amount with at most 2 decimals. */
export function takaToPoisha(s: string): number | null {
  const n = latin(s);
  if (!/^\d+(\.\d{1,2})?$/.test(n)) return null;
  const [t, p = ''] = n.split('.');
  const v = Number(t) * 100 + Number(p.padEnd(2, '0'));
  return v > 0 ? v : null;
}
const mobile = (s: string) => /^(?:\+?88)?01[3-9]\d{8}$/.test(latin(s));
const nid = (s: string) => /^(\d{10}|\d{13}|\d{17})$/.test(latin(s));

/**
 * Required: branch, Bangla name, member mobile, the amount and the two loan dates (and the instalment amount when a plan is on).
 * Everything else is optional, but checked when given: NID format, guarantor mobile format and difference from the member's mobile.
 * The samity is optional, unless the server setting `mf.customers.samityRequired` is on AND the branch has an active samity:
 * the caller passes `opts.samityRequired` already combined that way (a branch without samities never blocks).
 * `today` is the Dhaka business date (pass it in tests so they never depend on the clock).
 */
export function validateNewCustomer(f: NewCustomerForm, today = todayDhaka(), opts: { samityRequired?: boolean } = {}): Errors {
  const e: Errors = {};
  if (opts.samityRequired && !f.samityId.trim()) e.samityId = 'samityRequired';
  (['branchId', 'nameBn', 'takenOn', 'maturityDate'] as const).forEach((k) => { if (!String(f[k]).trim()) e[k] = 'required'; });
  if (!f.phone.trim()) e.phone = 'required';
  else if (!mobile(f.phone)) e.phone = 'mobile';
  if (f.gPhone.trim()) {
    if (!mobile(f.gPhone)) e.gPhone = 'mobile';
    else if (mobile(f.phone) && latin(f.phone).slice(-10) === latin(f.gPhone).slice(-10)) e.gPhone = 'sameMobile';
  }
  if (f.nid.trim() && !nid(f.nid)) e.nid = 'nid';
  if (takaToPoisha(f.receivableTaka) === null) e.receivableTaka = 'amount';
  if (f.takenOn && f.takenOn > today) e.takenOn = 'future';
  if (f.takenOn && f.maturityDate && f.maturityDate <= f.takenOn) e.maturityDate = 'afterTaken';
  if (f.planOn && takaToPoisha(f.instalmentTaka) === null) e.instalmentTaka = 'amount';
  return e;
}

// ---- wizard (FR-MF-040/041) -------------------------------------------------------------------------------------------
export const STEPS = ['member', 'contact', 'guarantor', 'loan', 'review'] as const;
export type Step = (typeof STEPS)[number];
/** Which form fields belong to which step, in the order they appear: the first invalid one gets the focus. */
export const STEP_FIELDS: Record<Exclude<Step, 'review'>, (keyof NewCustomerForm)[]> = {
  member: ['branchId', 'samityId', 'nameBn', 'nameEn', 'fatherName', 'motherName'],
  contact: ['phone', 'nid', 'line'],
  guarantor: ['gName', 'gPhone', 'gRelation', 'gAddress'],
  loan: ['receivableTaka', 'takenOn', 'maturityDate', 'bookLoanNo', 'planOn', 'instalmentTaka', 'frequency'],
};
export const stepOf = (field: string): Step => (STEPS.find((s) => s !== 'review' && (STEP_FIELDS[s] as string[]).includes(field)) ?? 'member');
/** The errors of one step only, in field order. */
export function stepErrors(all: Errors, step: Step): Errors {
  if (step === 'review') return all;
  return Object.fromEntries(STEP_FIELDS[step].filter((k) => all[k]).map((k) => [k, all[k]!]));
}

/** Only digits, Bangla digits turned into Latin ones, at most `max` of them (NID 17, mobile 11 after the optional 88). */
export const digitsOnly = (s: string, max = 17) => latin(s).replace(/\D/g, '').slice(0, max);
/** "1990123456789" -> "•••• ••• 6789": the review shows the last four only (personal data). */
export function maskNid(s: string): string {
  const d = latin(s);
  return d.length <= 4 ? d : `${'•'.repeat(Math.min(d.length - 4, 9))} ${d.slice(-4)}`;
}
/** 11 digits -> "01700 000011" for reading; the stored value stays as typed. */
export const spacedPhone = (s: string) => latin(s).replace(/^(\+?88)?(\d{5})(\d{6})$/, '$1 $2 $3').trim();

const iso = (d: Date) => d.toISOString().slice(0, 10);
const parse = (s: string) => new Date(`${s}T00:00:00Z`);
function addStep(d: Date, freq: NewCustomerForm['frequency'], n: number): Date {
  const x = new Date(d);
  if (freq === 'daily') x.setUTCDate(x.getUTCDate() + n);
  else if (freq === 'weekly') x.setUTCDate(x.getUTCDate() + 7 * n);
  else {
    const day = d.getUTCDate();
    x.setUTCDate(1);
    x.setUTCMonth(x.getUTCMonth() + n);
    const last = new Date(Date.UTC(x.getUTCFullYear(), x.getUTCMonth() + 1, 0)).getUTCDate();
    x.setUTCDate(Math.min(day, last));
  }
  return x;
}
export interface Schedule { count: number; instalmentPoisha: number; totalPoisha: number; firstDue: string; lastDue: string; maturity: string; receivablePoisha: number; /** total of the instalments minus the receivable: > 0 over, < 0 short */ diffPoisha: number }
/**
 * The instalment plan as an estimate: the server starts it one period after the loan date (daily +1 day, weekly +7, monthly +1 month),
 * so the preview lists every due date from there up to the maturity date (at most 1000). Null when the plan is off or incomplete.
 */
export function buildSchedule(f: NewCustomerForm): Schedule | null {
  if (!f.planOn) return null;
  const inst = takaToPoisha(f.instalmentTaka);
  const rec = takaToPoisha(f.receivableTaka);
  if (inst === null || rec === null || !f.takenOn || !f.maturityDate || f.maturityDate <= f.takenOn) return null;
  const start = parse(f.takenOn);
  const firstDue = iso(addStep(start, f.frequency, 1));
  let n = 0;
  let last = firstDue;
  for (; n < 1000; n++) {
    const d = iso(addStep(start, f.frequency, n + 1));
    if (d > f.maturityDate) break;
    last = d;
  }
  return { count: n, instalmentPoisha: inst, totalPoisha: inst * n, firstDue, lastDue: last, maturity: f.maturityDate, receivablePoisha: rec, diffPoisha: inst * n - rec };
}

// ---- draft in sessionStorage: survives a reload, never leaves the tab; every access is guarded (private windows, blocked storage)
const DRAFT = 'mf-new-customer-draft';
export function loadDraft(): { form: Partial<NewCustomerForm>; step: Step } | null {
  try {
    const raw = sessionStorage.getItem(DRAFT);
    if (!raw) return null;
    const v = JSON.parse(raw) as { form?: Partial<NewCustomerForm>; step?: Step };
    return v.form && typeof v.form === 'object' ? { form: { ...v.form, nid: '' }, step: STEPS.includes(v.step as Step) ? (v.step as Step) : 'member' } : null;
  } catch { return null; }
}
/** The NID is personal data: it is never written to the draft. */
export function saveDraft(form: NewCustomerForm, step: Step): boolean {
  try { sessionStorage.setItem(DRAFT, JSON.stringify({ form: { ...form, nid: '' }, step })); return true; } catch { return false; }
}
export function clearDraft() { try { sessionStorage.removeItem(DRAFT); } catch { /* storage blocked: nothing to clear */ } }

/** Optional parts are left out when empty. The generated type still lists the older required fields; the server takes them as optional now. */
export function toBody(f: NewCustomerForm): MfCustomerCreate {
  const poisha = takaToPoisha(f.receivableTaka) as number;
  const v = (x: string) => x.trim();
  const g = { name: v(f.gName), phone: v(f.gPhone), address: v(f.gAddress), relation: v(f.gRelation) };
  const guarantor = Object.fromEntries(Object.entries(g).filter(([, x]) => x));
  return {
    branchId: f.branchId, ...(v(f.samityId) ? { samityId: v(f.samityId) } : {}), name: { bn: v(f.nameBn), ...(v(f.nameEn) ? { en: v(f.nameEn) } : {}) }, phone: v(f.phone),
    ...(v(f.fatherName) ? { fatherName: v(f.fatherName) } : {}), ...(v(f.motherName) ? { motherName: v(f.motherName) } : {}),
    ...(v(f.line) ? { address: { line: v(f.line) } } : {}), ...(v(f.nid) ? { nid: v(f.nid) } : {}), ...(Object.keys(guarantor).length ? { guarantor } : {}),
    // no firstDueDate: the server starts the plan one period after the loan date
    loan: { openingReceivablePoisha: poisha, takenOn: f.takenOn, maturityDate: f.maturityDate, ...(v(f.bookLoanNo) ? { bookLoanNo: v(f.bookLoanNo) } : {}), ...(f.planOn ? { plan: { instalmentAmountPoisha: takaToPoisha(f.instalmentTaka) as number, frequency: f.frequency } } : {}) },
  } as unknown as MfCustomerCreate;
}
