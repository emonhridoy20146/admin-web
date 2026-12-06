/**
 * Mock Ashar Alo attendance (`/api/v1/mf/attendance/*`, `/mf/media/:id/url`): several field staff, a month of days with every
 * status, punches with a place and a photo, flags (fake GPS, closed by the system, added by the office), corrections and
 * overrides that stick while the page is open. The day is derived from the punches the way field-api's `dayOf` does
 * (09:00 start, 15 minutes grace, Friday off, 60 minutes of break allowed). Fictional people only.
 */
import { http, HttpResponse } from 'msw';

const BASE = '/api/v1/mf';
const dhakaToday = () => new Date(Date.now() + 6 * 3600_000).toISOString().slice(0, 10);
const at = (date: string, hhmm: string) => new Date(`${date}T${hhmm}:00+06:00`).toISOString();
const dhakaMin = (iso: string) => Math.floor(((Date.parse(iso) + 6 * 3600_000) % 86400_000) / 60_000);
const hm = (s: string) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3, 5));
const problem = (status: number, code: string, title: string) => HttpResponse.json({ code, status, title }, { status });
/** Test hook: a reason holding "[fail]" is refused for everyone, "[fail:u-fs-2]" only for that person (a 503, so the page's failure path can be tried). */
const forcedFailure = (reason: string | undefined, userId: string) => {
  const m = /\[fail(?::([\w-]+))?\]/.exec(reason ?? '');
  return m && (!m[1] || m[1] === userId) ? problem(503, 'UNAVAILABLE', 'Service unavailable') : null;
};

interface Ev { id: string; userId: string; type: string; at: string; flags: string[]; photoMediaId?: string; geo?: { lat: number; lng: number; accuracyM: number; mock: boolean; at: string }; reason?: string }
interface Over { status: string; reason: string; by: string; at: string }
type Scenario = 'normal' | 'late' | 'late_mock' | 'late_big' | 'break' | 'working' | 'absent' | 'leave' | 'none' | 'auto' | 'half';
interface MockUser { id: string; role: string; branchIds: string[]; active?: boolean }
interface MockBranch { id: string; location: { lat: number; lng: number } }

export function mfAttendanceHandlers(users: MockUser[], branches: MockBranch[]) {
  const staff = users.filter((u) => u.role === 'mf_field_staff' && u.active !== false);
  const extra = new Map<string, Ev[]>();
  const overrides = new Map<string, Over>();
  let seq = 0;

  const scenarioOf = (i: number, date: string): Scenario => {
    const today = dhakaToday();
    if (date > today) return 'none';
    if (date === today) return (['working', 'break', 'none', 'leave', 'late_mock', 'late_big', 'normal', 'absent', 'late'] as const)[i % 9]!;
    const n = Number(date.slice(8));
    const r = (i * 7 + n * 13 + Number(date.slice(5, 7))) % 23;
    if (r === 0) return 'absent';
    if (r === 1 || (i === 3 && n >= 8 && n <= 10)) return 'leave';
    if (r === 2 || r === 3) return 'late';
    if (r === 4) return 'late_big';
    if (r === 5) return 'late_mock';
    if (r === 6) return 'auto';
    if (r === 7) return 'half';
    return 'normal';
  };

  const baseEvents = (u: MockUser, i: number, date: string): Ev[] => {
    const sc = scenarioOf(i, date);
    if (sc === 'absent' || sc === 'leave' || sc === 'none' || sc === 'half') return sc === 'half' ? punchSet(u, i, date, '09:05', '13:00', '13:40', '17:05', []) : [];
    const jit = ((i * 5 + Number(date.slice(8))) % 9) + 1;
    const start = sc === 'late' ? `09:${String(25 + jit).padStart(2, '0')}` : sc === 'late_big' ? '11:20' : sc === 'late_mock' ? '09:48' : `08:${String(40 + jit * 2).padStart(2, '0')}`;
    if (sc === 'working') return punchSet(u, i, date, '08:52', null, null, null, []);
    if (sc === 'break') return punchSet(u, i, date, '09:21', '13:05', null, null, []);
    if (sc === 'auto') {
      const evs = punchSet(u, i, date, start, '13:00', '13:50', null, []);
      evs.push({ id: `ev-${u.id}-${date}-work_out`, userId: u.id, type: 'work_out', at: at(date, '17:00'), flags: ['auto_closed'] });
      return evs;
    }
    return punchSet(u, i, date, start, '13:00', '13:45', '17:10', sc === 'late_mock' ? ['mock_location'] : []);
  };

  const punchSet = (u: MockUser, i: number, date: string, inT: string, bs: string | null, be: string | null, out: string | null, flags: string[]): Ev[] => {
    const b = branches.find((x) => x.id === u.branchIds[0]) ?? branches[0]!;
    const mk = (type: string, t: string, k: number): Ev => {
      const mock = flags.includes('mock_location') && type === 'work_in';
      return {
        id: `ev-${u.id}-${date}-${type}`, userId: u.id, type, at: at(date, t), flags: mock ? ['mock_location'] : [],
        photoMediaId: type === 'work_in' || type === 'work_out' ? `selfie-${u.id}-${date}-${type}` : undefined,
        geo: i % 7 === 6 && type === 'break_start' ? undefined : { lat: b.location.lat + 0.004 * Math.sin(i + k) + k * 0.0009, lng: b.location.lng + 0.004 * Math.cos(i + k) + k * 0.0011, accuracyM: 6 + ((i + k) % 5) * 7, mock, at: at(date, t) },
      };
    };
    const out2: Ev[] = [mk('work_in', inT, 0)];
    if (bs) out2.push(mk('break_start', bs, 1));
    if (be) out2.push(mk('break_end', be, 2));
    if (out) out2.push(mk('work_out', out, 3));
    return out2;
  };

  const dayOf = (u: MockUser, i: number, date: string) => {
    const key = `${u.id}:${date}`;
    const events = [...baseEvents(u, i, date), ...(extra.get(key) ?? [])].sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
    const override = overrides.get(key);
    const sc = scenarioOf(i, date);
    const weekday = new Date(`${date}T00:00:00Z`).getUTCDay();
    const firstIn = events.find((e) => e.type === 'work_in');
    const breaks: { from: string; to?: string; minutes: number }[] = [];
    for (const e of events) {
      if (e.type === 'break_start') breaks.push({ from: e.at, minutes: 0 });
      if (e.type === 'break_end' && breaks.length && !breaks.at(-1)!.to) { const b = breaks.at(-1)!; b.to = e.at; b.minutes = Math.round((Date.parse(e.at) - Date.parse(b.from)) / 60_000); }
    }
    const breakMin = breaks.reduce((s, b) => s + b.minutes, 0);
    let status: string;
    let lateMin = 0;
    if (override) status = override.status;
    else if (firstIn) { lateMin = Math.max(0, dhakaMin(firstIn.at) - (hm('09:00') + 15)); status = lateMin > 0 ? 'late' : 'present'; }
    else if (sc === 'leave') status = 'leave';
    else if (weekday === 5) status = 'off';
    else if (date < dhakaToday() || sc === 'absent') status = 'absent';
    else status = 'not_started';
    if (sc === 'half' && !override && firstIn) status = 'half_day';
    if (sc === 'absent' && date === dhakaToday() && !override && !firstIn) status = 'absent';
    if (!firstIn && weekday === 5 && !override && sc !== 'leave') status = 'off';
    return {
      userId: u.id, date, status, late: lateMin > 0, lateMin, breaks, breakMin, overBreakMin: Math.max(0, breakMin - 60),
      events: events.map(({ reason: _r, ...e }) => e),
      ...(override ? { override } : {}),
    };
  };

  const scoped = (q: URLSearchParams) => staff.filter((u) => (!q.get('userId') || u.id === q.get('userId')) && (!q.get('branchId') || u.branchIds.includes(q.get('branchId')!)));

  return [
    http.get(`${BASE}/attendance/days`, ({ request }) => {
      const q = new URL(request.url).searchParams;
      const from = q.get('date') ?? q.get('from') ?? dhakaToday();
      const to = q.get('date') ?? q.get('to') ?? from;
      const items = [];
      for (const u of scoped(q)) {
        const i = staff.indexOf(u);
        for (let d = new Date(`${from}T00:00:00Z`); d.toISOString().slice(0, 10) <= to; d = new Date(d.getTime() + 86400_000)) items.push(dayOf(u, i, d.toISOString().slice(0, 10)));
      }
      return HttpResponse.json({ items: items.filter((x) => x.status !== 'not_started') });
    }),
    http.get(`${BASE}/attendance/events`, ({ request }) => {
      const q = new URL(request.url).searchParams;
      const u = staff.find((x) => x.id === q.get('userId'));
      return u ? HttpResponse.json({ items: dayOf(u, staff.indexOf(u), q.get('date') ?? dhakaToday()).events }) : problem(404, 'NOT_FOUND', 'Not found');
    }),
    http.post(`${BASE}/attendance/corrections`, async ({ request }) => {
      const b = (await request.json()) as { userId: string; date: string; type?: string; at?: string; reason?: string };
      const u = staff.find((x) => x.id === b.userId);
      if (!u) return problem(404, 'NOT_FOUND', 'Not found');
      const forced = forcedFailure(b.reason, u.id);
      if (forced) return forced;
      if ((b.reason ?? '').trim().length < 5) return HttpResponse.json({ code: 'VALIDATION_FAILED', status: 422, title: 'Invalid', fields: [{ path: 'reason', message: 'at least 5 characters' }] }, { status: 422 });
      if (b.at && Date.parse(b.at) > Date.now()) return HttpResponse.json({ code: 'VALIDATION_FAILED', status: 422, title: 'A punch cannot be in the future', fields: [{ path: 'at', message: 'in the future' }] }, { status: 422 });
      const e: Ev = { id: `ev-corr-${++seq}`, userId: u.id, type: b.type ?? 'work_in', at: b.at ?? at(b.date, '09:00'), flags: ['corrected'], reason: b.reason };
      const key = `${u.id}:${b.date}`;
      extra.set(key, [...(extra.get(key) ?? []), e]);
      return HttpResponse.json(e, { status: 201 });
    }),
    http.put(`${BASE}/attendance/days/:userId/:date/override`, async ({ request, params }) => {
      const b = (await request.json()) as { status: string; reason: string };
      const u = staff.find((x) => x.id === params.userId);
      if (!u) return problem(404, 'NOT_FOUND', 'Not found');
      const forced = forcedFailure(b.reason, u.id);
      if (forced) return forced;
      if ((b.reason ?? '').trim().length < 5) return HttpResponse.json({ code: 'VALIDATION_FAILED', status: 422, title: 'Invalid', fields: [{ path: 'reason', message: 'at least 5 characters' }] }, { status: 422 });
      overrides.set(`${u.id}:${params.date}`, { status: b.status, reason: b.reason.trim(), by: 'u-sa', at: new Date().toISOString() });
      return HttpResponse.json(dayOf(u, staff.indexOf(u), String(params.date)));
    }),
    http.get(`${BASE}/media/:id/url`, ({ params }) => {
      const hue = [...String(params.id)].reduce((s, ch) => (s + ch.charCodeAt(0)) % 360, 0);
      const face = `<svg xmlns="http://www.w3.org/2000/svg" width="720" height="960"><rect width="720" height="960" fill="hsl(${hue} 28% 80%)"/><circle cx="360" cy="380" r="150" fill="hsl(${hue} 30% 55%)"/><path d="M110 960c0-200 110-330 250-330s250 130 250 330Z" fill="hsl(${hue} 32% 40%)"/></svg>`;
      return HttpResponse.json({ url: `data:image/svg+xml;utf8,${encodeURIComponent(face)}`, expiresAt: new Date(Date.now() + 300_000).toISOString() });
    }),
  ];
}
