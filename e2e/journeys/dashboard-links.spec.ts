import { expect, test } from '@playwright/test';
import dashBn from '../../src/features/dashboard/i18n/bn.json' with { type: 'json' };
import colBn from '../../src/features/collections/i18n/bn.json' with { type: 'json' };
import commonBn from '../../src/shared/i18n/common.bn.json' with { type: 'json' };
import { login } from '../fixtures';

/**
 * "Every KPI links to its list" (CLAUDE.md §3), study 2026-12-12: the dashboard's mobile-money figure opened all of
 * the day's collections, cash included. With contract 1.84.0 it opens `method=non_cash` (`nonCash=true`): only
 * non-cash rows, and the list's total is the figure that was clicked.
 */
test('dashboard: the mobile money figure opens only non-cash collections, with the same total', async ({ page }) => {
  await login(page, 'admin');
  await expect(page.getByRole('heading', { name: dashBn.mixTitle })).toBeVisible();
  // the mobile row of the payment-method card (bKash · Nagad · Rocket)
  const mobile = page.locator('main a[href*="method=non_cash"]').filter({ hasText: commonBn.method.bkash });
  await expect(mobile).toHaveCount(1);
  const figure = (await mobile.locator('.tabular').last().innerText()).trim();
  await mobile.click();
  await expect(page).toHaveURL(/method=non_cash/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(colBn.title);
  await expect(page.getByLabel(colBn.col.method).first()).toHaveValue('non_cash');
  await expect(page.locator('tbody tr').first()).toBeVisible();
  for (const cell of await page.locator('tbody tr').all()) await expect(cell).not.toContainText(commonBn.method.cash);
  await expect(page.getByTestId('collections-total')).toHaveText(figure);
});
