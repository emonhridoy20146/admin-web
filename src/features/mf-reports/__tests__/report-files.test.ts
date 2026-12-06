import { afterEach, describe, expect, it } from 'vitest';
import { setFormatPrefs } from '@/shared/lib/format';
import { csvCell, reportCsv, sectionMatrix, toCsv } from '../model/csv';
import { safeName } from '../model/files';
import { arrearsTone, cellText, formatTaka, maskPhone, pct, rateTone, rawCell, type Section } from '../model/table';
import { buildXlsx, colName, crc32, sheetName, sheetXml, xml, zip } from '../model/xlsx';

afterEach(() => setFormatPrefs({ locale: 'en', bnDigits: false }));

const SECTION: Section = {
  id: 'main',
  columns: [{ id: 'name', kind: 'text' }, { id: 'count', kind: 'int' }, { id: 'total', kind: 'money' }, { id: 'rate', kind: 'pct' }, { id: 'date', kind: 'date' }],
  rows: [
    { key: 'a', cells: { name: 'রহিম, "মিয়া"', count: 3, total: 1234567, rate: 92.5, date: '2026-12-01' } },
    { key: 'b', cells: { name: '=SUM(A1)', count: 0, total: 5, rate: null, date: null } },
  ],
  totals: { count: 3, total: 1234572, rate: 91.2 },
};

describe('money and numbers', () => {
  it('shows taka with lakh grouping and two decimals', () => {
    expect(formatTaka(123456700)).toBe('৳ 12,34,567.00');
    expect(formatTaka(5)).toBe('৳ 0.05');
    expect(formatTaka(-250000)).toBe('৳ -2,500.00');
  });
  it('shows Bangla digits when the user chose them', () => {
    setFormatPrefs({ locale: 'bn', bnDigits: true });
    expect(formatTaka(123456700)).toBe('৳ ১২,৩৪,৫৬৭.০০');
    expect(cellText('pct', 92.5)).toBe('৯২.৫%');
  });
  it('writes numbers to files as taka with two decimals, never as formatted text', () => {
    expect(rawCell('money', 123456789)).toBe(1234567.89);
    expect(rawCell('money', 5)).toBe(0.05);
    expect(rawCell('int', 7)).toBe(7);
    expect(rawCell('date', '2026-12-01')).toBe('2026-12-01');
    expect(rawCell('money', null)).toBeNull();
  });
  it('never divides by zero', () => {
    expect(pct(1, 0)).toBeNull();
    expect(pct(925, 1000)).toBe(92.5);
  });
  it('colours rates by limit', () => {
    expect([95, 90, 80, 70, 69.9].map(rateTone)).toEqual(['success', 'success', 'warning', 'warning', 'danger']);
    expect([3, 5, 10, 15, 15.1].map(arrearsTone)).toEqual(['success', 'success', 'warning', 'warning', 'danger']);
    expect(rateTone(null)).toBeUndefined();
  });
});

describe('personal data', () => {
  it('masks a phone number to the first three and last four digits', () => {
    expect(maskPhone('+8801712345678')).toBe('017****5678');
    expect(maskPhone('01712345678')).toBe('017****5678');
    expect(maskPhone('8801712345678')).toBe('017****5678');
  });
  it('leaves out a number too short to mask, and an empty one', () => {
    expect(maskPhone('1234')).toBe('');
    expect(maskPhone(null)).toBe('');
    expect(maskPhone(undefined)).toBe('');
  });
});

describe('CSV', () => {
  it('starts with a byte-order mark so Excel reads Bangla, and ends lines with CRLF', () => {
    const s = toCsv([['নাম', 'টাকা'], ['রহিম', 5]]);
    expect(s.charCodeAt(0)).toBe(0xfeff);
    expect(s).toBe('﻿নাম,টাকা\r\nরহিম,5\r\n');
  });
  it('quotes commas, quotes and line breaks', () => {
    expect(csvCell('a,b')).toBe('"a,b"');
    expect(csvCell('say "hi"')).toBe('"say ""hi"""');
    expect(csvCell('two\nlines')).toBe('"two\nlines"');
    expect(csvCell('plain')).toBe('plain');
    expect(csvCell(null)).toBe('');
  });
  it('defuses a formula but keeps a signed number', () => {
    expect(csvCell('=SUM(A1)')).toBe("'=SUM(A1)");
    expect(csvCell('@cmd')).toBe("'@cmd");
    expect(csvCell('-5')).toBe('-5');
    expect(csvCell(-5)).toBe('-5');
  });
  it('turns a section into header, rows and a total row with numbers as numbers', () => {
    const m = sectionMatrix(SECTION, (c) => c.toUpperCase(), 'মোট');
    expect(m[0]).toEqual(['NAME', 'COUNT', 'TOTAL', 'RATE', 'DATE']);
    expect(m[1]).toEqual(['রহিম, "মিয়া"', 3, 12345.67, 92.5, '2026-12-01']);
    expect(m[2]).toEqual(['=SUM(A1)', 0, 0.05, null, null]);
    expect(m[3]).toEqual(['মোট', 3, 12345.72, 91.2, null]);
  });
  it('puts a title row before each section when there are several', () => {
    const one = reportCsv([SECTION], (_s, c) => c, () => 'T', 'Total');
    expect(one.split('\r\n')[0]).toBe('﻿name,count,total,rate,date');
    const two = reportCsv([SECTION, { ...SECTION, id: 'x' }], (_s, c) => c, (s) => `Section ${s}`, 'Total');
    const lines = two.split('\r\n');
    expect(lines[0]).toBe('﻿Section main');
    expect(lines).toContain('');
    expect(lines).toContain('Section x');
  });
});

describe('file names', () => {
  it('drops path characters and runs of spaces', () => {
    expect(safeName('আদায়: A/B  রিপোর্ট?')).toBe('আদায়-A-B-রিপোর্ট');
    expect(safeName('///')).toBe('report');
  });
});

/** Reads the entries of a stored zip back: name → bytes, checking each CRC. */
function unzip(b: Uint8Array): Map<string, Uint8Array> {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const out = new Map<string, Uint8Array>();
  const eocd = b.length - 22;
  expect(v.getUint32(eocd, true)).toBe(0x06054b50);
  const n = v.getUint16(eocd + 10, true);
  let p = v.getUint32(eocd + 16, true);
  for (let i = 0; i < n; i++) {
    expect(v.getUint32(p, true)).toBe(0x02014b50);
    const crc = v.getUint32(p + 16, true);
    const size = v.getUint32(p + 24, true);
    const nameLen = v.getUint16(p + 28, true);
    const local = v.getUint32(p + 42, true);
    const name = new TextDecoder().decode(b.slice(p + 46, p + 46 + nameLen));
    expect(v.getUint32(local, true)).toBe(0x04034b50);
    const dataAt = local + 30 + v.getUint16(local + 26, true) + v.getUint16(local + 28, true);
    const data = b.slice(dataAt, dataAt + size);
    expect(crc32(data)).toBe(crc);
    out.set(name, data);
    p += 46 + nameLen;
  }
  return out;
}

describe('Excel workbook', () => {
  it('has the standard CRC-32', () => {
    expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926);
  });
  it('is a zip with the parts a workbook needs', () => {
    const z = unzip(zip([{ name: 'a.txt', data: new TextEncoder().encode('hi') }, { name: 'b/c.txt', data: new Uint8Array(0) }]));
    expect([...z.keys()]).toEqual(['a.txt', 'b/c.txt']);
    const x = unzip(buildXlsx([{ name: 'Collections', intro: ['Society', 'Report'], header: ['Name', 'Count', 'Total', 'Rate', 'Date'], section: SECTION, total: 'Total' }]));
    expect([...x.keys()].sort()).toEqual(['[Content_Types].xml', '_rels/.rels', 'xl/_rels/workbook.xml.rels', 'xl/styles.xml', 'xl/workbook.xml', 'xl/worksheets/sheet1.xml']);
  });
  it('writes money and counts as numbers and names as text, escaped', () => {
    const { xml: sheet, headerRow, lastRow } = sheetXml({ name: 'S', intro: ['Society', 'Report'], header: ['Name', 'Count', 'Total', 'Rate', 'Date'], section: SECTION, total: 'Total' });
    expect(headerRow).toBe(4);
    expect(lastRow).toBe(7);
    expect(sheet).toContain('<c r="C5" s="6"><v>12345.67</v></c>');
    expect(sheet).toContain('<c r="B5" s="5"><v>3</v></c>');
    expect(sheet).toContain('রহিম, &quot;মিয়া&quot;');
    expect(sheet).toContain('<autoFilter ref="A4:E6"/>');
    expect(sheet).toContain('state="frozen"');
    expect(sheet).toContain('<c r="A7" s="8" t="inlineStr">');
  });
  it('escapes xml and strips characters xml cannot carry', () => {
    expect(xml('a<b>&"c"\u0001')).toBe('a&lt;b&gt;&amp;&quot;c&quot;');
  });
  it('names sheets within Excel limits and keeps them unique', () => {
    const used = new Set<string>();
    expect(sheetName('a/b:c?', used)).toBe('a b c');
    expect(sheetName('A B C', used)).toBe('A B C 2');
    expect(sheetName('x'.repeat(40), new Set()).length).toBe(31);
    expect(colName(0)).toBe('A');
    expect(colName(25)).toBe('Z');
    expect(colName(26)).toBe('AA');
  });
});
