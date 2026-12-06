import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { enableMf, login } from '../fixtures';
import bn from '../../src/features/mf-attendance/i18n/bn.json' with { type: 'json' };

const SHOT = process.env.SHOT_DIR;
const shot = async (page: Page, name: string) => { if (SHOT) await page.screenshot({ path: `${SHOT}/${name}.png`, fullPage: true }); };
const noSideScroll = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);

/** Ashar Alo attendance at 390 px: cards, not a wide table (FR-MF-160). */
test('Microfinance attendance on a phone: day cards, month cards, the drawer; no sideways page scroll', async ({ page }) => {
  await enableMf(page);
  await login(page);
  await page.goto('/mf/attendance/');
  await expect(page.getByRole('heading', { level: 1, name: bn.title })).toBeVisible();
  await expect(page.getByTestId('kpi-present')).toBeVisible();
  await expect(page.locator('span:visible', { hasText: 'FS-001' }).first()).toBeVisible();
  await noSideScroll(page);
  await shot(page, 'm-day');
  await page.locator('span:visible', { hasText: 'FS-001' }).first().click();
  await expect(page.getByTestId('att-drawer')).toBeVisible();
  await shot(page, 'm-drawer');
  await page.goto('/mf/attendance/?view=month');
  await expect(page.getByTestId('att-month-card')).toHaveCount(8);
  await noSideScroll(page);
  await shot(page, 'm-month');
});

/** The fix dialog at 390 px: a sheet over the page, the main button in view without scrolling, 44 px targets. */
test('Microfinance attendance on a phone: the fix dialog is a full-width sheet with reachable buttons', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' }); // the dialog pops in with a scale; measure it settled
  await enableMf(page);
  await login(page);
  await page.goto('/mf/attendance/');
  await expect(page.getByTestId('kpi-present')).toBeVisible();
  // a phone shows cards, not row buttons: tap the card, then "Mark absent" in the drawer header
  await page.locator('span:visible', { hasText: 'FS-003' }).first().click();
  await expect(page.getByTestId('att-drawer')).toBeVisible();
  await page.getByTestId('att-drawer-absent').click();
  const dlg = page.getByRole('dialog', { name: bn.edit.title });
  await expect(dlg.getByTestId('att-opt-absent')).toHaveAttribute('aria-pressed', 'true');
  await noSideScroll(page);
  await shot(page, 'm-fix-absent');
  const vp = page.viewportSize()!;
  const box = (await dlg.boundingBox())!;
  expect(box.width).toBeGreaterThanOrEqual(vp.width - 1);
  const save = dlg.getByTestId('att-edit-save');
  const sb = (await save.boundingBox())!;
  expect(sb.y + sb.height).toBeLessThanOrEqual(vp.height);
  expect(sb.height).toBeGreaterThanOrEqual(44);
  for (const t of ['att-mode-status', 'att-mode-punch', 'att-opt-absent', 'att-opt-leave', 'att-reason-sick']) expect((await dlg.getByTestId(t).boundingBox())!.height).toBeGreaterThanOrEqual(44);
  const r = await new AxeBuilder({ page }).include('[role=dialog]').withTags(['wcag2a', 'wcag2aa']).analyze();
  expect(r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id}: ${v.nodes[0]?.target.join(' ')}`)).toEqual([]);
  await dlg.getByTestId('att-mode-punch').click();
  for (const t of ['att-type-work_in', 'att-type-work_out']) expect((await dlg.getByTestId(t).boundingBox())!.height).toBeGreaterThanOrEqual(44);
  expect((await dlg.getByLabel(bn.edit.time).boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await noSideScroll(page);
  await shot(page, 'm-fix-punch');
});
