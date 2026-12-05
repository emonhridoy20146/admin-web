import { describe, expect, it } from 'vitest';
import { countLabel, foldChange, isFolded, isForeign, lastTabHref, remember } from '../components/nav-state';

/** FR-W-075 (ADR-W32): foldable sidebar submenus; remembered filters per page (FR-W-069, memory only). */
describe('sidebar submenus', () => {
  it('folds a section the user folded, except the one holding the open page', () => {
    expect(isFolded('staff', 'collections', ['staff'])).toBe(true);
    expect(isFolded('collections', 'collections', ['collections', 'staff'])).toBe(false);
    expect(isFolded('admin', undefined, [])).toBe(false);
    expect(isFolded('admin', undefined, ['admin'])).toBe(true);
  });

  it("folds the other business's sections by default, never the open page's, and remembers a section the user opened", () => {
    expect(isForeign('customers', '/mf/dashboard/')).toBe(true);
    expect(isForeign('mf-members', '/mf/loans/')).toBe(false);
    expect(isForeign('mf-members', '/customers/')).toBe(true);
    expect(isForeign('customers', '/mfx/')).toBe(false);
    expect(isFolded('customers', 'mf-members', [], [], true)).toBe(true);
    expect(isFolded('customers', 'mf-members', [], ['customers'], true)).toBe(false);
    expect(isFolded('mf-members', 'mf-members', ['mf-members'], [], false)).toBe(false);
    expect(isFolded('collections', 'customers', [], [], false)).toBe(false);
  });

  it('a heading click unfolds into the opened list and folds into the closed list', () => {
    expect(foldChange('customers', true, ['customers'], [])).toEqual({ navClosed: [], navOpen: ['customers'] });
    expect(foldChange('customers', false, [], ['customers'])).toEqual({ navClosed: ['customers'], navOpen: [] });
  });

  it('caps a nav count at 99+', () => {
    expect(countLabel(7)).toBe('7');
    expect(countLabel(99)).toBe('99');
    expect(countLabel(150)).toBe('99+');
  });

  it('reopens a page with its last filters, never its drawer, page number, branch or co-work drill-down', () => {
    expect(lastTabHref('/visits')).toBe('/visits/');
    remember('/visits', new URLSearchParams('range=7d&drawer=v1&branch=b2&page=3&session=s1&q=rahim'));
    expect(lastTabHref('/visits')).toBe('/visits/?range=7d&q=rahim');
    remember('/visits', new URLSearchParams('drawer=v2'));
    expect(lastTabHref('/visits')).toBe('/visits/');
    expect(lastTabHref('/')).toBe('/');
  });
});
