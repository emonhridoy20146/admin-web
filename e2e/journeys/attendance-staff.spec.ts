import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import attBn from '../../src/features/attendance/i18n/bn.json' with { type: 'json' };
import staffBn from '../../src/features/staff/i18n/bn.json' with { type: 'json' };
import { login } from '../fixtures';

// Audit list B (2): attendance — chips for not started / absent / on leave, the row's actions in one ⋯ menu;
// staff — every KPI opens its list, target share in words on phone cards, the drawer links the day's route.
const NOW = new Date('2026-12-10T11:00:00+06:00');
const axe = async (page: Page) => {
  await page.mouse.move(1, 1);
  await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running' || a.effect?.getComputedTiming().iterations === Infinity));
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
  return r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id}: ${v.nodes[0]?.target.join(' ')}`);
};

for (const width of [390, 1440]) {
  test(`attendance at ${width} px: not started / absent / leave chips; row actions in one menu; axe clean`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.clock.setFixedTime(NOW);
    await login(page, 'admin');
    await page.goto('/attendance/');
    const group = page.getByRole('group', { name: attBn.filter.label });
    for (const k of ['not_started', 'absent', 'leave'] as const) await expect(group.getByRole('button', { name: new RegExp(attBn.filter[k]) })).toBeVisible();
    await group.getByRole('button', { name: new RegExp(attBn.filter.not_started) }).click();
    await expect(page).toHaveURL(/filter=not_started/);
    await group.getByRole('button', { name: new RegExp(attBn.filter.all) }).click();
    if (width >= 640) {
      // no text buttons repeated on every row: one ⋯ per row, holding both actions
      await expect(page.locator('tbody tr').first().getByRole('button', { name: attBn.correct })).toHaveCount(0);
      await page.locator('tbody tr').first().getByTestId('row-actions').click();
      await expect(page.getByRole('menuitem', { name: attBn.correct })).toBeVisible();
      await expect(page.getByRole('menuitem', { name: attBn.override.action })).toBeVisible();
      await page.keyboard.press('Escape');
    }
    expect(await axe(page)).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  });

  test(`staff at ${width} px: KPIs open their lists; route link in the drawer; axe clean`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.clock.setFixedTime(NOW);
    await login(page, 'admin');
    await page.goto('/staff/');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(staffBn.title);
    const kpi = page.getByTestId('staff-kpi-link');
    await expect(kpi).toHaveCount(3);
    await expect(kpi.first()).toHaveAttribute('href', /\/collections\/\?from=2026-12-10&to=2026-12-10/);
    if (width < 640) await expect(page.getByTestId('perf-target-pct').filter({ visible: true }).first()).toBeVisible();
    expect(await axe(page)).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
    // the drawer: the day's route of that person
    // the table on a wide screen, the card list on a phone (as staff-day.spec)
    await page.locator('main tbody tr, main ul[aria-label] > li').filter({ visible: true }).first().getByRole('button').first().click();
    await expect(page).toHaveURL(/drawer=/);
    const route = page.getByRole('dialog').getByRole('link', { name: staffBn.link.route });
    await expect(route).toHaveAttribute('href', /\/routes\/\?user=.+&date=2026-12-10/);
  });
}
