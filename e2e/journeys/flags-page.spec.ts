import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import flagsBn from '../../src/features/admin-flags/i18n/bn.json' with { type: 'json' };
import { login } from '../fixtures';

// Audit list B (1): feature flags in groups with a Bangla name and a plain description for every flag; owner, review
// date and code in the branch panel; turning off a money module says what staff lose before the reason is asked.
for (const width of [390, 1440]) {
  test(`flags at ${width} px: groups, names for every flag, money impact on turning off; axe clean`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await login(page, 'admin');
    await page.goto('/admin/flags/');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(flagsBn.title);
    for (const g of ['money', 'field', 'map', 'admin', 'microfinance'] as const) {
      await expect(page.getByRole('heading', { level: 2, name: flagsBn.groups[g] })).toBeVisible();
    }
    const main = page.locator('main');
    // no raw keys or developer notes on the rows
    await expect(main.getByText(/^module\./)).toHaveCount(0);
    await expect(main.getByText(/\(1\.\d+\.0|OD-\d+/)).toHaveCount(0);
    await expect(page.getByTestId('flag-group-field')).toContainText(flagsBn.names['module.cowork']);
    await expect(page.getByTestId('flag-group-money')).toContainText(flagsBn.names['module.cash']);

    // the code, owner and review date are in the branch panel
    const cash = page.locator('main').getByRole('listitem').filter({ has: page.getByText(flagsBn.names['module.cash'], { exact: true }) });
    await cash.getByRole('button', { name: flagsBn.editBranches }).click();
    await expect(cash).toContainText('module.cash');

    // turning off cash says what staff lose
    await cash.getByRole('switch').click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByTestId('flag-impact')).toHaveText(flagsBn.impact['module.cash']);
    await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running' || a.effect?.getComputedTiming().iterations === Infinity));
    const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
    expect(r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id}: ${v.nodes[0]?.target.join(' ')}`)).toEqual([]);
    await page.keyboard.press('Escape');
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  });
}
