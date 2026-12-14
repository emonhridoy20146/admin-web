import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import settingsBn from '../../src/features/admin-settings/i18n/bn.json' with { type: 'json' };
import { login } from '../fixtures';

/**
 * Page audit (Settings split): the settings page was every section on one long page, with its section list only on wide
 * screens. A row of section chips on every screen opens one section at a time (`s` in the link; "All" keeps the old
 * page); unsaved changes show as a dot on their section and stay while you move between sections; a save with a
 * mistake opens the section that has it.
 */
for (const width of [390, 1440]) {
  test(`settings at ${width} px: one section at a time, changes follow you, a mistake opens its section; axe clean`, async ({ page }) => {
    await page.setViewportSize({ width, height: width < 640 ? 844 : 900 });
    await login(page, 'admin');
    await page.goto('/admin/settings/');
    const chips = page.getByTestId('settings-sections');
    await expect(chips.locator('[data-section=all]')).toHaveAttribute('aria-current', 'true');
    // every section on "All"
    await expect(page.locator('#set-duty')).toBeVisible();
    await expect(page.locator('#set-cash')).toHaveCount(1);
    // one section
    await chips.locator('[data-section=duty]').click();
    await expect(page).toHaveURL(/s=duty/);
    await expect(page.locator('#set-duty')).toBeVisible();
    await expect(page.locator('#set-cash')).toHaveCount(0);
    // a change, then another section: the change stays and its section has a dot
    const grace = page.locator('#set-duty').getByLabel(settingsBn.fields['duty.lateGraceMin'].label, { exact: true }).first();
    const was = await grace.inputValue();
    await grace.fill('999');
    await chips.locator('[data-section=cash]').click();
    await expect(page.locator('#set-cash')).toBeVisible();
    await expect(chips.locator('[data-section=duty] span[aria-label]')).toBeVisible();
    // saving with a mistake (999 > 240) opens the section that has it
    await page.getByRole('button', { name: settingsBn.review }).click();
    await expect(page).toHaveURL(/s=duty/);
    await expect(page.locator('#set-duty')).toBeVisible();
    await expect(chips.locator('[data-section=duty] span[aria-label]')).toHaveAttribute('aria-label', settingsBn.sectionHasError);
    await grace.fill(was);
    // the link opens the same section
    await page.reload();
    await expect(page.locator('#set-duty')).toBeVisible();
    await expect(page.locator('#set-cash')).toHaveCount(0);
    // Maps and branch points are sections too
    await chips.locator('[data-section=maps]').click();
    await expect(page.getByTestId('settings-maps-link')).toBeVisible();
    await expect(page.locator('#set-duty')).toHaveCount(0);
    if (width < 640) expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.waitForLoadState('networkidle');
    const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
    expect(r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => v.id)).toEqual([]);
  });
}
