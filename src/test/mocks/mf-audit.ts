/**
 * Mock Ashar Alo audit log (`GET /api/v1/mf/audit`): ~40 entries of every kind the owner reads — a member's details and NID
 * changed, a loan made or closed, a collection voided, a staff member deactivated, a setting, a feature flag and a permission
 * exception changed, a phone approved, an unknown action. Actors carry a name, role and staff code; record ids look like Mongo
 * ids (24 hex) so a page that prints one is caught. Fictional people, phones and NIDs only. Filters, cursor paging and the
 * Asia/Dhaka `from`/`to` days work like field-api's.
 */
import { http, HttpResponse } from 'msw';
import { CUSTOMERS, USERS } from './mf';

const BASE = '/api/v1/mf';
declare global {
  interface Window {
    /** e2e: answer the audit list with a server error until it is set back to false */
    __FOS_MOCK_AUDIT_FAIL?: boolean;
    /** a test sets it (before the page loads) to get the awkward rows first in the list */
    __FOS_MOCK_AUDIT_AWKWARD?: boolean;
  }
}
const hex = (n: number) => `66a1${n.toString(16).padStart(4, '0')}b7c9e0d1f2a3${(n * 7919).toString(16).padStart(4, '0').slice(-4)}`.slice(0, 24).padEnd(24, 'a');
const dhakaDay = (iso: string) => new Date(Date.parse(iso) + 6 * 3600_000).toISOString().slice(0, 10);

type Rec = Record<string, unknown>;
interface Row { id: string; at: string; actor?: { id: string; name: { bn: string; en: string }; role: string; employeeCode: string }; action: string; entity: string; entityName?: string; entityId?: string; before?: Rec; after?: Rec; reason?: string; ip?: string }

const who = (id: string) => USERS.find((u) => u.id === id)!;
const actorOf = (id: string) => { const u = who(id); return { id: u.id, name: u.name, role: u.role, employeeCode: u.employeeCode }; };
const cust = (i: number) => CUSTOMERS[i]!;

interface Tpl { actor: string; action: string; entity: string; name?: string; id?: string; before?: Rec; after?: Rec; reason?: string }
const c6 = cust(5);
const c11 = cust(10);
const c20 = cust(19);
const TEMPLATES: Tpl[] = [
  { actor: 'u-bm1', action: 'customer.update', entity: 'customer', name: c6.name.bn, id: c6.id, before: { fatherName: 'আব্দুল করিম', village: 'চরকাজল', note: 'বাড়ি বাজারের পাশে', branchId: hex(1) }, after: { fatherName: 'আব্দুল জব্বার', village: 'বাউফল', note: 'বাড়ি বাজারের পাশে', branchId: hex(1) }, reason: 'পিতার নাম ভুল ছিল, NID কার্ড দেখে সংশোধন' },
  { actor: 'u-am', action: 'customer.rename', entity: 'customer', name: c11.name.bn, id: c11.id, before: { name: 'রহিম মিঞা' }, after: { name: c11.name.bn }, reason: 'বানান সংশোধন' },
  { actor: 'u-bm1', action: 'customer.nid.update', entity: 'customer', name: c6.name.bn, id: c6.id, before: { nid: '1990123456789', nidLast4: '6789' }, after: { nid: '1990987654321', nidLast4: '4321' }, reason: 'NID নম্বর ভুল লেখা হয়েছিল' },
  { actor: 'u-am', action: 'customer.phone.edited', entity: 'customer', name: c20.name.bn, id: c20.id, before: { phone: '+8801712345678' }, after: { phone: '01898765432' } },
  { actor: 'u-bm1', action: 'loan.create', entity: 'loan', name: `LN-${c11.code}`, id: `l-${c11.id}`, after: { principalPoisha: 5000000, instalmentAmountPoisha: 250000, frequency: 'weekly', takenOn: '2026-12-01', status: 'active', customerId: hex(2), branchId: hex(1) } },
  { actor: 'u-am', action: 'loan.adjust', entity: 'loan', name: `LN-${c6.code}`, id: `l-${c6.id}`, before: { outstandingPoisha: 3250000, adjustmentsPoisha: 0 }, after: { outstandingPoisha: 3000000, adjustmentsPoisha: -250000 }, reason: 'মাফ করা হয়েছে (বন্যায় ক্ষতি)' },
  { actor: 'u-sa', action: 'loan.close', entity: 'loan', name: `LN-${c20.code}`, id: `l-${c20.id}`, before: { status: 'active', outstandingPoisha: 0 }, after: { status: 'closed', outstandingPoisha: 0 }, reason: 'সম্পূর্ণ পরিশোধ' },
  { actor: 'u-bm1', action: 'collection.void', entity: 'collection', name: `GLC-20261203-0007 · ${c11.name.bn}`, id: hex(11), before: { status: 'applied', amountPoisha: 150000, method: 'cash' }, after: { status: 'voided' }, reason: 'ভুল সদস্যের নামে আদায় ঢুকেছিল' },
  { actor: 'u-sa', action: 'user.deactivate', entity: 'user', name: who('u-fs-3').name.bn, id: hex(12), before: { active: true }, after: { active: false }, reason: 'চাকরি ছেড়েছেন' },
  { actor: 'u-sa', action: 'user.update', entity: 'user', name: who('u-fs-2').name.bn, id: hex(13), before: { role: 'mf_field_staff', employeeCode: 'FS-002' }, after: { role: 'mf_branch_manager', employeeCode: 'BM-002' }, reason: 'পদোন্নতি' },
  { actor: 'u-sa', action: 'user.create', entity: 'user', name: 'নাসির উদ্দিন', id: hex(14), after: { role: 'mf_field_staff', employeeCode: 'FS-010', phone: '+8801700000310', active: true, branchIds: [hex(1)] } },
  { actor: 'u-sa', action: 'settings.update', entity: 'settings', name: 'কিস্তি ঝুঁকির দিন', id: 'collection.riskDays', before: { value: 15 }, after: { value: 30 }, reason: 'মালিকের সিদ্ধান্ত' },
  { actor: 'u-sa', action: 'rbac.override.set', entity: 'permission', name: who('u-bm1').name.bn, id: hex(15), before: { 'mf.customer.edit': 'inherit', 'mf.loan.adjust': 'allow' }, after: { 'mf.customer.edit': 'allow', 'mf.loan.adjust': 'deny' }, reason: 'অস্থায়ী অনুমতি, এক সপ্তাহের জন্য' },
  { actor: 'u-sa', action: 'flag.set', entity: 'feature_flag', name: 'রিপোর্ট মডিউল', id: 'mf.module.reports', before: { defaultEnabled: false }, after: { defaultEnabled: true }, reason: 'পরীক্ষা শেষ' },
  { actor: 'u-sa', action: 'device.approve', entity: 'device', name: 'Samsung Galaxy A14', id: hex(16), before: { status: 'pending' }, after: { status: 'active' } },
  { actor: 'u-am', action: 'attendance.correct', entity: 'attendance_day', name: `${who('u-fs-1').name.bn} · ২ ডিসেম্বর`, id: hex(17), before: { status: 'absent' }, after: { status: 'present', firstIn: '2026-12-02T03:10:00.000Z' }, reason: 'ফোন নষ্ট ছিল, ম্যানেজার নিশ্চিত করেছেন' },
  { actor: 'u-sa', action: 'notice.sent', entity: 'notice', name: 'আজ বিকেলে জরুরি সভা', id: hex(18), after: { priority: 'urgent', requireAck: true } },
  { actor: 'u-am', action: 'branch.update', entity: 'branch', name: 'দুমকি শাখা', id: hex(19), before: { phone: '+8801700000202', address: 'দুমকি বাজার' }, after: { phone: '+8801700000299', address: 'দুমকি বাজার, নতুন ভবন' } },
  { actor: 'u-bm1', action: 'customer.create', entity: 'customer', name: c20.name.bn, id: c20.id, after: { name: c20.name.bn, fatherName: 'আব্দুল মান্নান', nid: '8512345678', phone: '01712345678', village: 'গলাচিপা সদর', status: 'active', branchId: hex(1) } },
  { actor: 'u-am', action: 'customer.location.set', entity: 'customer', name: c11.name.bn, id: c11.id, before: {}, after: { lat: 22.16012, lng: 90.42517 } },
  { actor: 'u-sa', action: 'customer.delete', entity: 'customer', name: 'মোহাম্মদ আলী', id: hex(21), before: { name: 'মোহাম্মদ আলী', status: 'active', nid: '1234567890' }, reason: 'একই সদস্য দুবার তৈরি হয়েছিল' },
  { actor: 'u-sa', action: 'loan.restructure', entity: 'loan', name: `LN-${c11.code}`, id: `l-${c11.id}`, before: { frequency: 'weekly' }, after: { frequency: 'monthly' } },
  { actor: 'u-sa', action: 'zz.frobnicate', entity: 'widget', id: hex(23), after: { someNewFlag: true, createdAt: '2026-12-04T05:00:00.000Z' } },
  { actor: 'u-am', action: 'collection.resolve', entity: 'collection', name: `DMK-20261204-0003 · ${cust(7).name.bn}`, id: hex(24), before: { status: 'conflict' }, after: { status: 'applied' }, reason: 'রসিদ মিলিয়ে দেখা হয়েছে, 01712345678 নম্বরে কথা হয়েছে' },
  { actor: 'u-sa', action: 'user.reset_password', entity: 'user', name: who('u-bm1').name.bn, id: hex(25), reason: 'পাসওয়ার্ড ভুলে গেছেন' },
  { actor: 'u-sa', action: 'auth.login', entity: 'session', id: hex(26) },
];

const ROWS: Row[] = Array.from({ length: 40 }, (_, i) => {
  const tpl = TEMPLATES[i % TEMPLATES.length]!;
  // the first ones are minutes old, the last ones days old, so the date filter has something to cut
  const minutes = 8 + i * 37 + Math.floor((i * i) / 3) * 21;
  const swap = i >= TEMPLATES.length; // the second round is by another office user and another member
  const a = swap ? (tpl.actor === 'u-sa' ? 'u-am' : tpl.actor === 'u-am' ? 'u-sa' : 'u-bm1') : tpl.actor;
  const c = swap && tpl.entity === 'customer' ? cust(30 + i) : null;
  return {
    id: `au-${String(i + 1).padStart(3, '0')}`,
    at: new Date(Date.now() - minutes * 60_000).toISOString(),
    actor: actorOf(a),
    action: tpl.action,
    entity: tpl.entity,
    entityName: c ? c.name.bn : tpl.name,
    entityId: c ? c.id : tpl.id,
    before: tpl.before,
    after: tpl.after,
    reason: tpl.reason,
    ip: '103.48.16.22',
  };
});

// What the real server sends for some rows (2026-12-06: the page failed to open on them): no record kind, no actor,
// `before`/`after` that are not objects, an action nobody has a sentence for. Newest, so the first page has them.
const AWKWARD = [
  { action: 'mf.auth.login', entity: undefined, actor: actorOf('u-sa'), before: undefined, after: undefined },
  { action: 'mf.system.sweep', entity: undefined, actor: null, before: ['a', 'b'], after: 'done' },
  { action: 'mf.promise.created', entity: 'promise', actor: actorOf('u-bm1'), before: null, after: { promisedDate: '2026-12-10', promisedAmountPoisha: 150000 } },
  { action: undefined, entity: undefined, actor: undefined, before: 42, after: undefined },
].map((r, i) => ({ id: hex(900 + i), at: new Date(Date.now() - (i + 1) * 20_000).toISOString(), ip: '103.48.16.22', ...r }));
const AWKWARD_ROWS = AWKWARD as unknown as Row[];

export const mfAuditHandlers = [
  http.get(`${BASE}/audit`, ({ request }) => {
    if (typeof window !== 'undefined' && window.__FOS_MOCK_AUDIT_FAIL) return HttpResponse.json({ code: 'INTERNAL', status: 500, title: 'Internal error' }, { status: 500 });
    const q = new URL(request.url).searchParams;
    const from = q.get('from');
    const to = q.get('to');
    let rows = (typeof window !== 'undefined' && window.__FOS_MOCK_AUDIT_AWKWARD ? [...AWKWARD_ROWS, ...ROWS] : ROWS).filter((r) => (!q.get('actorId') || r.actor?.id === q.get('actorId')) && (!q.get('action') || r.action === q.get('action')) && (!q.get('entity') || r.entity === q.get('entity')) && (!from || dhakaDay(r.at) >= from) && (!to || dhakaDay(r.at) <= to));
    rows = rows.slice().sort((a, b) => (a.at < b.at ? 1 : -1));
    const limit = Math.min(100, Number(q.get('limit') ?? 25) || 25);
    const offset = Number(q.get('cursor') ?? 0) || 0;
    return HttpResponse.json({ items: rows.slice(offset, offset + limit), nextCursor: offset + limit < rows.length ? String(offset + limit) : null });
  }),
];
