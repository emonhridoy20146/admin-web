import type { components } from '@/shared/api/schema';
import { isApiError } from '@/shared/api/problem';

/**
 * FR-W-085 (contract 1.65.0, master FR-CUS-025, field-api ADR-081): a customer's one secondary address, kept in FOS next
 * to the ERP `address`. Staff add it once; changing or removing it is a request a manager approves; the office changes it
 * directly. Rules here only decide what to show and which buttons to offer — the server checks everything again.
 */
export type SecondaryAddress = components['schemas']['CustomerSecondaryAddress'];
export type SecondaryAddressPending = components['schemas']['CustomerSecondaryAddressPending'];
export type SecondaryAddressChange = components['schemas']['SecondaryAddressChange'];
export type SecondaryAddressRequestItem = components['schemas']['SecondaryAddressRequestItem'];
export type SecondaryAddressResult = components['schemas']['SecondaryAddressResult'];
export type PersonRef = components['schemas']['PersonRef'];

/** Text 1–500 characters after trimming; reasons 5–500 (contract `SecondaryAddress*Request`). */
export const ADDRESS_MAX = 500;
export const REASON_MIN = 5;

export const REQUEST_STATUSES = ['pending', 'approved', 'rejected', 'superseded'] as const;
export type RequestStatus = (typeof REQUEST_STATUSES)[number];

/** As the server stores it: trimmed, runs of spaces and line breaks become one space. */
export function normalizeAddress(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

export type TextProblem = 'empty' | 'tooLong' | 'same';
/** Why a typed address cannot be sent, or null. `same` = what the customer already has (the server would say unchanged). */
export function addressTextProblem(text: string, current?: string | null): TextProblem | null {
  const t = normalizeAddress(text);
  if (!t) return 'empty';
  if (t.length > ADDRESS_MAX) return 'tooLong';
  if (current != null && t === normalizeAddress(current)) return 'same';
  return null;
}

/** "Karim · BRL01"; just the name without a branch; "—" when the user is gone. */
export function personLine(p: PersonRef | null | undefined): string {
  const name = p?.name?.trim() || '—';
  return p?.branchCode ? `${name} · ${p.branchCode}` : name;
}

/** Older servers omit the fields: treat as none. */
export function secondaryOf(c: { secondaryAddress?: SecondaryAddress | null; secondaryAddressPending?: SecondaryAddressPending | null } | null | undefined) {
  return { current: c?.secondaryAddress ?? null, pending: c?.secondaryAddressPending ?? null };
}

/**
 * Who typed the address now shown and when: the last change when there was one after the add, else the add.
 * `changed` tells the UI to say "changed by" instead of "added by".
 */
export function addressAuthor(a: SecondaryAddress): { by: PersonRef; at: string; changed: boolean } {
  if (a.updatedBy && a.updatedAt) return { by: a.updatedBy, at: a.updatedAt, changed: true };
  return { by: a.addedBy, at: a.addedAt, changed: false };
}

export interface AddressActions {
  /** add while there is none: `manage` = office PUT, `request` = staff POST (applied at once) */
  add: 'manage' | 'request' | null;
  /** office change / removal, at once, with a reason */
  edit: boolean;
  remove: boolean;
  /** ask a manager to change or remove it (request-only holders) */
  requestChange: boolean;
  /** someone else's request is waiting: a staff request would be refused (409 ADDRESS_REQUEST_PENDING) */
  blockedBy: PersonRef | null;
}

/**
 * Buttons by permission (owner request 2026-12-03): `customer.address.manage` adds, edits and removes at any time;
 * `customer.address.request` adds once and then asks for a change. Reading needs only `customer.view`.
 */
export function addressActions(has: { current: SecondaryAddress | null; pending: SecondaryAddressPending | null }, can: (key: string) => boolean, myId?: string | null): AddressActions {
  const manage = can('customer.address.manage');
  const request = can('customer.address.request');
  const blockedBy = has.pending && has.pending.requestedBy.id !== myId ? has.pending.requestedBy : null;
  if (!has.current) return { add: manage ? 'manage' : request ? 'request' : null, edit: false, remove: false, requestChange: false, blockedBy: null };
  return { add: null, edit: manage, remove: manage, requestChange: !manage && request, blockedBy: manage ? null : blockedBy };
}

export type AddressError = 'requestPending' | 'reasonRequired' | 'alreadyDecided' | 'forbidden' | 'notFound' | 'invalid';
/** The contract's errors for these routes in words (`customers:addr.err.*`); null = the shared message. */
export function addressErrorOf(e: unknown): AddressError | null {
  if (!isApiError(e)) return null;
  const reason = typeof e.details?.reason === 'string' ? e.details.reason : typeof e.details?.rule === 'string' ? e.details.rule : null;
  if (reason === 'ADDRESS_REQUEST_PENDING') return 'requestPending';
  if (reason === 'REASON_REQUIRED') return 'reasonRequired';
  if (reason === 'ALREADY_DECIDED') return 'alreadyDecided';
  if (e.status === 403) return 'forbidden';
  if (e.status === 404) return 'notFound';
  if (e.status === 400) return 'invalid';
  return null;
}

export type OutcomeMessage = 'added' | 'requested' | 'conflict' | 'applied' | 'removed' | 'unchanged';
/** The toast after a save, from what the server did (never from what was asked). */
export function outcomeMessage(r: Pick<SecondaryAddressResult, 'outcome' | 'offlineConflict' | 'secondaryAddress'>): OutcomeMessage {
  if (r.offlineConflict) return 'conflict';
  if (r.outcome === 'applied') return r.secondaryAddress ? 'applied' : 'removed';
  return r.outcome;
}

/** The StatusBadge key of a change row (STATUS table, `addr_*`). */
export function changeStatusKey(s: SecondaryAddressChange['status']): string {
  return `addr_${s}`;
}

/** The requests list sorted for work: offline conflicts first among pending, then newest first. */
export function sortRequests(items: SecondaryAddressRequestItem[]): SecondaryAddressRequestItem[] {
  return [...items].sort((a, b) => {
    if (a.status === 'pending' && b.status === 'pending' && a.offlineConflict !== b.offlineConflict) return a.offlineConflict ? -1 : 1;
    return a.requestedAt < b.requestedAt ? 1 : a.requestedAt > b.requestedAt ? -1 : 0;
  });
}

/** Which script the text is in, for `lang` (Bangla vs Latin). */
export const textLangOf = (s: string | null | undefined) => (s && /[ঀ-৿]/.test(s) ? 'bn' : 'en');
