/**
 * Mock Ashar Alo admin data for the small admin pages (`/api/v1/mf/{devices,holidays,shifts,feature-flags,system/health}`):
 * devices of the field staff in every state, holidays on fixed dates (all branches and one branch), two shifts, the module
 * flags and a job list with one failed job. State sticks while the page is open. Fictional people only.
 */
import { http, HttpResponse } from 'msw';
import { BRANCHES } from './mf';

const BASE = '/api/v1/mf';
const problem = (status: number, code: string, title: string) => HttpResponse.json({ code, status, title }, { status });
const ago = (min: number) => new Date(Date.now() - min * 60_000).toISOString();

interface Dev { id: string; userId: string; status: 'pending' | 'approved' | 'unbound'; model?: string; os?: string; appVersion?: string; lastSeenAt?: string }
const DEVICES: Dev[] = [
  { id: 'dev-1', userId: 'u-fs-1', status: 'approved', model: 'Redmi 9A', os: 'Android 11', appVersion: '1.4.2', lastSeenAt: ago(12) },
  { id: 'dev-2', userId: 'u-fs-2', status: 'approved', model: 'Samsung Galaxy A12', os: 'Android 12', appVersion: '1.4.2', lastSeenAt: ago(95) },
  { id: 'dev-3', userId: 'u-fs-3', status: 'approved', model: 'Realme C11', os: 'Android 10', appVersion: '1.3.9', lastSeenAt: ago(60 * 30) },
  { id: 'dev-4', userId: 'u-fs-8', status: 'pending', model: 'Infinix Hot 10', os: 'Android 11', appVersion: '1.4.2', lastSeenAt: ago(5) },
  { id: 'dev-5', userId: 'u-fs-5', status: 'pending', model: 'Tecno Spark 7', os: 'Android 11', appVersion: '1.4.1', lastSeenAt: ago(240) },
  { id: 'dev-6', userId: 'u-fs-4', status: 'unbound', model: 'Walton Primo', os: 'Android 9', appVersion: '1.2.0', lastSeenAt: ago(60 * 24 * 20) },
];

const HOLIDAYS: { id: string; date: string; name: { bn: string; en?: string }; branchIds: string[] }[] = [
  { id: 'h-1', date: '2026-12-16', name: { bn: 'বিজয় দিবস', en: 'Victory Day' }, branchIds: [] as string[] },
  { id: 'h-2', date: '2026-12-25', name: { bn: 'বড়দিন', en: 'Christmas Day' }, branchIds: [] as string[] },
  { id: 'h-3', date: '2026-12-10', name: { bn: 'গলাচিপা শাখার বার্ষিক সভা', en: 'Galachipa annual meeting' }, branchIds: ['b1'] },
  { id: 'h-4', date: '2027-02-21', name: { bn: 'শহীদ দিবস ও আন্তর্জাতিক মাতৃভাষা দিবস', en: 'Language Martyrs Day' }, branchIds: [] as string[] },
  { id: 'h-5', date: '2027-03-26', name: { bn: 'স্বাধীনতা দিবস', en: 'Independence Day' }, branchIds: [] as string[] },
];
const SHIFTS: { id: string; name: { bn: string; en?: string }; startTime: string; endTime: string; graceMin: number; breakMin: number; active: boolean }[] = [
  { id: 's-1', name: { bn: 'নিয়মিত শিফট', en: 'Regular' }, startTime: '09:00', endTime: '17:00', graceMin: 15, breakMin: 60, active: true },
  { id: 's-2', name: { bn: 'সকালের শিফট', en: 'Morning' }, startTime: '08:00', endTime: '14:00', graceMin: 10, breakMin: 30, active: true },
];

const FLAGS: { key: string; enabled: boolean; branchId: null; updatedAt: string }[] = ['customers', 'collections', 'visits', 'promises', 'attendance', 'location', 'notifications', 'reports', 'inbox', 'cash']
  .map((k, i) => ({ key: `mf.module.${k}`, enabled: k !== 'cash', branchId: null, updatedAt: ago(60 * 24 * (i + 2)) }));

export const mfAdminSmallHandlers = [
  http.post(`${BASE}/branches`, async ({ request }) => {
    const b = (await request.json()) as { code: string; name: { bn: string; en?: string }; address?: string };
    if (!b.code || !b.name?.bn) return problem(422, 'VALIDATION_FAILED', 'code and name are required');
    if (BRANCHES.some((x) => x.code === b.code)) return problem(409, 'CONFLICT', 'Branch code already used');
    const n = { id: `b${BRANCHES.length + 1}`, code: b.code, name: b.name, address: b.address ?? '', phone: '', district: '', upazila: '', location: { lat: 22.2, lng: 90.4 }, weeklyOffDays: ['fri'], active: true, codeLocked: false, version: 1 };
    BRANCHES.push(n as (typeof BRANCHES)[number]);
    return HttpResponse.json(n, { status: 201 });
  }),
  http.patch(`${BASE}/branches/:id`, async ({ request, params }) => {
    const x = BRANCHES.find((c) => c.id === params.id);
    if (!x) return problem(404, 'NOT_FOUND', 'Branch not found');
    const b = (await request.json()) as Partial<{ code: string; name: { bn: string; en?: string }; address: string; active: boolean }>;
    if (b.code && x.codeLocked && b.code !== x.code) return problem(409, 'BUSINESS_RULE', 'Code is locked');
    Object.assign(x, { ...(b.code ? { code: b.code } : {}), ...(b.name ? { name: b.name } : {}), ...(b.address != null ? { address: b.address } : {}), ...(b.active != null ? { active: b.active } : {}), version: x.version + 1 });
    return HttpResponse.json(x);
  }),
  http.get(`${BASE}/devices`, ({ request }) => {
    const status = new URL(request.url).searchParams.get('status');
    return HttpResponse.json({ items: DEVICES.filter((d) => !status || d.status === status) });
  }),
  http.post(`${BASE}/devices/:id/:action`, ({ params }) => {
    const d = DEVICES.find((x) => x.id === params.id);
    if (!d) return problem(404, 'NOT_FOUND', 'Device not found');
    d.status = params.action === 'approve' ? 'approved' : 'unbound';
    return HttpResponse.json(d);
  }),
  http.get(`${BASE}/holidays`, () => HttpResponse.json({ items: HOLIDAYS })),
  http.post(`${BASE}/holidays`, async ({ request }) => {
    const b = (await request.json()) as { date: string; name: { bn: string; en?: string }; branchIds?: string[] };
    if (!/^\d{4}-\d{2}-\d{2}$/.test(b.date ?? '') || !b.name?.bn?.trim()) return problem(422, 'VALIDATION_FAILED', 'date and name are required');
    const h = { id: `h-${HOLIDAYS.length + 1}-${Date.now() % 1000}`, date: b.date, name: b.name, branchIds: b.branchIds ?? [] };
    HOLIDAYS.push(h);
    return HttpResponse.json(h, { status: 201 });
  }),
  http.delete(`${BASE}/holidays/:id`, ({ params }) => {
    const i = HOLIDAYS.findIndex((x) => x.id === params.id);
    if (i < 0) return problem(404, 'NOT_FOUND', 'Holiday not found');
    HOLIDAYS.splice(i, 1);
    return new HttpResponse(null, { status: 204 });
  }),
  http.get(`${BASE}/shifts`, () => HttpResponse.json({ items: SHIFTS })),
  http.post(`${BASE}/shifts`, async ({ request }) => {
    const b = (await request.json()) as { name?: { bn: string; en?: string }; startTime?: string; endTime?: string; graceMin?: number; breakMin?: number };
    const s = { id: `s-${SHIFTS.length + 1}`, name: b.name ?? { bn: 'শিফট' }, startTime: b.startTime ?? '09:00', endTime: b.endTime ?? '17:00', graceMin: b.graceMin ?? 15, breakMin: b.breakMin ?? 60, active: true };
    SHIFTS.push(s);
    return HttpResponse.json(s, { status: 201 });
  }),
  http.get(`${BASE}/feature-flags`, () => HttpResponse.json({ items: FLAGS })),
  http.put(`${BASE}/feature-flags/:key`, async ({ request, params }) => {
    const b = (await request.json()) as { enabled: boolean; reason?: string };
    if ((b.reason ?? '').trim().length < 3) return problem(422, 'VALIDATION_FAILED', 'reason: at least 3 characters');
    const f = FLAGS.find((x) => x.key === params.key);
    if (!f) return problem(404, 'NOT_FOUND', 'Flag not found');
    f.enabled = b.enabled;
    f.updatedAt = new Date().toISOString();
    return HttpResponse.json(f);
  }),
  http.get(`${BASE}/system/health`, () =>
    HttpResponse.json({
      db: 'ok',
      changefeedSeq: 48213,
      counts: { users: 13, branches: 3, customers: 72, loans: 80 },
      jobs: [
        { name: 'loan-overdue-recalc', lastRunAt: ago(180), ok: true },
        { name: 'attendance-auto-close', lastRunAt: ago(60 * 14), ok: true },
        { name: 'notice-expiry', lastRunAt: ago(60 * 6), ok: true },
        { name: 'changefeed-compact', lastRunAt: ago(60 * 20), ok: true },
        { name: 'media-orphan-sweep', lastRunAt: ago(60 * 30), ok: false },
      ],
    }),
  ),
];
