/**
 * Pure rules of the Ashar Alo audit page (owner complaint 2026-12-06: "who did it is not shown, Mongo ids, JSON"):
 * the action as a sentence, field names and values in words, ids hidden, NID and phone numbers masked (CLAUDE.md §2.15),
 * the CSV. No React, no network. Texts come from i18n through a `Lookup`, so the rules are testable without a DOM.
 */
import { formatDate, formatDateTime, formatMoney, formatNumber, getFormatPrefs, toBnDigits } from '@/shared/lib/format';

export type Rec = Record<string, unknown>;
/** `t(key, vars)` that answers `undefined` when the key has no text (never the key itself). */
export type Lookup = (key: string, vars?: Record<string, string | number>) => string | undefined;

/** The server's audit item, narrowed here until the generated schema carries `entityName`, `reason`, `ip` and the actor's role (contract 2026-12). */
export interface AuditActor {
  id?: string;
  name?: string | { bn?: string; en?: string } | null;
  role?: string | null;
  employeeCode?: string | null;
}
export interface MfAuditRow {
  id: string;
  at: string;
  actor?: AuditActor | null;
  action?: string | null;
  /** the server leaves it out of some rows (a sign-in, a system action) */
  entity?: string | null;
  entityName?: string | null;
  entityId?: string | null;
  before?: Rec | null;
  after?: Rec | null;
  reason?: string | null;
  ip?: string | null;
}

/** Actions that have a sentence of their own; the filter offers these. Any other action still reads as a sentence (see `describeAction`). */
export const KNOWN_ACTIONS = [
  'customer.create', 'customer.update', 'customer.rename', 'customer.nid.update', 'customer.phone.edited', 'customer.location.set', 'customer.delete',
  'loan.create', 'loan.update', 'loan.adjust', 'loan.close',
  'collection.void', 'collection.resolve',
  'user.create', 'user.update', 'user.deactivate', 'user.activate', 'user.reset_password',
  'rbac.override.set', 'rbac.override.branch', 'settings.update', 'flag.set',
  'branch.create', 'branch.update', 'device.approve', 'device.unbind',
  'attendance.correct', 'attendance.override', 'notice.sent', 'auth.login',
] as const;

/** Record kinds the filter offers; each has a name and an icon in the page. */
export const KNOWN_ENTITIES = ['customer', 'loan', 'collection', 'user', 'branch', 'settings', 'feature_flag', 'permission', 'device', 'attendance_day', 'notice', 'session'] as const;

const VERBS_DANGER = new Set(['delete', 'deleted', 'remove', 'removed', 'void', 'voided', 'deactivate', 'deactivated', 'close', 'closed', 'cancel', 'cancelled', 'canceled', 'reject', 'rejected', 'end', 'ended', 'revoke', 'unbind', 'purge', 'purged', 'withdrawn', 'cleared']);
const VERBS_SUCCESS = new Set(['create', 'created', 'add', 'added', 'approve', 'approved', 'activate', 'activated', 'restore', 'restored', 'sent', 'verified']);
export type AuditTone = 'success' | 'danger' | 'info';

/** The last word of an action: "customer.nid.update" → "update". */
export const verbOf = (action: string | null | undefined): string => (action ?? '').trim().split('.').at(-1)?.toLowerCase() ?? '';

/** Green for something made, red for something removed or closed, blue for a change (owner request: meaningful colours). */
export function toneOf(action: string | null | undefined): AuditTone {
  const v = verbOf(action);
  if (VERBS_DANGER.has(v)) return 'danger';
  if (VERBS_SUCCESS.has(v)) return 'success';
  return 'info';
}

/** "createdAt" / "created_at" → "Created at" (the polite fallback for a field that has no translation). */
export function humanizeKey(key: string | null | undefined): string {
  const words = (key ?? '')
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[_\-.]+/g, ' ')
    .trim()
    .toLowerCase();
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : '';
}

/** An entity name for the table: the translation, else the code in words ("feature_flag" → "Feature flag"). */
export const entityLabel = (entity: string | null | undefined, look: Lookup): string => (entity ? look(`audit.entities.${entity}`) : undefined) ?? (humanizeKey(entity) || look('audit.entities.other') || '');

/**
 * The action as a sentence ("সদস্যের নাম বদলেছেন"). A known action has its own sentence; an unknown one is built from its
 * verb and the record kind; with neither it is a plain "made a change". The raw code is never the answer.
 */
export function describeAction(action: string | null | undefined, entity: string | null | undefined, look: Lookup): string {
  const own = action ? look(`audit.actions.${action}`) : undefined;
  if (own) return own;
  const verb = look(`audit.verbs.${verbOf(action)}`);
  const known = entity ? look(`audit.entities.${entity}`) : undefined;
  if (verb && known) return look('audit.generic', { entity: known, verb }) ?? verb;
  if (verb) return verb;
  if (known) return look('audit.genericEntity', { entity: known }) ?? known;
  return look('audit.genericAny') ?? '';
}

// ---- ids, secrets, personal data ---------------------------------------------------------------------------------

const HEX24 = /^[0-9a-f]{24}$/i;
const HEX32 = /^[0-9a-f]{32}$/i;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const OPAQUE = /^[A-Za-z0-9_-]{20,}$/;

/** A value that is an identifier (Mongo id, UUID, long opaque token): meaningless to a person, so it is not shown. */
export function isIdLike(v: unknown): boolean {
  if (typeof v !== 'string') return false;
  const s = v.trim();
  return HEX24.test(s) || HEX32.test(s) || UUID.test(s) || (OPAQUE.test(s) && /\d/.test(s) && /[A-Za-z]/.test(s));
}
/** A field whose name says it is an id ("branchId", "userIds", "_id"). */
export const isIdKey = (key: string): boolean => key === 'id' || key === '_id' || /[a-z0-9](Id|Ids)$/.test(key) || /_ids?$/.test(key) || /^(uuid|mutationId|requestId)$/i.test(key);
const TECHNICAL_KEYS = /^(version|__v|hash|prevHash|seq|etag)$/i;
const SECRET_KEYS = /password|passcode|secret|token|^otp/i;
const NID_KEY = /nid|national.?id/i;
const PHONE_KEY = /phone|mobile|msisdn/i;
const PHONE_IN_TEXT = /(?:\+?88)?01[3-9]\d{8}/g;
const NID_IN_TEXT = /\b(?:\d{17}|\d{13}|\d{10})\b/g;

const digitsOf = (s: string) => s.replace(/\D/g, '');
const localDigits = (s: string) => (digitsOf(s).startsWith('880') && digitsOf(s).length === 13 ? `0${digitsOf(s).slice(3)}` : digitsOf(s));

/** 01712345678 / +8801712345678 → 017****5678 */
export function maskPhone(v: string): string {
  const d = localDigits(v);
  return d.length >= 7 ? `${d.slice(0, 3)}****${d.slice(-4)}` : `****${d.slice(-4)}`;
}
/** Any NID → the last 4 digits only: ****1234 */
export function maskNid(v: string): string {
  return `****${digitsOf(v).slice(-4)}`;
}
/** Free text (a reason, a name): phone numbers and NID-length numbers inside it are masked. */
export function maskText(s: string): string {
  return s.replace(PHONE_IN_TEXT, (m) => maskPhone(m)).replace(NID_IN_TEXT, (m) => maskNid(m));
}

const inDigits = (s: string) => (getFormatPrefs().bnDigits ? toBnDigits(s) : s);

/** A copy of any JSON value in which NID and phone numbers are masked and secrets are blanked, by field name and by what the text looks like. */
export function sanitizeDeep(v: unknown, key = ''): unknown {
  if (Array.isArray(v)) return v.map((x) => sanitizeDeep(x, key));
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v as Rec).map(([k, x]) => [k, sanitizeDeep(x, k)]));
  if (typeof v === 'string' || typeof v === 'number') {
    if (SECRET_KEYS.test(key)) return '••••••';
    const s = String(v);
    if (NID_KEY.test(key) && digitsOf(s)) return maskNid(s);
    if (PHONE_KEY.test(key) && digitsOf(s)) return maskPhone(s);
    return typeof v === 'string' ? maskText(v) : v;
  }
  return v;
}

// ---- the change table ---------------------------------------------------------------------------------------------

export type ChangeKind = 'changed' | 'added' | 'removed' | 'same';
export interface ChangeRow {
  /** the field's path, parents first ("guarantor", "name") */
  path: string[];
  kind: ChangeKind;
  before: unknown;
  after: unknown;
}

const isPlain = (v: unknown): v is Rec => !!v && typeof v === 'object' && !Array.isArray(v);
function flatten(o: Rec | null | undefined, prefix: string[] = [], out = new Map<string, { path: string[]; value: unknown }>()) {
  for (const [k, v] of Object.entries(o ?? {})) {
    const path = [...prefix, k];
    if (isPlain(v) && Object.keys(v).length) flatten(v, path, out);
    else out.set(JSON.stringify(path), { path, value: v });
  }
  return out;
}
const hiddenPath = (path: string[]) => path.some((k) => isIdKey(k) || TECHNICAL_KEYS.test(k));
const isEmpty = (v: unknown) => v === undefined || v === null || v === '' || (Array.isArray(v) && !v.length);

/** What changed between `before` and `after`: changed first, then added, removed, and the unchanged ones last; id fields are left out. */
export function changeRows(before: Rec | null | undefined, after: Rec | null | undefined): ChangeRow[] {
  const b = flatten(before);
  const a = flatten(after);
  const rank: Record<ChangeKind, number> = { changed: 0, added: 1, removed: 2, same: 3 };
  const rows: ChangeRow[] = [];
  for (const id of new Set([...b.keys(), ...a.keys()])) {
    const bv = b.get(id);
    const av = a.get(id);
    const path = (av ?? bv)!.path;
    if (hiddenPath(path)) continue;
    if ((typeof bv?.value === 'string' && isIdLike(bv.value)) || (typeof av?.value === 'string' && isIdLike(av.value))) continue;
    const kind: ChangeKind = !bv || isEmpty(bv.value) ? (!av || isEmpty(av.value) ? 'same' : 'added') : !av || isEmpty(av.value) ? 'removed' : JSON.stringify(bv.value) === JSON.stringify(av.value) ? 'same' : 'changed';
    if (kind === 'same' && isEmpty(av?.value) && isEmpty(bv?.value)) continue;
    rows.push({ path, kind, before: bv?.value, after: av?.value });
  }
  return rows.sort((x, y) => rank[x.kind] - rank[y.kind]);
}

/** A field's name in words: its translation, a permission key by its own text, else the camelCase split into words. Parents come first ("Guarantor › Name"). */
export function fieldLabel(path: string[], look: Lookup): string {
  return path
    .map((k) => (SAFE_KEY.test(k) ? look(`audit.fields.${k}`) ?? (k.startsWith('mf.') ? look(`audit.perm.${k}`) : undefined) : undefined) ?? humanizeKey(k.replace(/^mf\./, '')))
    .join(' › ');
}

/** Text that is safe to use inside an i18n key (no `:` namespace split, no spaces). */
const SAFE_KEY = /^[A-Za-z0-9_.]{1,60}$/;
const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;
const ISO_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/;
const MONEY_KEY = /Poisha$/;

/** One value in words: yes/no, taka, dates, a status or role by its name, NID and phone masked, a secret blanked. Never JSON. */
export function formatValue(key: string, v: unknown, look: Lookup): string {
  const dash = '—';
  if (v === undefined || v === null || v === '') return dash;
  if (SECRET_KEYS.test(key)) return '••••••';
  if (typeof v === 'boolean') return look(v ? 'audit.yes' : 'audit.no') ?? String(v);
  if (typeof v === 'number') {
    if (MONEY_KEY.test(key)) return formatMoney(v);
    if (/^(lat|lng)$/i.test(key)) return String(Math.round(v * 1e5) / 1e5);
    if (NID_KEY.test(key)) return inDigits(maskNid(String(v)));
    if (PHONE_KEY.test(key)) return inDigits(maskPhone(String(v)));
    return formatNumber(v);
  }
  if (Array.isArray(v)) {
    if (!v.length) return dash;
    return v.map((x) => (isPlain(x) ? Object.entries(x).filter(([k, y]) => !isIdKey(k) && !isEmpty(y) && !(typeof y === 'string' && isIdLike(y))).map(([k, y]) => `${fieldLabel([k], look)}: ${formatValue(k, y, look)}`).join(', ') : formatValue(key, x, look))).filter((s) => s && s !== dash).join('; ') || dash;
  }
  if (isPlain(v)) return Object.entries(v).filter(([k]) => !isIdKey(k)).map(([k, y]) => `${fieldLabel([k], look)}: ${formatValue(k, y, look)}`).join(', ') || dash;
  const s = String(v);
  if (NID_KEY.test(key) && digitsOf(s)) return inDigits(maskNid(s));
  if (PHONE_KEY.test(key) && digitsOf(s)) return inDigits(maskPhone(s));
  if (ISO_TIME.test(s)) return formatDateTime(s);
  if (ISO_DAY.test(s)) return formatDate(s, { withYear: true });
  if (isIdLike(s)) return dash;
  const named = SAFE_KEY.test(s) ? look(`audit.values.${s}`) ?? (key === 'role' ? look(`roles.${s}`) : undefined) : undefined;
  if (named) return named;
  if (/^[a-z]+(_[a-z]+)+$/.test(s) || (/^[a-z]+$/.test(s) && /^(status|state|type|kind|method|effect|mode|frequency)$/i.test(key))) return humanizeKey(s);
  return inDigits(maskText(s));
}

// ---- the person, the link, the CSV ----------------------------------------------------------------------------------

/** The actor's name: the server sends `{bn,en}` (or a plain string); never an id. */
export function actorName(a: AuditActor | null | undefined, locale: 'bn' | 'en'): string {
  const n = a?.name;
  const s = typeof n === 'string' ? n : (n?.[locale] || n?.bn || n?.en || '');
  return s && !isIdLike(s) ? s : '';
}

/** Where a record has a page: a member and a loan (the ids are the app's own, never shown). */
export function entityHref(entity: string | null | undefined, entityId: string | null | undefined): string | null {
  if (!entityId || !entity) return null;
  const q = encodeURIComponent(entityId);
  if (entity === 'customer') return `/mf/customers/view/?id=${q}`;
  if (entity === 'loan') return `/mf/loans/view/?id=${q}`;
  return null;
}

/** A name for the record: the server's `entityName`, else nothing (an id is never the fallback). */
export const entityTitle = (r: Pick<MfAuditRow, 'entityName'>): string => {
  const n = String(r.entityName ?? '').trim();
  return n && !isIdLike(n) ? maskText(n) : '';
};

/** A CSV cell: quoted when needed, and a leading = + - @ is defused so a spreadsheet never runs text as a formula. */
export function csvCell(v: string | number): string {
  let s = String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
export function toCsv(rows: (string | number)[][]): string {
  return `﻿${rows.map((r) => r.map(csvCell).join(',')).join('\r\n')}\r\n`;
}

/** The changes of one entry as one masked line: "Name: A → B; Status: Active → Closed". */
export function changeSummary(r: Pick<MfAuditRow, 'before' | 'after'>, look: Lookup): string {
  return changeRows(r.before, r.after)
    .filter((c) => c.kind !== 'same')
    .map((c) => {
      const key = c.path.at(-1)!;
      return `${fieldLabel(c.path, look)}: ${formatValue(key, c.before, look)} → ${formatValue(key, c.after, look)}`;
    })
    .join('; ');
}
