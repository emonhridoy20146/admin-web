import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import rbacBn from '../../src/features/admin-rbac/i18n/bn.json' with { type: 'json' };
import commonBn from '../../src/shared/i18n/common.bn.json' with { type: 'json' };
import { login } from '../fixtures';

/**
 * Page audit (Permissions): the matrix of every key was one 6,400 px page, and on a phone four of the five role
 * columns were off screen. Words and a module narrow every tab (in the link); on a phone one role column is shown.
 */
test('permissions: find keys by words, narrow to a module, the filter stays across tabs and in the link', async ({ page }) => {
  await login(page, 'admin');
  await page.goto('/admin/permissions/');
  const table = page.getByTestId('rbac-role-table');
  const rows = table.locator('tbody th[scope=row]');
  await expect(rows.first()).toBeVisible();
  const all = await rows.count();
  expect(all).toBeGreaterThan(50);
  await page.getByRole('searchbox', { name: rbacBn.filter.search }).fill('cash.deposit');
  await expect(page).toHaveURL(/q=cash.deposit/);
  await expect(rows).toHaveCount(3);
  for (const r of await rows.all()) await expect(r).toContainText('cash.deposit');
  await expect(page.getByTestId('rbac-count')).toContainText('৩');
  // the same words narrow the branch tab
  await page.getByRole('tab', { name: rbacBn.tabs.branch }).click();
  await expect(page.locator('[role=tabpanel]:visible').getByText('cash.deposit.record')).toBeVisible();
  await expect(page.locator('[role=tabpanel]:visible').getByText('user.view', { exact: true })).toHaveCount(0);
  // nothing matches → says so
  await page.getByRole('searchbox', { name: rbacBn.filter.search }).fill('zzzz-nothing');
  await expect(page.getByText(rbacBn.filter.none)).toBeVisible();
  // clear, then one module
  await page.getByRole('button', { name: rbacBn.filter.clear }).click();
  await expect(page).not.toHaveURL(/q=/);
  await page.getByRole('tab', { name: rbacBn.tabs.roles }).click();
  await expect(page).not.toHaveURL(/tab=/);
  await page.getByRole('combobox', { name: rbacBn.filter.module }).selectOption('cash');
  await expect(page).toHaveURL(/mod=cash/);
  for (const r of await rows.all()) await expect(r).toContainText('cash.');
  expect(await rows.count()).toBeLessThan(all);
});

test('permissions at 390 px: one role column at a time, chosen above the table; no sideways scroll; axe clean', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await login(page, 'admin');
  await page.goto('/admin/permissions/');
  const table = page.getByTestId('rbac-role-table');
  const heads = table.locator('thead th').filter({ visible: true });
  await expect(heads).toHaveCount(2);
  await expect(heads.nth(1)).toHaveText(commonBn.role.branch_manager);
  await page.getByTestId('rbac-role-one').selectOption('viewer');
  await expect(page).toHaveURL(/r=viewer/);
  await expect(heads.nth(1)).toHaveText(commonBn.role.viewer);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  const box = (await table.boundingBox())!;
  expect(box.width).toBeLessThanOrEqual(390);
  await page.waitForLoadState('networkidle');
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
  expect(r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => v.id)).toEqual([]);
});
