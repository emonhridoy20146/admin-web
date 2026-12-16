import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import systemBn from '../../src/features/system/i18n/bn.json' with { type: 'json' };
import { login } from '../fixtures';

// Audit list B (1): the System page in plain words. Problem phones only until asked for all; raw errors folded into
// "Technical details"; one ERP status on the page; collections that could not be posted to the ERP are the top alert.
for (const width of [390, 1440]) {
  test(`system page at ${width} px: problems first, plain errors, one ERP status, post-failed alert; axe clean`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await login(page, 'admin');
    await page.goto('/admin/system/');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(systemBn.title);

    // money first: the failed posts are an alert at the top that opens their list
    const alert = page.getByTestId('post-failed-alert');
    await expect(alert).toBeVisible();
    await expect(alert.getByRole('link', { name: systemBn.postFailed.open })).toHaveAttribute('href', /status=posting_failed/);

    // the server card points at the ERP card instead of a second, different ERP status
    await expect(page.getByTestId('health-erp')).toContainText(systemBn.erpOne);

    // plain words up front, the raw text only under "Technical details"
    const err = page.getByTestId('sync-error').locator('visible=true').first();
    await expect(err).toContainText(systemBn.sync.errors.IDEMPOTENCY_MISMATCH);
    await expect(page.getByText('IDEMPOTENCY_MISMATCH: collection 7f3a… rejected').locator('visible=true')).toHaveCount(0);
    await err.getByText(systemBn.details).click();
    await expect(err.getByText('IDEMPOTENCY_MISMATCH: collection 7f3a… rejected')).toBeVisible();

    // problems only; "show all" lists every phone and is kept in the link
    const toggle = page.getByTestId('sync-toggle');
    const count = async () => (width >= 640 ? page.locator('[data-table-id="sync-health"] tr[data-row-key], table tr[data-row-key]') : page.locator('main ul > li').filter({ hasText: new RegExp(`^${systemBn.sync.unknown}|(${[systemBn.level.ok, systemBn.level.warn, systemBn.level.bad].join('|')})`) }).filter({ hasNot: page.getByTestId('job-row') }).filter({ hasNot: page.getByTestId('outbox-row') })).count();
    const before = await count();
    await toggle.click();
    await expect(page).toHaveURL(/phones=all/);
    await expect.poll(count).toBeGreaterThan(before);
    await toggle.click();
    await expect(page).not.toHaveURL(/phones=all/);

    await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running' || a.effect?.getComputedTiming().iterations === Infinity));
    const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
    expect(r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id}: ${v.nodes[0]?.target.join(' ')}`)).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  });
}
