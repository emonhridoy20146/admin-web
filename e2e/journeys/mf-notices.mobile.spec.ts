import { expect, test } from '@playwright/test';
import { enableMf, login } from '../fixtures';
import bn from '../../src/features/mf-reports/i18n/bn.json' with { type: 'json' };

const n = bn.notices;
async function shot(page: import('@playwright/test').Page, name: string) {
  if (!process.env.SHOT_DIR) return;
  await page.waitForTimeout(450);
  await page.screenshot({ path: `${process.env.SHOT_DIR}/${name}.png` });
}

test('Microfinance notices on a phone: cards, drawer, composer', async ({ page }) => {
  await enableMf(page);
  await login(page);
  await page.goto('/mf/notices/');
  await expect(page.getByRole('heading', { level: 1, name: n.title })).toBeVisible();
  await expect(page.locator('[data-testid=notice-open]:visible').first()).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await shot(page, 'm-list');
  await page.locator('[data-testid=notice-open]:visible').first().click();
  await expect(page.getByTestId('notice-drawer')).toBeVisible();
  await shot(page, 'm-drawer');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: n.new }).click();
  await expect(page.getByRole('dialog').getByTestId('recipient-count')).toBeVisible();
  // measured with a poll: the dialog fades in, and the first box can be taken mid-transition
  await expect.poll(async () => (await page.getByRole('button', { name: n.compose.next }).boundingBox())?.height ?? 0).toBeGreaterThan(43.5);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await shot(page, 'm-composer');
});
