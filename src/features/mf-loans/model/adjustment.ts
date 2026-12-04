/** Adjustment form (FR-MF-064): a signed taka amount (minus lowers what the customer owes), a kind and a reason of at least 10 characters. */
const BN = '০১২৩৪৫৬৭৮৯';
export function signedTakaToPoisha(s: string): number | null {
  const n = s.replace(/[০-৯]/g, (d) => String(BN.indexOf(d))).replace(/[\s,]/g, '').replace(/^−/, '-');
  if (!/^[+-]?\d+(\.\d{1,2})?$/.test(n)) return null;
  const neg = n.startsWith('-');
  const [t, p = ''] = n.replace(/^[+-]/, '').split('.');
  const v = Number(t) * 100 + Number(p.padEnd(2, '0'));
  return v === 0 ? null : neg ? -v : v;
}
export const adjustmentValid = (amount: string, reason: string) => signedTakaToPoisha(amount) !== null && reason.trim().length >= 10;
