/**
 * Report tables of the Ashar Alo reports page (FR-MF-200..209): one shape every report is built into, and every output
 * (screen, print sheet, CSV, Excel) is read from. Pure: no React, no network. Money is poisha integers; the only place
 * poisha becomes taka is `formatTaka` (screen, print) and `rawCell` (CSV, Excel numbers).
 */
import { formatDate, formatNumber } from '@/shared/lib/format';
import type { Tone } from '@/shared/ui/status';

export type Kind = 'text' | 'int' | 'money' | 'pct' | 'date';
export type Cell = string | number | null;

export interface Col {
  id: string;
  kind: Kind;
  /** screen only: higher numbers hide first on narrow screens (the print sheet always shows every column) */
  priority?: 1 | 2 | 3 | 4 | 5;
}
export interface Row {
  key: string;
  cells: Record<string, Cell>;
  /** a colour for a number (never the only signal: the cell also shows an icon and the number) */
  tones?: Record<string, Tone | undefined>;
}
export interface Section {
  id: string;
  columns: Col[];
  rows: Row[];
  totals?: Record<string, Cell>;
  /** shown inside a chart card (as its "view as table") instead of as a table of its own */
  chart?: ChartSpec;
}
export interface Kpi { id: string; kind: Kind; value: Cell; tone?: Tone; hint?: string }

export type ChartSpec =
  | { kind: 'line'; series: { key: string; token: string; dashed?: boolean }[]; points: { key: string; label: string; values: Record<string, number | null> }[]; valueKind: Kind }
  | { kind: 'bar'; points: { key: string; label: string; value: number; sub?: string }[]; valueKind: Kind };

export interface ReportData {
  kpis: Kpi[];
  sections: Section[];
  /** plain facts printed under the table (a list that was cut at its limit, a figure that is an estimate) */
  notes: { id: string; vars?: Record<string, string | number> }[];
}

/** ৳ 12,34,567.00: lakh grouping, always two decimals, digits per the user's setting (the shared number formatter). */
export function formatTaka(poisha: number): string {
  return `৳ ${formatNumber(poisha / 100, { decimals: 2 })}`;
}

/** The text of a cell for the screen and the print sheet. */
export function cellText(kind: Kind, v: Cell): string {
  if (v == null || v === '') return '—';
  if (kind === 'money') return formatTaka(Number(v));
  if (kind === 'int') return formatNumber(Number(v));
  if (kind === 'pct') return `${formatNumber(Number(v), { decimals: 1 })}%`;
  if (kind === 'date') return formatDate(String(v), { withYear: true });
  return String(v);
}

/** The value of a cell in a file: numbers stay numbers (taka with two decimals), dates are ISO days, so a spreadsheet can sum and sort them. */
export function rawCell(kind: Kind, v: Cell): string | number | null {
  if (v == null || v === '') return null;
  if (kind === 'money') return Math.round(Number(v)) / 100;
  if (kind === 'int' || kind === 'pct') return Number(v);
  return String(v);
}

/** part ÷ whole as a percentage with one decimal; null when there is no whole (never a division by zero). */
export function pct(part: number, whole: number): number | null {
  return whole > 0 ? Math.round((part / whole) * 1000) / 10 : null;
}

/** A phone number for a report: 01712345678 → 017****5678 (CLAUDE.md §2.15). Anything too short to mask is left out. */
export function maskPhone(raw: string | null | undefined): string {
  const d = String(raw ?? '').replace(/\D/g, '');
  const n = d.startsWith('880') && d.length === 13 ? `0${d.slice(3)}` : d;
  return n.length >= 10 ? `${n.slice(0, 3)}****${n.slice(-4)}` : '';
}

/** Collected ÷ due: green from 90 %, amber from 70 %, red below (FR-MF-200 rate colours). */
export function rateTone(ratePct: number | null): Tone | undefined {
  if (ratePct == null) return undefined;
  return ratePct >= 90 ? 'success' : ratePct >= 70 ? 'warning' : 'danger';
}
/** Arrears ÷ outstanding: green up to 5 %, amber up to 15 %, red above. */
export function arrearsTone(ratePct: number | null): Tone | undefined {
  if (ratePct == null) return undefined;
  return ratePct <= 5 ? 'success' : ratePct <= 15 ? 'warning' : 'danger';
}
