import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator, type Page } from '@playwright/test';
import promBn from '../../src/features/promises/i18n/bn.json' with { type: 'json' };
import { login } from '../fixtures';

/**
 * FR-W-084 (owner complaint 2026-12-03; contract 1.64.0, field-api FR-PRM-009 / ADR-080): on the customer page the
 * promise history says who made each promise ("name · branch code", and the owner when someone else), who paid towards
 * it (field collector, ERP employee on the payment) and the promises of every month. When the office makes a new
 * promise after staff A's, the office is "promised by". Checked at 390 and 1440 px with axe.
 */
async function axe(page: Page) {
  await page.waitForLoadState('networkidle');
  await page.mouse.move(1, 1);
  await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running' || a.effect?.getComputedTiming().iterations === Infinity));
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
  expect(r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
}
// the mock answers names in the panel's language
const ADMIN = /Rafiqul Islam Howlader|রফিকুল ইসলাম হাওলাদার/;

for (const width of [390, 1440]) {
  test.describe(`who promised at ${width} px`, () => {
    test.use({ viewport: { width, height: width < 640 ? 844 : 900 } });

    test('history names maker · branch, payers and months; a new office promise becomes "promised by"', async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      // the mock seed is relative to "now": pin the day the journey was written for (CLAUDE.md §6)
      await page.clock.setFixedTime(new Date('2026-12-03T12:00:00+06:00'));
      await login(page);
      // a customer whose latest promise broke: open its history from the broken list
      await page.goto('/promises/?tab=broken');
      const drawerOpen = page.getByTestId('promise-mark').filter({ visible: true }).first();
      await expect(drawerOpen).toBeVisible();
      if (width < 640) await page.locator('ul.sm\\:hidden > li').first().locator('button[data-card-open]').click();
      else await page.locator('table tbody tr').first().click({ position: { x: 8, y: 8 } });
      await page.getByRole('dialog').getByRole('link', { name: promBn.broken.openHistory }).click();
      await expect(page).toHaveURL(/\/customers\/[^/]+\/\?tab=promises/);

      const tab = page.getByTestId('promise-history');
      // who made it, with the branch code
      await expect(tab.getByTestId('history-made-by').filter({ visible: true }).first()).toHaveText(/ · [A-Z]{3}\d{2}$/);
      // the promises of every month of the history
      const months = tab.getByTestId('promise-months');
      await expect(months.getByRole('heading', { name: promBn.history.months.title })).toBeVisible();
      await expect(months.getByTestId('promise-months-row').first()).toBeVisible();
      await axe(page);

      // the row opens the promise: who made it and what came towards it
      // the history list (the first table of the tab; the month table comes after it)
      const list: Locator = width < 640 ? tab.locator('ul.sm\\:hidden > li') : tab.locator('table').first().locator('tbody tr');
      if (width < 640) await list.first().locator('button[data-card-open]').click();
      else await list.first().click({ position: { x: 8, y: 8 } });
      const drawer = page.getByRole('dialog');
      await expect(drawer.getByTestId('drawer-made-by')).toHaveText(/ · [A-Z]{3}\d{2}/);
      await expect(drawer.getByRole('heading', { name: promBn.outcome.title })).toBeVisible();
      await axe(page);

      // the office follows the broken promise up: the office is now "promised by" (the complaint)
      await drawer.getByRole('button', { name: promBn.followUp.action }).click();
      const dlg = page.getByRole('dialog', { name: promBn.followUp.title });
      await dlg.locator('input[type=number]').fill('1500');
      await dlg.getByRole('button', { name: new RegExp(promBn.followUp.confirm) }).click();
      await expect(dlg).toBeHidden();
      await expect(page.getByRole('dialog').getByTestId('drawer-made-by')).toContainText(ADMIN);
      await page.keyboard.press('Escape');
      await expect(tab.getByTestId('promise-now').locator('xpath=..')).toContainText(ADMIN);
      await expect(tab.getByTestId('history-made-by').filter({ visible: true }).first()).toContainText(ADMIN);
    });
  });
}
