import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/** Sidebar tokens (design guide §2.4b): label text, the open page's accent and icons keep WCAG AA on the one neutral sidebar surface, light and dark. */
const css = readFileSync('src/shared/theme/tokens.css', 'utf8');
const [lightCss = '', darkCss = ''] = css.split(":root[data-theme='dark']");
const read = (src: string) => Object.fromEntries([...src.matchAll(/--(sidebar-[\w-]+):\s*(#[0-9a-f]{6})/gi)].map((m) => [m[1]!, m[2]!]));
const lum = (hex: string) => {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0]! + 0.7152 * c[1]! + 0.0722 * c[2]!;
};
const ratio = (a: string, b: string) => {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
};

describe.each([['light', lightCss], ['dark', darkCss]])('sidebar tokens (%s)', (_name, src) => {
  const t = read(src);
  const keys = ['bg', 'fg', 'icon', 'label', 'hover', 'line', 'active-bg', 'active-fg', 'mf-bg', 'mf-line'];
  it('defines every sidebar token as a hex value', () => {
    for (const k of keys) expect(t[`sidebar-${k}`], k).toMatch(/^#/);
  });
  it('item text is at least 4.5:1 on the surface and on hover', () => {
    expect(ratio(t['sidebar-fg']!, t['sidebar-bg']!)).toBeGreaterThanOrEqual(4.5);
    expect(ratio(t['sidebar-fg']!, t['sidebar-hover']!)).toBeGreaterThanOrEqual(4.5);
  });
  it('section labels are at least 4.5:1 (small text)', () => {
    expect(ratio(t['sidebar-label']!, t['sidebar-bg']!)).toBeGreaterThanOrEqual(4.5);
  });
  it('the open page (accent on its tonal pill) is at least 4.5:1', () => {
    expect(ratio(t['sidebar-active-fg']!, t['sidebar-active-bg']!)).toBeGreaterThanOrEqual(4.5);
  });
  it('icons are at least 3:1 (non-text) on the surface and on hover', () => {
    expect(ratio(t['sidebar-icon']!, t['sidebar-bg']!)).toBeGreaterThanOrEqual(3);
    expect(ratio(t['sidebar-icon']!, t['sidebar-hover']!)).toBeGreaterThanOrEqual(3);
  });
  it('on the Microfinance tint, text is at least 4.5:1, labels 4.5:1 and icons 3:1', () => {
    expect(ratio(t['sidebar-fg']!, t['sidebar-mf-bg']!)).toBeGreaterThanOrEqual(4.5);
    expect(ratio(t['sidebar-label']!, t['sidebar-mf-bg']!)).toBeGreaterThanOrEqual(4.5);
    expect(ratio(t['sidebar-icon']!, t['sidebar-mf-bg']!)).toBeGreaterThanOrEqual(3);
  });
  it('the Microfinance tint is its own hue, apart from the surface and the active pill', () => {
    expect(t['sidebar-mf-bg']).not.toBe(t['sidebar-bg']);
    expect(t['sidebar-mf-bg']).not.toBe(t['sidebar-active-bg']);
  });
  it('no per-section or Microfinance colours remain', () => {
    expect(src).not.toMatch(/--nav-/);
  });
});
