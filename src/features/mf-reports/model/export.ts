/** Turns a built report into a CSV or Excel file and saves it. The Excel writer is loaded only when asked for. */
import { reportCsv } from './csv';
import { CSV_TYPE, saveBlob, XLSX_TYPE } from './files';
import type { Section } from './table';

export interface ExportBundle {
  /** file name without extension */
  file: string;
  org: string;
  title: string;
  filters: { label: string; value: string }[];
  madeAt: string;
  madeBy: string;
  sections: Section[];
  colLabel: (sectionId: string, colId: string) => string;
  sectionTitle: (sectionId: string) => string;
  total: string;
  /** "Made: …" and "By: …" lines for the Excel title block */
  madeAtLine: string;
  madeByLine: string;
}

export function exportCsv(b: ExportBundle): void {
  saveBlob(reportCsv(b.sections, b.colLabel, b.sectionTitle, b.total), `${b.file}.csv`, CSV_TYPE);
}

export async function exportXlsx(b: ExportBundle): Promise<void> {
  const { buildXlsx } = await import('./xlsx');
  const intro = [b.org, b.title, ...b.filters.map((f) => `${f.label}: ${f.value}`), b.madeAtLine, b.madeByLine];
  const bytes = buildXlsx(b.sections.map((s) => ({
    name: b.sections.length > 1 ? b.sectionTitle(s.id) : b.title,
    intro: b.sections.length > 1 ? [b.org, `${b.title} — ${b.sectionTitle(s.id)}`, ...intro.slice(2)] : intro,
    header: s.columns.map((c) => b.colLabel(s.id, c.id)),
    section: s,
    total: b.total,
  })));
  saveBlob(bytes as BlobPart, `${b.file}.xlsx`, XLSX_TYPE);
}
