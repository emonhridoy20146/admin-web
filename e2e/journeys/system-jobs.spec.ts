import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import sysBn from '../../src/features/system/i18n/bn.json' with { type: 'json' };
import { login } from '../fixtures';

const J = sysBn.jobs;

/** FR-SYS-001 (1.88.0): the owner reads in plain words whether scheduled work runs, what failed and what waits. */
for (const width of [390, 1440]) {
  test.describe(`scheduled work at ${width} px`, () => {
    test.use({ viewport: { width, height: width < 640 ? 844 : 900 } });

    test('failed job first with its error, the queue to the ERP, axe clean; a stopped scheduler is said plainly', async ({ page }) => {
      await login(page, 'admin');
      await page.goto('/admin/system/#jobs');
      const card = page.getByTestId('jobs-card');
      await expect(card.getByRole('heading', { name: J.title })).toBeVisible();
      await expect(card.getByTestId('job-row').first()).toHaveAttribute('data-state', 'failed');
      await expect(card.getByTestId('job-row').first()).toContainText('ERP timeout after 30 s');
      await expect(card.getByTestId('outbox-row')).toHaveCount(1);
      if (width < 640) {
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        expect(overflow).toBeLessThanOrEqual(0);
      }
      const r = await new AxeBuilder({ page }).include('[data-testid=jobs-card]').withTags(['wcag2a', 'wcag2aa']).analyze();
      expect(r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id}: ${v.nodes[0]?.target.join(' ')}`)).toEqual([]);

      await page.evaluate(() => ((window as unknown as { __mockJobsStale: boolean }).__mockJobsStale = true));
      await page.getByRole('button', { name: /রিফ্রেশ|Refresh/ }).first().click();
      await expect(card.getByTestId('jobs-headline')).toContainText(J.stale.split('{{')[0]!.trim());
    });
  });
}
