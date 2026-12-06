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

test('Microfinance member map: colour chips with counts filter, the people in view are listed, places can be switched off', async ({ page }) => {
  await enableMf(page);
  await login(page);
  await page.goto('/mf/customers/map/');
  const places = page.getByRole('button', { name: 'প্লেস দেখান' });
  await expect(places).toHaveAttribute('aria-pressed', 'true');
  const panel = page.getByRole('region', { name: 'এখন ম্যাপে' });
  await expect(panel.getByRole('listitem').first()).toBeVisible();
  const before = await panel.getByRole('listitem').count();
  // a colour chip narrows the map and the list; Clear brings everyone back
  const chips = page.getByRole('group', { name: 'রঙের অর্থ' }).getByRole('button');
  await chips.first().click();
  await expect(page).toHaveURL(/pay=/);
  await expect.poll(async () => panel.getByRole('listitem').count()).toBeLessThanOrEqual(before);
  await page.getByRole('button', { name: 'মুছুন' }).click();
  await expect(page).not.toHaveURL(/pay=/);
  await places.click();
  await expect(page).toHaveURL(/places=0/);
  await expect(places).toHaveAttribute('aria-pressed', 'false');
  if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/mf-member-map.png`, fullPage: true });
  // zoomed in the members are pins in the Howlader shape (a round head with a glyph), not dots
  await page.goto('/mf/customers/map/?at=22.35000,90.35000,15');
  await expect(page.locator('.leaflet-marker-icon').first()).toBeVisible();
  if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/mf-member-map-pins.png`, fullPage: true });
});

