import { expect, test } from '@playwright/test';
import dashBn from '../../src/features/dashboard/i18n/bn.json' with { type: 'json' };
import flagsBn from '../../src/features/admin-flags/i18n/bn.json' with { type: 'json' };
import targetsBn from '../../src/features/targets/i18n/bn.json' with { type: 'json' };
import { confirmWithReason, login, nav, S } from '../fixtures';

/**
 * Page audit 2026-12-13, A6–A7: the overview shows a figure only when its module is on (CLAUDE.md §2.5), and what
 * needs a look comes right after the figures, the items with something waiting first. /targets on "All branches"
 * lists the branches to open one instead of a dead end.
 */
test('overview: the attention list sits under the figures, the waiting items first', async ({ page }) => {
  await login(page, 'admin');
  const strip = page.getByTestId('kpi-strip');
  const alerts = page.getByTestId('alerts-card');
  await expect(alerts).toBeVisible();
  await expect(strip.locator('[data-kpi]')).toHaveCount(8);
  // right after the figures, above the charts (the payment-method card sits beside the trend chart)
  const alertsTop = (await alerts.boundingBox())!.y;
  const chartTop = (await page.getByRole('heading', { name: dashBn.mixTitle }).boundingBox())!.y;
  expect(alertsTop).toBeLessThan(chartTop);
  // waiting items (data-hot=true) before the clear ones
  const hot = await alerts.locator('[data-alert]').evaluateAll((els) => els.map((e) => e.getAttribute('data-hot') === 'true'));
  expect(hot.length).toBeGreaterThan(0);
  expect(hot).toEqual([...hot].sort((a, b) => Number(b) - Number(a)));
});

test('overview: with the cash module off, the cash figure and its attention line are gone; the rest stay', async ({ page }) => {
  await login(page, 'admin');
  await expect(page.getByTestId('kpi-strip').locator('[data-kpi=cash]')).toHaveCount(1);
  await nav(page, flagsBn.title, S.admin);
  await page.locator('main').getByRole('listitem').filter({ has: page.getByText(flagsBn.names['module.cash'], { exact: true }) }).getByRole('switch').click();
  await confirmWithReason(page, 'Cash module paused during the audit week.', flagsBn.turnOff);
  await nav(page, new RegExp(`^${dashBn.title}`));
  const strip = page.getByTestId('kpi-strip');
  await expect(strip.locator('[data-kpi=collected]')).toBeVisible();
  await expect(strip.locator('[data-kpi=cash]')).toHaveCount(0);
  await expect(strip.locator('[data-kpi]')).toHaveCount(7);
  await expect(page.getByTestId('alerts-card').locator('[data-alert=cash]')).toHaveCount(0);
  await expect(page.getByTestId('alerts-card').locator('[data-alert=conflicts]')).toHaveCount(1);
});

for (const width of [390, 1440]) {
  test(`targets at ${width} px: on all branches the page lists the branches; one tap opens its targets`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await login(page, 'admin');
    await page.goto('/targets/');
    const picker = page.getByTestId('targets-branch-picker');
    await expect(picker.getByRole('heading', { name: targetsBn.pickBranch })).toBeVisible();
    const first = picker.getByRole('button').first();
    const name = (await first.locator('span').first().innerText()).trim();
    await first.click();
    await expect(picker).toHaveCount(0);
    await expect(page.getByRole('heading', { name: targetsBn.branch.title })).toBeVisible();
    // the same choice as the branch switcher at the top
    await expect(page.getByRole('banner').getByText(name).first()).toBeVisible();
    if (width < 640) expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });
}
