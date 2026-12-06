import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { enableMf, login } from '../fixtures';
import bn from '../../src/features/mf-field/i18n/bn.json' with { type: 'json' };
import attBn from '../../src/features/mf-attendance/i18n/bn.json' with { type: 'json' };

/** Ashar Alo visits, pin approvals and leave (FR-MF-106, 140..142, 165): lists by name, chips with counts, decisions with a reason. */
const shot = async (page: Page, name: string) => { if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/${name}.png`, fullPage: true }); };
async function open(page: Page, path: string, title: string) {
  await enableMf(page);
  await login(page);
  await page.goto(path);
  await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();
}

test('visits: names, outcome chips with counts, date range and staff in the link, CSV', async ({ page }) => {
  await open(page, '/mf/visits/?range=7d', bn.visits.title);
  await expect(page.getByTestId('kpi-visits')).toBeVisible();
  const rows = page.locator('tbody tr');
  await expect(rows.first()).toBeVisible();
  await expect(rows.first()).not.toContainText(/c-\d+|u-fs-|vis-/);
  await expect(rows.first().locator('[data-testid^="visit-outcome-"]')).toBeVisible();
  await expect(page.getByRole('alert').filter({ hasText: /\S/ })).toHaveCount(0);
  const chips = page.getByRole('group', { name: bn.visits.chips.label });
  await chips.getByRole('button', { name: new RegExp(`^${bn.outcome.promised}`) }).click();
  await expect(page).toHaveURL(/outcome=promised/);
  await expect(page.locator('tbody tr [data-testid="visit-outcome-paid"]')).toHaveCount(0);
  await page.getByTestId('kpi-far').click();
  await expect(page).toHaveURL(/flag=far_from_pin/);
  await shot(page, 'mf-visits-d');
  const dl = page.waitForEvent('download');
  await page.getByTestId('visits-export').click();
  expect((await dl).suggestedFilename()).toMatch(/^visits-.*\.csv$/);
});

test('visits: a row opens a drawer with the place and the member link', async ({ page }) => {
  await open(page, '/mf/visits/?range=7d', bn.visits.title);
  await page.locator('tbody tr').first().locator('td').nth(1).click();
  const d = page.getByRole('dialog');
  await expect(d.getByRole('link', { name: bn.visits.drawer.openMember })).toBeVisible();
  await shot(page, 'mf-visits-drawer-d');
});

test('pins: queue with a map of current and proposed, counts, approve and reject with a reason', async ({ page }) => {
  await open(page, '/mf/pins/', bn.pins.title);
  await expect(page.getByTestId('kpi-pins-pending')).toBeVisible();
  const cards = page.getByTestId('pin-card');
  await expect(cards.first()).toBeVisible();
  await expect(cards.first()).toContainText(bn.pins.current);
  await expect(page.getByTestId('pin-reject').first()).toHaveAttribute('data-variant', 'destructive');
  await expect(page.getByTestId('pin-approve').first()).toHaveAttribute('data-variant', 'primary');
  await shot(page, 'mf-pins-d');
  const before = await cards.count();
  await page.getByTestId('pin-approve').first().click();
  await page.getByTestId('pin-approve-confirm').click();
  await expect(page.getByText(bn.pins.approved)).toBeVisible();
  await expect.poll(() => cards.count()).toBe(before - 1);
  await page.getByTestId('pin-reject').first().click();
  const dlg = page.getByRole('dialog');
  await dlg.getByRole('textbox').fill('পিন ঘরের কাছে নয়');
  await dlg.getByRole('button', { name: bn.pins.reject }).click();
  await expect(page.getByText(bn.pins.rejected)).toBeVisible();
  // the approved tab lists decided ones, without decision buttons
  await page.getByRole('button', { name: new RegExp(`^${bn.pins.tab.approved}`) }).click();
  await expect(page.getByTestId('pin-approve')).toHaveCount(0);
  await expect(page.getByTestId('pin-card').first()).toBeVisible();
});

test('leave: names, days, balance, status chips with counts; approve and reject with a reason', async ({ page }) => {
  await open(page, '/mf/leave/', attBn.leave.title);
  await expect(page.getByTestId('kpi-leave-pending')).toBeVisible();
  const rows = page.locator('tbody tr');
  await expect(rows.first()).toBeVisible();
  await expect(rows.first()).not.toContainText(/u-fs-|lv-/);
  await expect(page.getByRole('alert').filter({ hasText: /\S/ })).toHaveCount(0);
  const chips = page.getByRole('group', { name: attBn.leave.chips.label });
  await chips.getByRole('button', { name: new RegExp(`^${attBn.leave.s.pending}`) }).click();
  await expect(page).toHaveURL(/status=pending/);
  await shot(page, 'mf-leave-d');
  // the mock has five pending requests; read the count only once the filtered list has replaced the full one
  await expect(rows).toHaveCount(5);
  const n = await rows.count();
  await page.getByTestId('leave-approve').first().click();
  await expect(page.getByText(attBn.leave.approved)).toBeVisible();
  await expect.poll(() => rows.count()).toBe(n - 1);
  await page.getByTestId('leave-reject').first().click();
  const dlg = page.getByRole('dialog');
  await dlg.getByRole('textbox').fill('ওই সময়ে কর্মী কম');
  await dlg.getByRole('button', { name: attBn.leave.reject }).click();
  await expect(page.getByText(attBn.leave.rejected)).toBeVisible();
});

test.describe('visits, pins and leave at 390px', () => {
  test.use({ viewport: { width: 390, height: 844 } });
  for (const [path, title, key] of [['/mf/visits/?range=7d', bn.visits.title, 'visits'], ['/mf/pins/', bn.pins.title, 'pins'], ['/mf/leave/', attBn.leave.title, 'leave']] as const) {
    test(`${key}: cards and no sideways scroll`, async ({ page }) => {
      await open(page, path, title);
      await expect(page.locator('main')).toBeVisible();
      await page.waitForTimeout(600);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
      await expect(page.locator('thead:visible')).toHaveCount(0);
      await shot(page, `mf-${key}-m`);
    });
  }
});

test('promises, visits, pins and leave have no serious axe violations (list and drawer)', async ({ page }) => {
  test.setTimeout(180_000);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await enableMf(page);
  await login(page);
  const found: string[] = [];
  const check = async (label: string, include?: string) => {
    await page.waitForLoadState('networkidle');
    await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running' || a.effect?.getComputedTiming().iterations === Infinity));
    const b = new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']);
    const r = await (include ? b.include(include) : b).analyze();
    for (const v of r.violations) if (v.impact === 'serious' || v.impact === 'critical') found.push(`${label} ${v.id} (${v.nodes.length}): ${v.nodes[0]?.target.join(' ')}`);
  };
  for (const path of ['/mf/promises/', '/mf/promises/?tab=all&range=all', '/mf/visits/?range=7d', '/mf/pins/', '/mf/leave/']) {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.locator('tbody tr, [data-testid=pin-card]').first()).toBeVisible();
    await check(path);
  }
  await page.goto('/mf/promises/?tab=all&range=all');
  await page.locator('tbody tr').first().click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await check('promise drawer', '[role=dialog]');
  expect(found).toEqual([]);
});
