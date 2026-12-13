import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import setBn from '../../src/features/admin-settings/i18n/bn.json' with { type: 'json' };
import { login } from '../fixtures';

const M = setBn.maps;
const KEY = 'AIza' + 'b'.repeat(35);

/** FR-SET-005 (contract 1.95.0): the owner picks the map, enters and tests a key, saves with a reason; the key is never shown. */
test('settings → maps: choose a map service, test and save its key, the panel says what it shows', async ({ page }) => {
  await login(page, 'admin');
  // reachable from Settings, and the raw map keys are not listed there among "other settings"
  await page.goto('/admin/settings/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(setBn.title);
  await expect(page.getByText('map.keys')).toHaveCount(0);
  await page.getByTestId('settings-maps-link').getByRole('link').click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(M.title);

  const admin = page.getByTestId('maps-client-admin');
  await expect(admin.getByTestId('maps-now')).toHaveAttribute('data-provider', 'osm');
  await admin.getByRole('combobox').first().selectOption('google');
  await expect(admin.getByTestId('maps-needs-key')).toBeVisible();
  await expect(admin.getByTestId('maps-hosts')).toContainText('https://tile.googleapis.com');

  // a wrong key is caught before saving
  const google = page.getByTestId('maps-key-google');
  await google.locator('input').fill('not-a-key');
  await page.getByRole('button', { name: M.save }).click();
  await expect(google.getByText(M.issue.keyShape)).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);

  // a good one tests fine and saves with a reason; the dialog lists the change without the key
  await google.locator('input').fill(KEY);
  await google.getByRole('button', { name: M.testKey }).click();
  await expect(page.getByTestId('maps-test-google')).toContainText(M.test.OK);
  await page.getByRole('button', { name: M.save }).click();
  const dlg = page.getByRole('dialog');
  await expect(dlg.getByTestId('maps-change-list')).toContainText(M.provider.google);
  await expect(dlg).not.toContainText(KEY);
  await dlg.locator('textarea').fill('বারিকোইয়ের বদলে গুগল দেখতে চাই');
  await dlg.getByRole('button', { name: M.save }).click();
  await expect(page.getByText(M.saved)).toBeVisible();

  // saved: the key is "saved", never shown; the panel now draws Google
  await expect(google.getByText(M.keySaved)).toBeVisible();
  await expect(google.locator('input')).toHaveValue('');
  await expect(page.locator('body')).not.toContainText(KEY);
  await expect(admin.getByTestId('maps-now')).toHaveAttribute('data-provider', 'google');

  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
  expect(r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => v.id)).toEqual([]);
});

test.describe('settings → maps at 390 px', () => {
  test.use({ viewport: { width: 390, height: 844 } });
  test('fits the phone: no sideways scroll, the preview map is there', async ({ page }) => {
    await login(page, 'admin');
    await page.goto('/admin/settings/maps/');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(M.title);
    await expect(page.getByTestId('maps-preview').getByRole('application')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  });
});
