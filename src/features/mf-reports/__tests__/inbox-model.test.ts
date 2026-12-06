import { describe, expect, it } from 'vitest';
import { applyFilters, countBy, groupOf, linkOf, looksRaw, severityOf, sortRows, typeKey, type Row } from '../model/inbox';

const row = (o: Partial<Row>): Row => ({ id: 'x', type: 'mf.pin.pending', severity: 'info', status: 'open', createdAt: '2026-12-05T04:00:00Z', ...o });

describe('inbox model', () => {
  it('maps known types to a sentence key and unknown types to none', () => {
    expect(typeKey('mf.collection.conflict')).toBe('collection_conflict');
    expect(typeKey('mf.tracking.gps_off')).toBe('tracking_gps_off');
    expect(typeKey('mf.something.new')).toBeNull();
  });
  it('groups by the second part of the type, unknown ones as other', () => {
    expect(groupOf('mf.promise.broken')).toBe('promise');
    expect(groupOf('mf.brand.new')).toBe('other');
    expect(groupOf('weird')).toBe('other');
  });
  it('reads severity words; unknown is information', () => {
    expect(severityOf('critical')).toBe('critical');
    expect(severityOf('high')).toBe('critical');
    expect(severityOf('medium')).toBe('warning');
    expect(severityOf('low')).toBe('info');
    expect(severityOf(undefined)).toBe('info');
  });
  it('never shows a raw key as a title', () => {
    expect(looksRaw('mf.pin.pending')).toBe(true);
    expect(looksRaw('')).toBe(true);
    expect(looksRaw('ওয়াদা ভাঙা হয়েছে')).toBe(false);
  });
  it('links only to Microfinance pages, with the trailing slash', () => {
    expect(linkOf('/mf/tracking')).toBe('/mf/tracking/');
    expect(linkOf('/mf/collections/conflicts?id=c1')).toBe('/mf/collections/conflicts/?id=c1');
    expect(linkOf('/customers/12/')).toBeNull();
    expect(linkOf('//evil.example/mf/x')).toBeNull();
    expect(linkOf(undefined)).toBeNull();
  });
  it('counts each chip row over what the other filter leaves', () => {
    const items = [row({ id: '1', type: 'mf.collection.conflict', severity: 'critical' }), row({ id: '2', type: 'mf.promise.broken', severity: 'warning' }), row({ id: '3', type: 'mf.promise.broken', severity: 'warning' }), row({ id: '4' })];
    const c = countBy(items, { severity: 'warning', group: '' });
    expect(c.severity).toEqual({ critical: 1, warning: 2, info: 1 });
    expect(c.group.promise).toBe(2);
    expect(c.group.collection).toBe(0);
    expect(c.total).toBe(2);
    expect(applyFilters(items, { severity: '', group: 'promise' }).map((i) => i.id)).toEqual(['2', '3']);
  });
  it('sorts urgent first, then newest', () => {
    const out = sortRows([row({ id: 'a', createdAt: '2026-12-05T01:00:00Z' }), row({ id: 'b', severity: 'critical', createdAt: '2026-12-04T01:00:00Z' }), row({ id: 'c', createdAt: '2026-12-05T03:00:00Z' })]);
    expect(out.map((r) => r.id)).toEqual(['b', 'c', 'a']);
  });
});
