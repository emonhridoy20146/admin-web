import { expect, test } from '@playwright/test';
import visitsBn from '../../src/features/visits/i18n/bn.json' with { type: 'json' };
import { login } from '../fixtures';

/**
 * Study 2026-12-13: a link to a visit or promise that is not on the loaded page (inbox, customer page, a shared link,
 * an older promise in a chain) opened nothing. The page now asks for that one item (contract 1.84.0).
 * A range with no rows at all guarantees the item is not in the list.
 */
const EMPTY = 'from=2020-01-01&to=2020-01-02';

test('a visit link opens its drawer even when the visit is not on the page', async ({ page }) => {
  await login(page, 'admin');
  await page.goto('/visits/?range=30d');
  await page.getByRole('table').getByRole('button').first().click();
  await expect(page).toHaveURL(/drawer=/);
  const id = new URL(page.url()).searchParams.get('drawer')!;

  const one = page.waitForResponse((r) => r.url().includes(`/visits/${id}`) && r.status() === 200);
  await page.goto(`/visits/?${EMPTY}&drawer=${id}`);
  await one;
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  // the single visit has no customer name (contract `Visit`): a plain title, the rest of the visit is there
  await expect(dialog.getByRole('heading').first()).toHaveText(visitsBn.drawerTitle);
  await expect(dialog.getByRole('button', { name: visitsBn.onlyStaff })).toBeVisible();
});

test('an unknown visit link says why nothing opens', async ({ page }) => {
  await login(page, 'admin');
  await page.goto(`/visits/?${EMPTY}&drawer=000000000000000000000000`);
  await expect(page.getByRole('alert').filter({ hasText: visitsBn.openFailed })).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('a promise link opens its drawer, with the customer, even when the promise is not on the page', async ({ page }) => {
  await login(page, 'admin');
  await page.goto('/promises/?tab=all&range=30d');
  const first = page.getByRole('table').getByRole('button').first();
  const name = (await first.textContent())!.trim();
  await first.click();
  await expect(page).toHaveURL(/drawer=/);
  const id = new URL(page.url()).searchParams.get('drawer')!;

  await page.goto(`/promises/?tab=all&${EMPTY}&drawer=${id}`);
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  // the customer's promises give the name the single promise lacks
  await expect(dialog).toContainText(name.slice(0, 12));
});
