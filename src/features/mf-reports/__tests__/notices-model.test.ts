import { describe, expect, it } from 'vitest';
import type { SentNotice, StaffRow } from '../api/notices';
import { audienceModeOf, filterNotices, readShare, resolveRecipients, stateOf, toCreate, emptyForm, validateForm } from '../model/notices';

const staff: StaffRow[] = [
  { id: 'a', name: { bn: 'ক', en: 'A' }, role: 'mf_field_staff', branchIds: ['b1'], employeeCode: 'FS-1', active: true },
  { id: 'b', name: { bn: 'খ', en: 'B' }, role: 'mf_field_staff', branchIds: ['b2'], employeeCode: 'FS-2', active: true },
  { id: 'c', name: { bn: 'গ', en: 'C' }, role: 'mf_branch_manager', branchIds: ['b1'], employeeCode: 'BM-1', active: true },
  { id: 'd', name: { bn: 'ঘ', en: 'D' }, role: 'mf_field_staff', branchIds: ['b1'], employeeCode: 'FS-4', active: false },
];
const notice = (o: Partial<SentNotice>): SentNotice => ({ id: 'n', title: { bn: 'শিরোনাম' }, body: { bn: 'বার্তা' }, requireAck: false, createdAt: '2026-12-05T04:00:00Z', ...o });

describe('notice model', () => {
  it('counts only active people for the audience', () => {
    expect(resolveRecipients(staff, { mode: 'all', branchIds: [], roles: [], userIds: [] })).toHaveLength(3);
    expect(resolveRecipients(staff, { mode: 'branch', branchIds: ['b1'], roles: [], userIds: [] }).map((u) => u.id)).toEqual(['a', 'c']);
    expect(resolveRecipients(staff, { mode: 'role', branchIds: [], roles: ['mf_field_staff'], userIds: [] }).map((u) => u.id)).toEqual(['a', 'b']);
    expect(resolveRecipients(staff, { mode: 'staff', branchIds: [], roles: [], userIds: ['b', 'd'] }).map((u) => u.id)).toEqual(['b']);
  });
  it('reads the audience kind and read share', () => {
    expect(audienceModeOf(notice({ userIds: ['a'] }))).toBe('staff');
    expect(audienceModeOf(notice({ branchIds: ['b1'], roles: ['x'] }))).toBe('branch');
    expect(audienceModeOf(notice({}))).toBe('all');
    expect(readShare({ recipientCount: 0, ackCount: 0 })).toBe(0);
    expect(readShare({ recipientCount: 8, ackCount: 2 })).toBe(0.25);
  });
  it('state: expired wins, must-read waits until everyone read', () => {
    const now = Date.parse('2026-12-05T10:00:00Z');
    expect(stateOf(notice({ expiresAt: '2026-12-05T09:00:00Z', requireAck: true, recipientCount: 2, ackCount: 0 }), now)).toBe('expired');
    expect(stateOf(notice({ requireAck: true, recipientCount: 2, ackCount: 1 }), now)).toBe('waiting');
    expect(stateOf(notice({ requireAck: true, recipientCount: 2, ackCount: 2 }), now)).toBe('allRead');
    expect(stateOf(notice({ recipientCount: 2, ackCount: 0 }), now)).toBe('active');
  });
  it('filters by priority, audience, day and text', () => {
    const items = [notice({ id: '1', priority: 'urgent' }), notice({ id: '2', branchIds: ['b1'], createdAt: '2026-12-01T04:00:00Z' })];
    const f = { q: '', priority: '' as const, audience: '' as const, from: '', to: '' };
    const day = (iso: string) => iso.slice(0, 10);
    const text = (t: SentNotice['title']) => t.bn ?? '';
    expect(filterNotices(items, { ...f, priority: 'urgent' }, day, text).map((n) => n.id)).toEqual(['1']);
    expect(filterNotices(items, { ...f, audience: 'branch' }, day, text).map((n) => n.id)).toEqual(['2']);
    expect(filterNotices(items, { ...f, from: '2026-12-04' }, day, text).map((n) => n.id)).toEqual(['1']);
    expect(filterNotices(items, { ...f, q: 'নেই' }, day, text)).toHaveLength(0);
  });
  it('validates and builds the request', () => {
    const v = { ...emptyForm(), titleBn: ' শিরোনাম ', bodyBn: 'বার্তা', priority: 'urgent' as const, expiresOn: '2026-12-10', audience: { mode: 'role' as const, branchIds: [], roles: ['mf_field_staff'], userIds: [] } };
    expect(validateForm(emptyForm(), 0, '2026-12-05')).toEqual({ titleBn: 'notices.err.required', bodyBn: 'notices.err.required', audience: 'notices.err.nobody' });
    expect(validateForm({ ...v, expiresOn: '2026-12-01' }, 3, '2026-12-05')).toEqual({ expiresOn: 'notices.err.past' });
    const c = toCreate(v);
    expect(c).toMatchObject({ title: { bn: 'শিরোনাম' }, roles: ['mf_field_staff'], priority: 'urgent', requireAck: false, expiresAt: '2026-12-10T17:59:59.000Z' });
    expect(c.branchIds).toBeUndefined();
  });
});
