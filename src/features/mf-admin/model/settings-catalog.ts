/**
 * Typed form model of the Microfinance settings (FR-MF-160). The server (field-api `microfinance/catalog.ts`) owns the
 * keys, types and defaults but does not publish labels, units or limits, so this file mirrors the catalog and adds how each
 * setting is edited. The server stays the authority: it validates every PATCH, this only gives the admin early, plain
 * messages. A key the server sends that is not listed here is still shown (read only) so nothing is hidden.
 */
export const DAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'] as const;
export const ROLES = ['mf_super_admin', 'mf_area_manager', 'mf_branch_manager', 'mf_field_staff', 'mf_viewer'] as const;

export type Unit = 'min' | 'm' | 'days' | 'months' | 'sec';
export type Kind =
  | { kind: 'text'; max?: number; optional?: boolean }
  /** loan number pattern: must contain a `{SEQ…}` token */
  | { kind: 'pattern' }
  | { kind: 'prefix' }
  | { kind: 'time' }
  | { kind: 'timeRange' }
  | { kind: 'version' }
  | { kind: 'bool' }
  | { kind: 'enum'; options: readonly string[] }
  | { kind: 'int'; min: number; max: number; unit?: Unit }
  /** stored in poisha, edited in taka */
  | { kind: 'money' }
  /** a subset of fixed options, stored as a list in the options' order */
  | { kind: 'multi'; options: readonly string[]; minOne?: boolean }
  | { kind: 'shift' }
  | { kind: 'sampling' };

export type SettingDef = Kind & {
  /** the server key */
  key: string;
  /** the i18n id (`settings.f.<id>`): the key without `mf.` */
  id: string;
  group: GroupId;
  default: unknown;
  /** the server lets a branch have its own value */
  branch?: boolean;
};

export const GROUPS = ['org', 'customers', 'loans', 'collections', 'visits', 'promises', 'attendance', 'location', 'security', 'notifications', 'reports', 'app'] as const;
export type GroupId = (typeof GROUPS)[number];

/** The group is the key's prefix (`mf.attendance.*`); a few prefixes belong to a wider area. */
export function groupOf(key: string): GroupId {
  const seg = key.split('.')[1] ?? '';
  const alias: Record<string, GroupId> = { tracking: 'location', geofenceRadiusM: 'location', auth: 'security', devices: 'security', media: 'app' };
  const g = alias[seg] ?? seg;
  return (GROUPS as readonly string[]).includes(g) ? (g as GroupId) : 'app';
}

export const DEFAULT_SHIFT = { start: '09:00', end: '17:00', weeklyOff: ['fri'], lateGraceMin: 15, breakLimitMin: 60 };
export const DEFAULT_SAMPLING = { fastSec: 15, slowSec: 45, stillSec: 180, distanceFilterM: 25, maxAccuracyM: 50 };
export const SHIFT_FIELDS = { lateGraceMin: { min: 0, max: 240 }, breakLimitMin: { min: 0, max: 480 } } as const;
export const SAMPLING_FIELDS = {
  fastSec: { min: 5, max: 600 },
  slowSec: { min: 5, max: 1800 },
  stillSec: { min: 30, max: 3600 },
  distanceFilterM: { min: 0, max: 500 },
  maxAccuracyM: { min: 5, max: 500 },
} as const;

const mk = (key: string, k: Kind, def: unknown, branch = false): SettingDef => ({ ...k, key, id: key.replace(/^mf\./, ''), group: groupOf(key), default: def, ...(branch ? { branch: true } : {}) });
const CHANNELS = ['cash', 'bkash', 'nagad', 'rocket', 'bank_transfer'] as const;
const OUTCOMES = ['paid', 'promised', 'not_home', 'refused', 'other'] as const;
const SELFIE = ['work_in', 'work_out', 'break_start', 'break_end'] as const;

/** In display order inside each group. Defaults mirror field-api `MF_SETTINGS`. */
export const SETTINGS: SettingDef[] = [
  mk('mf.org.nameBn', { kind: 'text', max: 120 }, 'আশার আলো সার্বিক গ্রাম উন্নয়ন সমবায় সমিতি লিঃ'),
  mk('mf.org.nameEn', { kind: 'text', max: 120 }, 'Ashar Alo Sarbik Gram Unnayan Samabay Samity Ltd.'),
  mk('mf.org.registrationNo', { kind: 'text', max: 60, optional: true }, ''),
  mk('mf.org.hotline', { kind: 'text', max: 30, optional: true }, ''),

  mk('mf.customers.staffVisibility', { kind: 'enum', options: ['branch', 'assigned'] }, 'branch', true),
  mk('mf.customers.nidMask', { kind: 'bool' }, true),
  mk('mf.customers.nidRequired', { kind: 'bool' }, true),
  mk('mf.customers.samityRequired', { kind: 'bool' }, false),
  mk('mf.customers.photoEnabled', { kind: 'bool' }, false),
  mk('mf.customers.staffPinApproval', { kind: 'enum', options: ['when_missing', 'always'] }, 'when_missing', true),
  mk('mf.customers.pinMaxAccuracyM', { kind: 'int', min: 5, max: 500, unit: 'm' }, 30),

  mk('mf.loans.maxActivePerCustomer', { kind: 'int', min: 1, max: 10 }, 1),
  mk('mf.loans.skipHolidays', { kind: 'bool' }, false),
  mk('mf.loans.numberFormat', { kind: 'pattern' }, '{BRANCH}-{YY}-{SEQ5}'),
  mk('mf.loans.instalmentPlanEnabled', { kind: 'bool' }, true),
  mk('mf.loans.maturedGraceDays', { kind: 'int', min: 0, max: 365, unit: 'days' }, 0),

  mk('mf.collections.verification', { kind: 'bool' }, false),
  mk('mf.collections.methods', { kind: 'multi', options: CHANNELS, minOne: true }, [...CHANNELS]),
  mk('mf.collections.receiptPrefix', { kind: 'prefix' }, 'AA'),
  mk('mf.collections.overpayMode', { kind: 'enum', options: ['accept_flag', 'warn_block'] }, 'accept_flag'),
  mk('mf.collections.photoRequiredAbovePoisha', { kind: 'money' }, 0, true),
  mk('mf.collections.largeAmountWarnPoisha', { kind: 'money' }, 5000000, true),
  mk('mf.collections.staffVoidMinutes', { kind: 'int', min: 0, max: 1440, unit: 'min' }, 0),

  mk('mf.visits.outcomes', { kind: 'multi', options: OUTCOMES, minOne: true }, [...OUTCOMES]),

  mk('mf.promises.maxDaysAhead', { kind: 'int', min: 1, max: 365, unit: 'days' }, 60),
  mk('mf.promises.graceDays', { kind: 'int', min: 0, max: 30, unit: 'days' }, 0),
  mk('mf.promises.reminderTime', { kind: 'time' }, '09:00'),

  mk('mf.attendance.defaultShift', { kind: 'shift' }, DEFAULT_SHIFT, true),
  mk('mf.attendance.selfieEvents', { kind: 'multi', options: SELFIE }, ['work_in', 'work_out']),
  mk('mf.attendance.autoCloseAfterMin', { kind: 'int', min: 0, max: 1440, unit: 'min' }, 180),
  mk('mf.attendance.workInGeofenceM', { kind: 'int', min: 0, max: 5000, unit: 'm' }, 0, true),

  mk('mf.geofenceRadiusM', { kind: 'int', min: 50, max: 5000, unit: 'm' }, 300),
  mk('mf.location.sampling', { kind: 'sampling' }, DEFAULT_SAMPLING),
  mk('mf.location.trackDuringBreak', { kind: 'bool' }, false),
  mk('mf.location.retentionDays', { kind: 'int', min: 7, max: 3650, unit: 'days' }, 90),
  mk('mf.tracking.requireLocationForActions', { kind: 'bool' }, true),
  mk('mf.tracking.gpsOffAlertMin', { kind: 'int', min: 1, max: 240, unit: 'min' }, 5),
  mk('mf.tracking.silentAlertMin', { kind: 'int', min: 1, max: 240, unit: 'min' }, 15),

  mk('mf.auth.linkableRoles', { kind: 'multi', options: ROLES }, ['mf_super_admin', 'mf_area_manager', 'mf_viewer']),
  mk('mf.devices.multiDeviceRoles', { kind: 'multi', options: ROLES }, ['mf_super_admin']),

  mk('mf.notifications.quietHours', { kind: 'timeRange' }, '21:00-08:00'),

  mk('mf.reports.leaderboardVisibleToStaff', { kind: 'bool' }, false, true),

  mk('mf.app.minVersion', { kind: 'version' }, '0.1.0'),
  mk('mf.app.flagSecureMoneyScreens', { kind: 'bool' }, true),
  mk('mf.media.retentionMonths', { kind: 'int', min: 1, max: 120, unit: 'months' }, 12),
];

const BY_KEY = new Map(SETTINGS.map((s) => [s.key, s]));
export const defOf = (key: string) => BY_KEY.get(key);

// ---- form values -----------------------------------------------------------------------------------------------------
export interface ShiftForm { start: string; end: string; weeklyOff: string[]; lateGraceMin: string; breakLimitMin: string }
export type SamplingForm = Record<keyof typeof DEFAULT_SAMPLING, string>;
export type Form = string | boolean | string[] | { from: string; to: string } | ShiftForm | SamplingForm;

/** The value the server effectively uses: a JSON setting may hold only some parts, the rest comes from the default. */
export function effective(d: SettingDef, raw: unknown): unknown {
  if (raw === undefined || raw === null) return d.default;
  if (d.kind === 'shift' || d.kind === 'sampling') return { ...(d.default as object), ...(typeof raw === 'object' ? (raw as object) : {}) };
  return raw;
}

export const toTaka = (poisha: number) => String(Number((poisha / 100).toFixed(2)));
const num = (v: unknown) => String(v ?? '');

export function toForm(d: SettingDef, value: unknown): Form {
  const v = effective(d, value);
  switch (d.kind) {
    case 'bool': return v === true;
    case 'int': return num(v);
    case 'money': return toTaka(Number(v));
    case 'multi': return Array.isArray(v) ? (v as string[]) : [];
    case 'timeRange': {
      const [from = '', to = ''] = String(v).split('-');
      return { from, to };
    }
    case 'shift': {
      const s = v as Record<string, unknown>;
      return { start: String(s.start ?? ''), end: String(s.end ?? ''), weeklyOff: Array.isArray(s.weeklyOff) ? (s.weeklyOff as string[]) : [], lateGraceMin: num(s.lateGraceMin), breakLimitMin: num(s.breakLimitMin) };
    }
    case 'sampling': {
      const s = v as Record<string, unknown>;
      return Object.fromEntries(Object.keys(DEFAULT_SAMPLING).map((k) => [k, num(s[k])])) as SamplingForm;
    }
    default: return String(v ?? '');
  }
}

export interface Err { key: string; p?: Record<string, string | number> }
export type Errors = Record<string, Err>;
/** `''` is the setting as a whole, any other key names a part of a JSON setting (`start`, `fastSec` …). */
export interface Parsed { value?: unknown; errors: Errors }

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const wholeNumber = (s: string) => /^\d+$/.test(s.trim());
function intErr(s: string, min: number, max: number): Err | null {
  if (!s.trim()) return { key: 'required' };
  if (!wholeNumber(s)) return { key: 'whole' };
  const n = Number(s);
  return n < min || n > max ? { key: 'range', p: { min, max } } : null;
}
const hm = (s: string) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3));

/** Form value → what the server stores, or the inline messages (i18n keys under `settings.err.*`). */
export function parse(d: SettingDef, f: Form): Parsed {
  const errors: Errors = {};
  const fail = (key: string, p?: Err['p']): Parsed => ({ errors: { '': { key, p } } });
  switch (d.kind) {
    case 'bool': return { value: f === true, errors };
    case 'enum': return d.options.includes(String(f)) ? { value: String(f), errors } : fail('pick');
    case 'int': {
      const e = intErr(String(f), d.min, d.max);
      return e ? { errors: { '': e } } : { value: Number(f), errors };
    }
    case 'money': {
      const s = String(f).trim();
      if (!s) return fail('required');
      if (!/^\d+(\.\d{1,2})?$/.test(s)) return fail('money');
      return { value: Math.round(Number(s) * 100), errors };
    }
    case 'text': {
      const s = String(f).trim();
      if (!s && !d.optional) return fail('required');
      return d.max && s.length > d.max ? fail('long', { max: d.max }) : { value: s, errors };
    }
    case 'prefix': {
      const s = String(f).trim();
      if (!s) return fail('required');
      return /^[A-Za-z0-9-]{1,8}$/.test(s) ? { value: s, errors } : fail('prefix');
    }
    case 'pattern': {
      const s = String(f).trim();
      if (!s) return fail('required');
      return /\{SEQ\d?\}/.test(s) ? { value: s, errors } : fail('pattern');
    }
    case 'time': return TIME.test(String(f)) ? { value: String(f), errors } : fail('time');
    case 'version': return /^\d+\.\d+\.\d+$/.test(String(f).trim()) ? { value: String(f).trim(), errors } : fail('version');
    case 'multi': {
      const sel = f as string[];
      if (d.minOne && sel.length === 0) return fail('atLeastOne');
      const order = [...d.options, ...sel.filter((x) => !d.options.includes(x))];
      return { value: order.filter((o) => sel.includes(o)), errors };
    }
    case 'timeRange': {
      const r = f as { from: string; to: string };
      if (!TIME.test(r.from)) errors.from = { key: 'time' };
      if (!TIME.test(r.to)) errors.to = { key: 'time' };
      if (!errors.from && !errors.to && r.from === r.to) errors[''] = { key: 'sameTime' };
      return Object.keys(errors).length ? { errors } : { value: `${r.from}-${r.to}`, errors };
    }
    case 'shift': {
      const s = f as ShiftForm;
      if (!TIME.test(s.start)) errors.start = { key: 'time' };
      if (!TIME.test(s.end)) errors.end = { key: 'time' };
      if (!errors.start && !errors.end && hm(s.end) <= hm(s.start)) errors.end = { key: 'endAfterStart' };
      for (const k of ['lateGraceMin', 'breakLimitMin'] as const) {
        const e = intErr(s[k], SHIFT_FIELDS[k].min, SHIFT_FIELDS[k].max);
        if (e) errors[k] = e;
      }
      if (Object.keys(errors).length) return { errors };
      return { value: { start: s.start, end: s.end, weeklyOff: DAYS.filter((x) => s.weeklyOff.includes(x)), lateGraceMin: Number(s.lateGraceMin), breakLimitMin: Number(s.breakLimitMin) }, errors };
    }
    case 'sampling': {
      const s = f as SamplingForm;
      for (const k of Object.keys(SAMPLING_FIELDS) as (keyof typeof SAMPLING_FIELDS)[]) {
        const e = intErr(s[k], SAMPLING_FIELDS[k].min, SAMPLING_FIELDS[k].max);
        if (e) errors[k] = e;
      }
      if (!errors.fastSec && !errors.slowSec && Number(s.fastSec) > Number(s.slowSec)) errors.slowSec = { key: 'notBelow', p: { other: 'fastSec' } };
      if (!errors.slowSec && !errors.stillSec && Number(s.slowSec) > Number(s.stillSec)) errors.stillSec = { key: 'notBelow', p: { other: 'slowSec' } };
      if (Object.keys(errors).length) return { errors };
      return { value: Object.fromEntries(Object.keys(DEFAULT_SAMPLING).map((k) => [k, Number(s[k as keyof SamplingForm])])), errors };
    }
  }
}

/** Order-independent equality of two setting values (the server may keep JSON keys or list items in another order). */
export function same(d: SettingDef, a: unknown, b: unknown): boolean {
  const norm = (v: unknown): unknown => {
    const e = effective(d, v);
    if (Array.isArray(e)) return [...e].sort();
    if (e && typeof e === 'object') {
      const o = e as Record<string, unknown>;
      return Object.fromEntries(Object.keys(o).sort().map((k) => [k, Array.isArray(o[k]) ? [...(o[k] as string[])].sort() : o[k]]));
    }
    return e;
  };
  return JSON.stringify(norm(a)) === JSON.stringify(norm(b));
}

/** The text a search matches besides the label and help: the key and its group prefix. */
export const searchKey = (d: SettingDef) => d.key.toLowerCase();
