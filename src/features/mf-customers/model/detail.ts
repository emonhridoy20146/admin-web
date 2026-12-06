/** Pure helpers of the member detail page (no React): masking, readable audit rows, promise chains, statement CSV. */
import { formatDate, formatDateTime } from '@/shared/lib/format';

type Name = { bn?: string; en?: string } | undefined | null;

/** `+8801712345678` or `01712345678` -> `017****5678` (personal data rule: masked outside the contact card). */
export function maskPhone(raw: string | null | undefined): string {
  const d = (raw ?? '').replace(/\D/g, '');
  const n = d.startsWith('880') ? `0${d.slice(3)}` : d;
  if (n.length < 8) return '—';
  return `${n.slice(0, 3)}****${n.slice(-4)}`;
}

/** Full NID only when the server sent it (holders of `mf.customer.nid.view`); otherwise the last four digits. */
export function nidView(nid: string | null | undefined, last4: string | null | undefined): { text: string; masked: boolean } {
  if (nid) return { text: nid, masked: false };
  if (last4) return { text: `•••• ${last4}`, masked: true };
  return { text: '—', masked: true };
}

/** What the chain grouping reads of a promise; the server may leave the date and attempt out of an old row. */
export type PromiseLike = { id: string; followUpOf?: string; promisedDate?: string; attempt?: number };
/** Groups promises into follow-up chains (the first promise, then the ones made after it broke), newest chain first. */
export function promiseChains<T extends PromiseLike>(items: T[]): T[][] {
  const byId = new Map(items.map((p) => [p.id, p]));
  const childOf = new Map<string, T>();
  for (const p of items) if (p.followUpOf && byId.has(p.followUpOf)) childOf.set(p.followUpOf, p);
  const chains: T[][] = [];
  for (const p of items) {
    if (p.followUpOf && byId.has(p.followUpOf)) continue;
    const chain: T[] = [p];
    for (let n = childOf.get(p.id); n && chain.length < 50; n = childOf.get(n.id)) chain.push(n);
    chains.push(chain);
  }
  return chains.sort((a, b) => ((b[b.length - 1]!.promisedDate ?? '') > (a[a.length - 1]!.promisedDate ?? '') ? 1 : -1));
}

export const PROMISE_TONE = { open: 'info', kept: 'success', partially_kept: 'warning', broken: 'danger', cancelled: 'neutral', superseded: 'neutral' } as const;
export const COLLECTION_TONE: Record<string, 'success' | 'warning' | 'danger' | 'neutral' | 'info'> = {
  received: 'info', verified: 'success', resolved_applied: 'success', conflict: 'warning', voided: 'neutral', resolved_voided: 'neutral', resolved_refunded: 'neutral',
};
export const PIN_TONE = { pending: 'warning', approved: 'success', rejected: 'danger', superseded: 'neutral' } as const;

const ID_LIKE = /^([0-9a-f]{24}|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|(c|u|b|l)-[a-z0-9-]+)$/i;
export interface Lookups { branch: (id: string) => string | null; user: (id: string) => string | null; samity?: (id: string) => string | null }

/** One value of a changed field, as a person reads it (names for ids, coordinates for pins; never JSON or a raw id). */
export function readableValue(field: string, v: unknown, lk: Lookups, empty: string): string {
  if (v == null || v === '') return empty;
  if (typeof v === 'object') {
    const o = v as Record<string, unknown>;
    if (typeof o.lat === 'number' && typeof o.lng === 'number') return `${o.lat.toFixed(5)}, ${o.lng.toFixed(5)}`;
    const parts = Object.values(o).filter((x) => typeof x === 'string' || typeof x === 'number').map(String).filter((x) => !ID_LIKE.test(x) || /\s/.test(x));
    return parts.length ? parts.join(', ') : empty;
  }
  const s = String(v);
  if (field === 'branchId') return lk.branch(s) ?? empty;
  if (field === 'assigneeId') return lk.user(s) ?? empty;
  if (field === 'samityId') return lk.samity?.(s) ?? empty;
  if (field === 'phone') return maskPhone(s);
  if (field === 'nid') return `•••• ${s.slice(-4)}`;
  if (/^\d{4}-\d{2}-\d{2}T/.test(s)) return formatDateTime(s);
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return formatDate(s);
  if (s.length > 60 && !/\s/.test(s)) return empty;
  return ID_LIKE.test(s) ? empty : s;
}

/** `field.address` -> `address`. */
export const fieldOf = (action: string) => action.replace(/^field\./, '');

/** Pulls the loan number / amount out of the server's timeline summary (`loan.created LN-1`, `adjustment -5000`). */
export function parseSummary(kind: string, summary: string): { field?: string; loanNo?: string; amount?: number } {
  if (kind === 'edit') return { field: fieldOf(summary) };
  if (kind === 'loan_event') return { loanNo: summary.split(/\s+/)[1] };
  if (kind === 'adjustment') {
    const n = Number(summary.split(/\s+/)[1]);
    return Number.isFinite(n) ? { amount: n } : {};
  }
  return {};
}

export const pickName = (n: Name, locale: 'bn' | 'en'): string => (locale === 'en' ? n?.en || n?.bn : n?.bn || n?.en) || '';

/** CSV cell: quotes doubled, formula starters neutralised (spreadsheet injection), no personal data beyond what the page shows. */
const cell = (v: string | number | null | undefined) => {
  let s = v == null ? '' : String(v);
  if (/^[=+@]/.test(s) || /^-[^0-9]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
export const csvRow = (cols: (string | number | null | undefined)[]) => cols.map(cell).join(',');
/** Integer poisha as a plain decimal for spreadsheets (1234567 -> 12345.67). */
export const takaPlain = (poisha: number) => `${poisha < 0 ? '-' : ''}${Math.floor(Math.abs(poisha) / 100)}.${String(Math.abs(poisha) % 100).padStart(2, '0')}`;

export interface StatementInput {
  heading: string[][];
  loansHead: string[]; loans: (string | number)[][];
  colsHead: string[]; collections: (string | number)[][];
}
export function statementCsv(s: StatementInput): string {
  const out: string[] = [];
  for (const r of s.heading) out.push(csvRow(r));
  out.push('', csvRow(s.loansHead), ...s.loans.map(csvRow), '', csvRow(s.colsHead), ...s.collections.map(csvRow));
  return `﻿${out.join('\r\n')}\r\n`;
}
