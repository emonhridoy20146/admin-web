import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import repBn from '../../src/features/reports/i18n/bn.json' with { type: 'json' };
import colBn from '../../src/features/collections/i18n/bn.json' with { type: 'json' };
import { dmyBn, login, nav, S } from '../fixtures';

const MD = repBn.md;

/** FR-REP-013 (contract 1.90.0): where the money of one day is now; the ERP's own figure apart; every figure opens its list. */
for (const width of [390, 1440]) {
  test.describe(`money of the day at ${width} px`, () => {
    test.use({ viewport: { width, height: width < 640 ? 844 : 900 } });

    test('KPIs add up, each branch shows the ERP apart with "as of", a figure opens its list; axe clean', async ({ page }) => {
      await login(page, 'admin');
      if (width >= 640) await nav(page, MD.title, S.collections);
      else await page.goto('/money-day/');
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(MD.title);
      const kpis = page.getByTestId('md-kpis');
      await expect(kpis.getByRole('link')).toHaveCount(4);
      await expect(page.getByTestId('md-disagree')).toHaveCount(0);
      await expect(page.getByTestId('md-branch').first()).toBeVisible();
      const erp = page.getByTestId('md-erp').first();
      await expect(erp).toContainText(MD.erpReported);
      await expect(erp).toContainText(MD.erpApart);
      if (width < 640) {
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        expect(overflow).toBeLessThanOrEqual(0);
      }
      await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running' || a.effect?.getComputedTiming().iterations === Infinity));
      const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
      expect(r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id}: ${v.nodes[0]?.target.join(' ')}`)).toEqual([]);

      // yesterday through the link, then the collected KPI opens that day's collections
      const y = new Date(Date.now() + 6 * 3600_000 - 86400_000).toISOString().slice(0, 10);
      await page.goto(`/money-day/?date=${y}`);
      await expect(page.getByLabel(MD.date)).toHaveValue(dmyBn(y));
      await page.getByTestId('md-kpis').getByRole('link').first().click();
      await expect(page).toHaveURL(new RegExp(`/collections/\\?from=${y}&to=${y}`));
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(colBn.title);
    });
  });
}
