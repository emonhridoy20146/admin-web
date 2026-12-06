import { expect, test, type Page } from '@playwright/test';
import { enableMf, login } from '../fixtures';
import bn from '../../src/features/mf-attendance/i18n/bn.json' with { type: 'json' };

const SHOT = process.env.SHOT_DIR;
const shot = async (page: Page, name: string) => { if (SHOT) await page.screenshot({ path: `${SHOT}/${name}.png`, fullPage: true }); };
const noSideScroll = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);

/** Ashar Alo attendance at 390 px: cards, not a wide table (FR-MF-160). */
test('Microfinance attendance on a phone: day cards, month cards, the drawer; no sideways page scroll', async ({ page }) => {
  await enableMf(page);
  await login(page);
  await page.goto('/mf/attendance/');
  await expect(page.getByRole('heading', { level: 1, name: bn.title })).toBeVisible();
  await expect(page.getByTestId('kpi-present')).toBeVisible();
  await expect(page.locator('span:visible', { hasText: 'FS-001' }).first()).toBeVisible();
  await noSideScroll(page);
  await shot(page, 'm-day');
  await page.locator('span:visible', { hasText: 'FS-001' }).first().click();
  await expect(page.getByTestId('att-drawer')).toBeVisible();
  await shot(page, 'm-drawer');
  await page.goto('/mf/attendance/?view=month');
  await expect(page.getByTestId('att-month-card')).toHaveCount(8);
  await noSideScroll(page);
  await shot(page, 'm-month');
});
