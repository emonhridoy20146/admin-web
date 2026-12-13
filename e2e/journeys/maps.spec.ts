import { expect, test } from '@playwright/test';
import custBn from '../../src/features/customers/i18n/bn.json' with { type: 'json' };
import commonBn from '../../src/shared/i18n/common.bn.json' with { type: 'json' };
import { login } from '../fixtures';

/**
 * Page audit 2026-12-13: blank or empty maps. The test server's CSP does not allow the public tile host (production
 * does), so here every tile fails: the map says so in a small notice and stays usable (pins, lists, clicks).
 */
test('a map whose images cannot load says so and keeps its pins', async ({ page }) => {
  await login(page, 'admin');
  await page.goto('/places/');
  const notice = page.getByTestId('map-notice');
  await expect(notice).toBeVisible();
  await expect(notice).toHaveText(commonBn.map.tilesDown);
  // the places page shows its places at any zoom (they used to vanish when the map zoomed out to fit them all)
  await expect(page.locator('.leaflet-marker-icon').first()).toBeVisible();
});

test('the customer map on all branches opens where the customers are and counts those without a pin', async ({ page }) => {
  await login(page, 'admin');
  await page.goto('/map/');
  const noPin = page.getByTestId('map-no-pin');
  await expect(noPin).toBeVisible();
  await expect(noPin).toHaveAttribute('href', '/customers/?filter=no_location');
  // not the old empty view: something is in view (pins or clusters), not the "no customers here" text
  await expect(page.getByText(custBn.map.empty)).toHaveCount(0);
  await expect(page.locator('.leaflet-marker-icon, .leaflet-interactive').first()).toBeVisible();
});

test('a pin request without a GPS accuracy says "not reported", never ±0 m', async ({ page }) => {
  await login(page, 'admin');
  await page.goto('/pin-approvals/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(custBn.pins.title);
  await expect(page.getByText(custBn.pins.plusMinus.replace('{{n}}', '০'))).toHaveCount(0);
});
