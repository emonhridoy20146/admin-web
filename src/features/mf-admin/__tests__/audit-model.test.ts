import { describe, expect, it } from 'vitest';
import bn from '../i18n/bn.json';
import en from '../i18n/en.json';
import { actorName, changeRows, changeSummary, csvCell, describeAction, entityHref, entityLabel, fieldLabel, formatValue, humanizeKey, isIdLike, KNOWN_ACTIONS, KNOWN_ENTITIES, maskNid, maskPhone, maskText, sanitizeDeep, toCsv, toneOf, type Lookup } from '../model/audit';

/** i18n as the page has it: dotted keys may be flat inside an object (like i18next); `{{x}}` is filled in; a missing key answers undefined. */
function walk(obj: unknown, parts: string[]): unknown {
  if (!parts.length) return obj;
  if (!obj || typeof obj !== 'object') return undefined;
  for (let i = parts.length; i > 0; i--) {
    const k = parts.slice(0, i).join('.');
    if (k in (obj as object)) {
      const r = walk((obj as Record<string, unknown>)[k], parts.slice(i));
      if (r !== undefined) return r;
    }
  }
  return undefined;
}
const lookOf = (json: unknown): Lookup => (key, vars) => {
  const r = walk(json, key.split('.'));
  return typeof r === 'string' ? r.replace(/\{\{(\w+)\}\}/g, (_, k: string) => String(vars?.[k] ?? '')) : undefined;
};
const lookBn = lookOf(bn);
const lookEn = lookOf(en);

describe('action → sentence', () => {
  it('a known action reads as a sentence in both languages', () => {
    expect(describeAction('customer.rename', 'customer', lookBn)).toBe('সদস্যের নাম বদলেছেন');
    expect(describeAction('customer.rename', 'customer', lookEn)).toBe('Changed a member\'s name');
    for (const a of KNOWN_ACTIONS) {
      expect(describeAction(a, '', lookBn), a).not.toContain('.');
      expect(describeAction(a, '', lookEn), a).not.toBe(a);
    }
  });
  it('an unknown action gets a polite sentence from its verb and record kind, never the raw key', () => {
    expect(describeAction('loan.restructure', 'loan', lookBn)).toBe('ঋণ সংক্রান্ত পরিবর্তন করেছেন');
    expect(describeAction('loan.frobnicate', 'loan', lookEn)).toBe('Made a change to a Loan');
    expect(describeAction('loan.archive', 'loan', lookBn)).not.toContain('archive');
    expect(describeAction('widget.delete', 'widget', lookBn)).toBe('মুছে ফেলেছেন');
    expect(describeAction('zz.frobnicate', 'widget', lookBn)).toBe('একটি পরিবর্তন করেছেন');
    expect(describeAction('zz.frobnicate', 'widget', lookEn)).toBe('Made a change');
    expect(describeAction('invoice.void', 'loan', lookBn)).toBe('ঋণ: বাতিল করেছেন');
  });
  it('colours by meaning: removed or closed is red, made is green, changed is blue', () => {
    expect(toneOf('collection.void')).toBe('danger');
    expect(toneOf('user.deactivate')).toBe('danger');
    expect(toneOf('loan.close')).toBe('danger');
    expect(toneOf('customer.delete')).toBe('danger');
    expect(toneOf('customer.create')).toBe('success');
    expect(toneOf('device.approve')).toBe('success');
    expect(toneOf('customer.update')).toBe('info');
    expect(toneOf('rbac.override.set')).toBe('info');
  });
  it('record kinds have names in both languages and unknown ones are put into words', () => {
    for (const e of KNOWN_ENTITIES) expect(entityLabel(e, lookBn)).not.toBe(e);
    expect(entityLabel('feature_flag', lookBn)).toBe('ফিচার ফ্ল্যাগ');
    expect(entityLabel('stock_item', lookBn)).toBe('Stock item');
  });
});

describe('field names', () => {
  it('known fields use the translation; unknown camelCase fields become words', () => {
    expect(fieldLabel(['fatherName'], lookBn)).toBe('পিতার নাম');
    expect(fieldLabel(['fatherName'], lookEn)).toBe('Father\'s name');
    expect(fieldLabel(['someNewFlag'], lookBn)).toBe('Some new flag');
    expect(humanizeKey('created_at')).toBe('Created at');
    expect(humanizeKey('nidLast4')).toBe('Nid last4');
  });
  it('parents come first and permission keys read in words', () => {
    expect(fieldLabel(['guarantor', 'name'], lookEn)).toBe('Guarantor › Name');
    expect(fieldLabel(['mf.customer.edit'], lookEn)).toBe('Edit members');
    expect(fieldLabel(['mf.something.new'], lookEn)).toBe('Something new');
  });
});

describe('values in words', () => {
  it('booleans, taka, dates, statuses and roles', () => {
    expect(formatValue('active', true, lookBn)).toBe('হ্যাঁ');
    expect(formatValue('active', false, lookEn)).toBe('No');
    expect(formatValue('amountPoisha', 150000, lookEn)).toBe('৳1,500');
    expect(formatValue('outstandingPoisha', 3250000, lookEn)).toBe('৳32,500');
    expect(formatValue('takenOn', '2026-12-01', lookEn)).toMatch(/1 Dec 2026/);
    expect(formatValue('status', 'paid_off', lookBn)).toBe('পরিশোধিত');
    expect(formatValue('status', 'brand_new_state', lookBn)).toBe('Brand new state');
    expect(formatValue('role', 'mf_field_staff', lookBn)).toBe('মাঠকর্মী');
    expect(formatValue('mf.loan.adjust', 'deny', lookBn)).toBe('অনুমতি নেই');
    expect(formatValue('weeklyOffDays', ['fri', 'sat'], lookEn)).toBe('Fri; Sat');
    expect(formatValue('name', null, lookEn)).toBe('—');
    expect(formatValue('name', '', lookEn)).toBe('—');
  });
  it('never prints an id, a JSON object or a secret', () => {
    expect(formatValue('x', '66a10001b7c9e0d1f2a31234', lookEn)).toBe('—');
    expect(formatValue('x', '0190a6f2-7b1e-7c3a-9d52-1a2b3c4d5e6f', lookEn)).toBe('—');
    expect(formatValue('guarantor', { name: 'রহিম', branchId: '66a10001b7c9e0d1f2a31234' }, lookBn)).toBe('নাম: রহিম');
    expect(formatValue('passwordHash', 'abc', lookEn)).toBe('••••••');
    expect(formatValue('items', [{ name: 'A', id: 'x' }], lookEn)).not.toMatch(/[{"]/);
  });
});

describe('masking: a NID or phone number never shows in full', () => {
  it('phone: first three and last four digits', () => {
    expect(maskPhone('01712345678')).toBe('017****5678');
    expect(maskPhone('+8801712345678')).toBe('017****5678');
    expect(maskPhone('8801898765432')).toBe('018****5432');
  });
  it('NID: the last four digits only', () => {
    expect(maskNid('1990123456789')).toBe('****6789');
    expect(maskNid('8512345678')).toBe('****5678');
  });
  it('by field name and by what the text looks like', () => {
    expect(formatValue('nid', '1990123456789', lookEn)).toBe('****6789');
    expect(formatValue('nidNumber', 1990123456789, lookEn)).toBe('****6789');
    expect(formatValue('phone', '+8801712345678', lookEn)).toBe('017****5678');
    expect(formatValue('guarantorPhone', '01712345678', lookEn)).toBe('017****5678');
    expect(formatValue('note', 'ডাকুন 01712345678 নম্বরে', lookEn)).toBe('ডাকুন 017****5678 নম্বরে');
    expect(formatValue('note', 'NID 1990123456789', lookEn)).toBe('NID ****6789');
    expect(maskText('আমার নম্বর +8801898765432, NID 8512345678')).toBe('আমার নম্বর 018****5432, NID ****5678');
  });
  it('the raw view and the CSV are masked too', () => {
    const raw = JSON.stringify(sanitizeDeep({ before: { nid: '1990123456789', contacts: [{ phone: '01712345678' }] }, after: { note: 'call 01898765432', passwordHash: 'x' } }));
    expect(raw).not.toMatch(/1990123456789|01712345678|01898765432/);
    expect(raw).toContain('****6789');
    expect(raw).toContain('017****5678');
    const sum = changeSummary({ before: { nid: '1990123456789', phone: '01712345678' }, after: { nid: '1990987654321', phone: '+8801898765432' } }, lookEn);
    expect(sum).toBe('NID number: ****6789 → ****4321; Phone: 017****5678 → 018****5432');
    expect(sum).not.toMatch(/\d{9,}/);
  });
  it('a reason or a record name with a number in it is masked', () => {
    expect(maskText('কথা হয়েছে 01712345678 নম্বরে')).not.toContain('01712345678');
  });
});

describe('ids are hidden', () => {
  it('knows a Mongo id, a UUID and an opaque token', () => {
    expect(isIdLike('66a10001b7c9e0d1f2a31234')).toBe(true);
    expect(isIdLike('0190a6f2-7b1e-7c3a-9d52-1a2b3c4d5e6f')).toBe(true);
    expect(isIdLike('Rahim Mia')).toBe(false);
    expect(isIdLike('FS-001')).toBe(false);
  });
  it('the change table leaves out id fields and id values, flattens nested fields, and puts changes first', () => {
    const rows = changeRows(
      { name: 'A', village: 'X', branchId: '66a10001b7c9e0d1f2a31234', guarantor: { name: 'G', userId: 'u1' }, version: 3 },
      { name: 'B', village: 'X', branchId: '66a10001b7c9e0d1f2a39999', guarantor: { name: 'H', userId: 'u2' }, version: 4, extra: 'new' },
    );
    expect(rows.map((r) => `${r.path.join('.')}:${r.kind}`)).toEqual(['name:changed', 'guarantor.name:changed', 'extra:added', 'village:same']);
  });
  it('a create has only "after" and a delete only "before"', () => {
    expect(changeRows(undefined, { a: 'x' }).map((r) => r.kind)).toEqual(['added']);
    expect(changeRows({ a: 'x' }, {}).map((r) => r.kind)).toEqual(['removed']);
    expect(changeRows({}, {})).toEqual([]);
  });
});

describe('people, links and the CSV', () => {
  it('the actor is a name, never an id', () => {
    expect(actorName({ id: 'u1', name: { bn: 'শাহীন আলম', en: 'Shahin Alam' } }, 'bn')).toBe('শাহীন আলম');
    expect(actorName({ id: 'u1', name: { bn: 'শাহীন আলম', en: 'Shahin Alam' } }, 'en')).toBe('Shahin Alam');
    expect(actorName({ id: 'u1', name: 'Plain' }, 'bn')).toBe('Plain');
    expect(actorName({ id: '66a10001b7c9e0d1f2a31234' }, 'bn')).toBe('');
    expect(actorName(undefined, 'bn')).toBe('');
  });
  it('only a member and a loan have a page', () => {
    expect(entityHref('customer', 'c-6')).toBe('/mf/customers/view/?id=c-6');
    expect(entityHref('loan', 'l-c-6')).toBe('/mf/loans/view/?id=l-c-6');
    expect(entityHref('user', 'u-1')).toBeNull();
    expect(entityHref('customer', undefined)).toBeNull();
  });
  it('CSV cells are quoted and a leading formula character is defused', () => {
    expect(csvCell('a,b')).toBe('"a,b"');
    expect(csvCell('say "hi"')).toBe('"say ""hi"""');
    expect(csvCell('=SUM(A1)')).toBe('\'=SUM(A1)');
    expect(toCsv([['a', 'b'], ['1', '2']])).toBe('﻿a,b\r\n1,2\r\n');
  });
  it('both languages have the same audit keys', () => {
    const keys = (o: unknown, p = ''): string[] => (o && typeof o === 'object' ? Object.entries(o).flatMap(([k, v]) => keys(v, p ? `${p}.${k}` : k)) : [p]);
    expect(keys((bn as { audit: unknown }).audit).sort()).toEqual(keys((en as { audit: unknown }).audit).sort());
  });
});
