import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/** Sidebar tokens (design guide §2.4b): the one Howlader accent, text on its tint, and Microfinance text on its deep panel, keep WCAG AA 4.5:1 in light and dark. */
const css = readFileSync('src/shared/theme/tokens.css', 'utf8');
const [lightCss = '', darkCss = ''] = css.split(":root[data-theme='dark']");
const read = (src: string) => Object.fromEntries([...src.matchAll(/--(nav-[\w-]+):\s*(#[0-9a-f]{6})/gi)].map((m) => [m[1]!, m[2]!]));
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
  it('the Howlader accent text on its tint is at least 4.5:1', () => {
    expect(t['nav-fg']).toBeTruthy();
    expect(ratio(t['nav-fg']!, t['nav-bg']!)).toBeGreaterThanOrEqual(4.5);
  });
  it('Howlader and Microfinance use different colours', () => {
    expect(t['nav-bg']).not.toBe(t['nav-mf-panel']);
    expect(t['nav-fg']).not.toBe(t['nav-mf-item']);
  });
  it('Microfinance text is at least 4.5:1 on its heading, panel and active page', () => {
    expect(ratio(t['nav-mf-fg']!, t['nav-mf-head']!)).toBeGreaterThanOrEqual(4.5);
    expect(ratio(t['nav-mf-item']!, t['nav-mf-panel']!)).toBeGreaterThanOrEqual(4.5);
    expect(ratio(t['nav-mf-fg']!, t['nav-mf-active']!)).toBeGreaterThanOrEqual(4.5);
    expect(ratio(t['nav-mf-fg']!, t['nav-mf-panel']!)).toBeGreaterThanOrEqual(4.5);
  });
});
