import { expect, test, type Page } from '@playwright/test';
import inboxBn from '../../src/features/inbox/i18n/bn.json' with { type: 'json' };
import cashBn from '../../src/features/cash/i18n/bn.json' with { type: 'json' };
import commonBn from '../../src/shared/i18n/common.bn.json' with { type: 'json' };
import { login } from '../fixtures';

/**
 * Study 2026-12-12: when a request failed, pages showed ৳0 / 0 under the error banner, an endless skeleton, or
 * "all clear". A figure that could not be read now says so ("—", "আনা যায়নি"), next to the banner with its request id.
 * `window.__mockFail` (mock API only) makes the listed GET paths answer 500.
 */
async function failing(page: Page, paths: string[]) {
  await page.addInitScript((p) => ((window as unknown as { __mockFail: string[] }).__mockFail = p), paths);
}

test('dashboard: a failed overview shows "—" on every KPI, never ৳0, and the month chart says it could not load', async ({ page }) => {
  await failing(page, ['/dashboard/overview', '/reports/branch-trends']);
  await login(page, 'admin');
  const strip = page.getByTestId('kpi-strip');
  await expect(page.getByRole('alert').first()).toBeVisible({ timeout: 20_000 });
  await expect(strip.getByTestId('kpi-failed')).toHaveCount(8);
  await expect(strip).not.toContainText('৳০');
  await expect(strip.getByTestId('kpi-failed').first()).toContainText(commonBn.errors.notLoaded);
  await expect(page.getByTestId('chart-failed')).toBeVisible();
});

test('cash: failed positions show a banner and "—", not ৳0', async ({ page }) => {
  await failing(page, ['/cash/positions', '/cash/deposits']);
  await login(page, 'admin');
  await page.goto('/cash/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(cashBn.title);
  await expect(page.getByRole('alert').first()).toBeVisible({ timeout: 20_000 });
  await expect(page.getByTestId('kpi-failed')).toHaveCount(4);
});

test('inbox: a failed list shows the banner, never "all clear"', async ({ page }) => {
  await failing(page, ['/inbox']);
  await login(page, 'admin');
  await page.goto('/inbox/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(inboxBn.title);
  await expect(page.getByRole('alert').first()).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText(inboxBn.emptyTitle)).toHaveCount(0);
});
