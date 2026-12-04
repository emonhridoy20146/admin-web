/** Form model for "New customer" (FR-MF-040/041): money is typed in taka and sent as poisha integers; the server validates again. */
export interface NewCustomerForm {
  branchId: string; nameBn: string; nameEn: string; fatherName: string; motherName: string; phone: string; village: string; line: string; union: string; upazila: string; district: string; nid: string;
  gName: string; gPhone: string; gAddress: string; receivableTaka: string; takenOn: string; maturityDate: string; planOn: boolean; instalmentTaka: string; frequency: 'daily' | 'weekly' | 'monthly'; firstDueDate: string;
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

export function validateNewCustomer(f: NewCustomerForm, today = new Date().toISOString().slice(0, 10), nidRequired = true): Errors {
  const e: Errors = {};
  const req = (k: keyof NewCustomerForm) => { if (!String(f[k]).trim()) e[k] = 'required'; };
  (['branchId', 'nameBn', 'fatherName', 'motherName', 'line', 'gName', 'gAddress', 'takenOn', 'maturityDate'] as const).forEach(req);
  if (!mobile(f.phone)) e.phone = 'mobile';
  if (!mobile(f.gPhone)) e.gPhone = 'mobile';
  else if (mobile(f.phone) && latin(f.phone).slice(-10) === latin(f.gPhone).slice(-10)) e.gPhone = 'sameMobile';
  if (f.nid.trim() ? !nid(f.nid) : nidRequired) e.nid = f.nid.trim() ? 'nid' : 'required';
  if (takaToPoisha(f.receivableTaka) === null) e.receivableTaka = 'amount';
  if (f.takenOn && f.takenOn > today) e.takenOn = 'future';
  if (f.takenOn && f.maturityDate && f.maturityDate <= f.takenOn) e.maturityDate = 'afterTaken';
  if (f.planOn) {
    if (takaToPoisha(f.instalmentTaka) === null) e.instalmentTaka = 'amount';
    if (!f.firstDueDate) e.firstDueDate = 'required';
    else if (f.maturityDate && f.firstDueDate > f.maturityDate) e.firstDueDate = 'afterMaturity';
  }
  return e;
}
