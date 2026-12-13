import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import repBn from '../../src/features/reports/i18n/bn.json' with { type: 'json' };
import colBn from '../../src/features/collections/i18n/bn.json' with { type: 'json' };
import { login } from '../fixtures';

const ST = repBn.stuck;

/** FR-REP-014 (contract 1.91.0): what waits for a person, oldest first, a count per kind, each row opens its page. */
for (const width of [390, 1440]) {
  test.describe(`stuck items at ${width} px`, () => {
    test.use({ viewport: { width, height: width < 640 ? 844 : 900 } });

    test('kinds with counts filter the list in the link; a conflict row opens the conflicts page; axe clean', async ({ page }) => {
      await login(page, 'admin');
      await page.goto('/stuck/');
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(ST.title);
      const chips = page.getByRole('group', { name: ST.filter });
      const conflict = chips.getByRole('button', { name: new RegExp(ST.kind.collection_conflict) });
      await expect(conflict).toBeVisible();
      await conflict.click();
      await expect(page).toHaveURL(/kind=collection_conflict/);
      const rows = page.locator('main').getByText(ST.kind.collection_conflict).filter({ visible: true });
      await expect(rows.first()).toBeVisible();
      if (width < 640) {
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        expect(overflow).toBeLessThanOrEqual(0);
      }
      await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running' || a.effect?.getComputedTiming().iterations === Infinity));
      const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
      expect(r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id}: ${v.nodes[0]?.target.join(' ')}`)).toEqual([]);
      await page.locator('main a[href^="/collections/conflicts/"]').filter({ visible: true }).first().click();
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(colBn.conflicts);
    });
  });
}
