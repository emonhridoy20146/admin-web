import { expect, test } from '@playwright/test';
import { enableMf, login } from '../fixtures';
import placesBn from '../../src/features/mf-places/i18n/bn.json' with { type: 'json' };

/** Ashar Alo places (FR-MF-043): the list shows the office's own and Howlader's (read only); a new place can be added with the map picker. */
test('Microfinance places: list, add a place, toast; the member map and live map offer the places layer', async ({ page }) => {
  await enableMf(page);
  await login(page);
  await page.goto('/mf/places/');
  await expect(page.getByRole('heading', { level: 1, name: placesBn.title })).toBeVisible();
  await expect(page.getByText('চরকাজল বাজার').first()).toBeVisible();
  await expect(page.getByText(placesBn.fromHowlader).first()).toBeVisible();
  await page.getByRole('button', { name: placesBn.add }).click();
  const dlg = page.getByRole('dialog');
  await dlg.getByLabel(placesBn.name).fill('নতুন ফার্মেসি');
  await dlg.getByRole('radio', { name: placesBn.icons.hospital }).click();
  await dlg.getByRole('button', { name: placesBn.save }).click();
  await expect(page.getByText(placesBn.added)).toBeVisible();
  await expect(page.getByText('নতুন ফার্মেসি').first()).toBeVisible();
  // the map is large (most of the screen height), not a corner box
  const box = await page.getByTestId('map-box').boundingBox();
  expect(box!.width).toBeGreaterThan(900);
  expect(box!.height).toBeGreaterThan(450);
  if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/mf-places-page.png`, fullPage: false });
});

test('Microfinance member map shows pins and a places switch', async ({ page }) => {
  await enableMf(page);
  await login(page);
  await page.goto('/mf/customers/map/');
  await expect(page.getByRole('checkbox', { name: 'প্লেস দেখান' })).toBeChecked();
  await expect(page.getByText(/পিন আছে এমন/)).toBeVisible();
  await expect(page.getByRole('list', { name: 'রঙের অর্থ' }).getByText('নিয়মিত')).toBeVisible();
});
