import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator, type Page } from '@playwright/test';
import attBn from '../../src/features/attendance/i18n/bn.json' with { type: 'json' };
import hrBn from '../../src/features/hr/i18n/bn.json' with { type: 'json' };
import commonBn from '../../src/shared/i18n/common.bn.json' with { type: 'json' };
import { login } from '../fixtures';

/**
 * FR-W-082 (owner request 2026-12-02; contract 1.60.0, field-api FR-ATT-017 / ADR-079): a super admin overrides a
 * staff member's day with a reason. The mock seeds, on the last working day before today, the second field staff
 * member of the first branch as absent (ERP updated) and the third as half day (ERP refused). The ERP has finalized
 * every payroll month before last month (409 LOCKED). Time is pinned to midday Dhaka (CLAUDE.md §6): the day is
 * Tuesday 2026-12-01.
 */
const NOW = new Date('2026-12-02T12:00:00+06:00');
const DAY = '2026-12-01';
const LOCKED_DAY = '2026-10-14';

async function settle(page: Page) {
  await page.waitForLoadState('networkidle');
  await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running' || a.effect?.getComputedTiming().iterations === Infinity));
}
async function seriousAxe(page: Page, include?: string) {
  let b = new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']);
  if (include) b = b.include(include);
  const r = await b.analyze();
  return r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id} (${v.nodes.length}): ${v.nodes[0]?.target.join(' ')}`);
}
const rowsOf = (page: Page, width: number): Locator => (width < 640 ? page.locator('main ul.sm\\:hidden > li') : page.locator('main table tbody tr'));
/** "n / m" of the first KPI → n */
async function worked(page: Page): Promise<number> {
  const text = (await page.locator('main dl dd').first().textContent()) ?? '';
  return Number(text.split('/')[0]!.replace(/[০-৯]/g, (c) => String('০১২৩৪৫৬৭৮৯'.indexOf(c))).replace(/[^\d]/g, ''));
}

for (const width of [390, 1440]) {
  test.describe(`attendance override at ${width} px`, () => {
    test.use({ viewport: { width, height: width < 640 ? 844 : 900 } });

    test('badge on overridden days; drawer shows reason, by, ERP state, history; remove with auto; matrix menu; axe clean', async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.clock.setFixedTime(NOW);
      await login(page);

      await page.goto(`/attendance/?date=${DAY}`);
      await expect(page.locator('main dl dd').first()).toContainText('/');
      await settle(page);
      const rows = rowsOf(page, width);
      const overridden = rows.filter({ has: page.getByTestId('override-badge') });
      await expect(overridden).toHaveCount(2);
      const badge = overridden.first().getByTestId('override-badge');
      await expect(badge).toHaveText(commonBn.status.att_overridden);
      await expect(badge.locator('svg')).toHaveCount(1);
      const workedBefore = await worked(page);

      // the absent one: open the day
      await overridden.first().getByTestId('override-badge').click();
      const drawer = page.getByRole('dialog');
      const panel = drawer.getByTestId('override-panel');
      await expect(panel).toBeVisible();
      await expect(panel.getByTestId('override-status')).toHaveText(attBn.override.status.absent);
      await expect(panel).toContainText('অফিসে ছিল না, ফোন থেকে হাজিরা দিয়েছে');
      await expect(panel).toContainText('Super Admin');
      await expect(panel.getByTestId('override-erp')).toHaveAttribute('data-state', 'synced');
      await expect(panel.getByTestId('override-history').getByRole('listitem')).toHaveCount(1);
      // the punches stay as evidence
      await expect(drawer.getByTestId('attendance-event').first()).toBeVisible();
      await settle(page);
      expect(await seriousAxe(page, '[role=dialog]')).toEqual([]);

      // remove it: "auto" is offered first while an override is in force; the sentence names the person and the date
      await panel.getByRole('button', { name: /ওভাররাইড করুন/ }).click();
      const dialog = page.getByRole('dialog', { name: attBn.override.title });
      await expect(dialog).toBeVisible();
      await expect(dialog.getByLabel(attBn.override.newStatus)).toHaveValue('auto');
      await expect(dialog.getByTestId('override-preview')).toContainText('override তুলে দেওয়া হবে');
      await settle(page);
      expect(await seriousAxe(page, '[role=dialog]')).toEqual([]);
      await dialog.getByRole('textbox').fill('ভুল করে দেওয়া হয়েছিল');
      await dialog.getByRole('button', { name: attBn.override.confirm }).click();
      await expect(dialog).toBeHidden();
      await expect(panel).toContainText(attBn.override.none);
      await expect(panel.getByTestId('override-history').getByRole('listitem')).toHaveCount(2);
      await expect(panel.getByTestId('override-erp')).toHaveAttribute('data-state', 'pending');
      await page.keyboard.press('Escape');
      await expect(rows.filter({ has: page.getByTestId('override-badge') })).toHaveCount(1);
      // the check-in counts again
      await expect.poll(() => worked(page)).toBe(workedBefore + 1);

      // month matrix (client-side: a reload re-seeds the mock): the half-day override is marked; a cell opens a menu
      await page.getByRole('group', { name: attBn.view.label }).getByRole('button', { name: attBn.view.month }).click();
      await settle(page);
      const marked = page.locator('[data-testid=matrix-cell][data-overridden]');
      await expect(marked).toHaveCount(1);
      await expect(marked).toHaveAttribute('aria-label', new RegExp(commonBn.status.att_overridden));
      await marked.click();
      await page.getByRole('menuitem', { name: attBn.override.action }).click();
      const again = page.getByRole('dialog', { name: attBn.override.title });
      await expect(again).toBeVisible();
      await expect(again.getByLabel(attBn.override.newStatus)).toHaveValue('auto');
      await page.keyboard.press('Escape');
      await expect(page.getByTestId('manual-half-days')).toHaveCount(1);
    });

    test('ERP refusal on the data-quality page; a finalized payroll month is said in words', async ({ page }) => {
      test.skip(width < 640, 'the row action is in the table (≥ 640 px); the drawer path is covered above');
      await page.clock.setFixedTime(NOW);
      await login(page);

      await page.goto('/admin/hr/');
      await expect(page.getByText(hrBn.dq.kinds.override).first()).toBeVisible();

      await page.goto(`/attendance/?date=${LOCKED_DAY}`);
      await expect(page.locator('main dl dd').first()).toContainText('/');
      await settle(page);
      // audit list B: the row's actions sit in its ⋯ menu
      await page.getByTestId('row-actions').first().click();
      await page.getByTestId('override-row').click();
      const dialog = page.getByRole('dialog', { name: attBn.override.title });
      await expect(dialog.getByLabel(attBn.override.newStatus)).toHaveValue('absent');
      await expect(dialog.getByTestId('override-preview')).toContainText(attBn.override.status.absent);
      await dialog.getByRole('textbox').fill('অফিসে ছিল না');
      await dialog.getByRole('button', { name: attBn.override.confirm }).click();
      await expect(dialog.getByRole('alert')).toContainText(commonBn.errors.ATT_OVERRIDE_LOCKED);
    });
  });
}
