/** Saving a report as a file. Only here the browser is touched; the contents are built by `csv.ts` and `xlsx.ts`. */

/** A file name that is safe on every system: no path characters, no runs of spaces, no dots at the ends. */
export function safeName(s: string): string {
  const clean = s.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, '-').replace(/^[-.]+|[-.]+$/g, '');
  // a system allows 255 bytes in a name and Bangla letters take three: cut by bytes, not characters
  let out = '';
  let bytes = 0;
  for (const ch of clean) {
    bytes += new TextEncoder().encode(ch).length;
    if (bytes > 150) break;
    out += ch;
  }
  return out.replace(/[-.]+$/g, '') || 'report';
}

export function saveBlob(data: BlobPart, name: string, type: string): void {
  const blob = new Blob([data], { type });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

export const CSV_TYPE = 'text/csv;charset=utf-8';
export const XLSX_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
