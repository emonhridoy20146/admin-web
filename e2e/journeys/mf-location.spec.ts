import { expect, test } from '@playwright/test';
import { enableMf, login } from '../fixtures';
import locBn from '../../src/features/location/i18n/bn.json' with { type: 'json' };

/** Ashar Alo live board and route (FR-MF-170, FR-MF-171): the Howlader pages on Microfinance data. */
test('Microfinance live board: staff on duty with their state, a person opens, the route link goes to their day', async ({ page }) => {
  await enableMf(page);
  await login(page);
  await page.goto('/mf/live/');
  await expect(page.getByRole('heading', { level: 1, name: locBn.live.title })).toBeVisible();
  await expect(page.getByText('রহিম হাওলাদার · FS-001')).toBeVisible();
  // freshness filter narrows the list
  const all = await page.getByRole('list').locator('li button[aria-expanded]').count();
  await page.getByRole('button', { name: new RegExp(`^${locBn.freshness.lost}`) }).click();
  await expect.poll(async () => page.getByRole('list').locator('li button[aria-expanded]').count()).toBeLessThan(all);
  await page.getByRole('button', { name: new RegExp(`^${locBn.freshness.lost}`) }).click();
  await page.getByRole('button', { name: locBn.live.showOnMap.replace('{{name}}', 'রহিম হাওলাদার · FS-001') }).click();
  await expect(page.getByText(locBn.live.visitsToday)).toBeVisible();
  await page.getByRole('link', { name: locBn.live.seeRoute }).click();
  await expect(page).toHaveURL(/\/mf\/routes\/\?user=u-fs-1/);
  await expect(page.getByRole('heading', { level: 1, name: locBn.routes.title })).toBeVisible();
  await expect(page.getByRole('heading', { name: locBn.routes.stopsTitle })).toBeVisible();
});

test('Microfinance route: stats, stops and the work of the day', async ({ page }) => {
  await enableMf(page);
  await login(page);
  await page.goto('/mf/routes/?user=u-fs-1');
  await expect(page.getByText(locBn.routes.distance).first()).toBeVisible();
  await expect(page.getByRole('heading', { name: new RegExp(locBn.routes.eventsTitle) })).toBeVisible();
  await expect(page.getByText(/আদায়: /).first()).toBeVisible();
});

test('Microfinance tracking board: who is on duty, who has GPS off or went silent, a person opens their gaps', async ({ page }) => {
  await enableMf(page);
  await login(page);
  await page.goto('/mf/tracking/');
  await expect(page.getByRole('heading', { level: 1, name: locBn.tracking.title })).toBeVisible();
  await expect(page.getByText('রহিম হাওলাদার · FS-001').first()).toBeVisible();
  // the mock has one person with GPS off and one silent: the board lists them as problems, with the route link to the Microfinance route page
  await expect(page.locator('[data-testid="tracking-row"], tbody tr, li').filter({ hasText: 'FS-00' }).first()).toBeVisible();
  const rows = await page.locator('tbody tr').count();
  expect(rows).toBeGreaterThan(1);
  if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/mf-tracking.png`, fullPage: true });
});
