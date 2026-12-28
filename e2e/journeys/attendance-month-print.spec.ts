import { expect, test } from '@playwright/test';
import { login } from '../fixtures';

/** FR-W-045: a full month (31 days + totals) prints whole on landscape A4; nothing is cut at the right edge. */
for (const locale of ['bn', 'en'] as const) {
  test(`attendance month prints every column inside a landscape A4 page (${locale})`, async ({ page }) => {
    await login(page);
    await page.evaluate((l) => localStorage.setItem('fos.ui', JSON.stringify({ locale: l, bnDigits: l === 'bn' })), locale);
    await page.goto('/attendance/?view=month&month=2026-10');
    const table = page.locator('main table');
    await expect(table.locator('thead th')).toHaveCount(42); // name + 31 days + 10 totals
    await page.emulateMedia({ media: 'print' });
    await expect(table.getByTestId('print-day')).toHaveCount(31);
    await expect(table.getByTestId('print-day').first()).toBeVisible();
    // A4 landscape less its 10 mm margins, in CSS px
    await page.setViewportSize({ width: 1047, height: 718 });
    const over = await table.evaluate((el) => {
      const cells = [...el.querySelectorAll('th, td')];
      return {
        right: Math.max(...cells.map((c) => c.getBoundingClientRect().right)),
        cut: cells.filter((c) => !c.querySelector('[data-testid="matrix-cell"]') && c.scrollWidth > c.clientWidth + 1).map((c) => c.textContent),
      };
    });
    expect(over.right).toBeLessThanOrEqual(1047);
    expect(over.cut).toEqual([]);
    const pdf = (await page.pdf({ preferCSSPageSize: true, printBackground: true })).toString('latin1');
    const [, w, h] = /\/MediaBox\s*\[\s*0 0 ([\d.]+) ([\d.]+)/.exec(pdf)!;
    expect(Number(w)).toBeGreaterThan(Number(h));
  });
}
