/** CLAUDE.md personal data: lists show a phone as 017****5678 (first 3 and last 4 digits), never in full. */
export function maskPhone(phone: string | null | undefined): string {
  if (!phone) return '';
  const d = phone.replace(/\D/g, '').replace(/^880/, '0');
  if (d.length < 8) return '••••';
  return `${d.slice(0, 3)}****${d.slice(-4)}`;
}
