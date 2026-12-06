/** CSV of a report (UTF-8 with a byte-order mark so Excel reads Bangla). No React, no network. */
import { rawCell, type Section } from './table';

/** A cell: quoted when it holds a comma, quote or line break; a leading = + - @ is defused so a sheet never runs a name as a formula. */
export function csvCell(v: string | number | null): string {
  if (v == null) return '';
  if (typeof v === 'number') return Number.isFinite(v) ? String(v) : '';
  const s = /^[=+\-@\t\r]/.test(v) && !/^[+-]?\d+(\.\d+)?$/.test(v) ? `'${v}` : v;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCsv(rows: (string | number | null)[][]): string {
  return `﻿${rows.map((r) => r.map(csvCell).join(',')).join('\r\n')}\r\n`;
}

/** The rows of one section as a matrix: header, rows, and the total row when there is one. `label` names a column; `total` is the word for the total row. */
export function sectionMatrix(s: Section, label: (colId: string) => string, total: string): (string | number | null)[][] {
  const out: (string | number | null)[][] = [s.columns.map((c) => label(c.id))];
  for (const r of s.rows) out.push(s.columns.map((c) => rawCell(c.kind, r.cells[c.id] ?? null)));
  if (s.totals) out.push(s.columns.map((c, i) => (i === 0 ? total : rawCell(c.kind, s.totals![c.id] ?? null))));
  return out;
}

/** Every section of a report in one file: with more than one, each starts with its title row and a blank line separates them. */
export function reportCsv(sections: Section[], label: (sectionId: string, colId: string) => string, sectionTitle: (sectionId: string) => string, total: string): string {
  const out: (string | number | null)[][] = [];
  sections.forEach((s, i) => {
    if (sections.length > 1) {
      if (i > 0) out.push([]);
      out.push([sectionTitle(s.id)]);
    }
    out.push(...sectionMatrix(s, (c) => label(s.id, c), total));
  });
  return toCsv(out);
}
