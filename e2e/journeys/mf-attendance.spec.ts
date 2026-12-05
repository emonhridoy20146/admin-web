import { expect, test, type Page } from '@playwright/test';
import { enableMf, login } from '../fixtures';
import bn from '../../src/features/mf-attendance/i18n/bn.json' with { type: 'json' };

const SHOT = process.env.SHOT_DIR;
const shot = async (page: Page, name: string) => { if (SHOT) await page.screenshot({ path: `${SHOT}/${name}.png`, fullPage: true }); };

/** Ashar Alo attendance (FR-MF-160..166): summary, filters in the address, day drawer, month heat map, CSV, corrections. */
test.beforeEach(async ({ page }) => {
  await enableMf(page);
  await login(page);
  await page.goto('/mf/attendance/');
  await expect(page.getByRole('heading', { level: 1, name: bn.title })).toBeVisible();
  await expect(page.getByTestId('kpi-present')).toBeVisible();
});

test('day: summary strip, status chips and search live in the address', async ({ page }) => {
  await expect(page.getByTestId('att-kpis').getByText(bn.kpi.late, { exact: true })).toBeVisible();
  await shot(page, 'day');
  await page.getByRole('button', { name: new RegExp(`^${bn.filter.absent}`) }).click();
  await expect(page).toHaveURL(/status=absent/);
  const rows = page.locator('tbody tr');
  await expect(rows.first()).toBeVisible();
  for (const s of await page.getByTestId('att-status').all()) await expect(s).toContainText(bn.s.absent);
  await page.getByRole('button', { name: new RegExp(`^${bn.filter.all}`) }).click();
  await page.getByRole('searchbox', { name: bn.search.label }).fill('FS-001');
  await expect(page).toHaveURL(/q=FS-001/);
  await expect(page.locator('tbody tr')).toHaveCount(1);
});

test('day: the shared day picker moves the date; no raw i18n keys on screen', async ({ page }) => {
  await expect(page.getByText(/returned an object|key '/)).toHaveCount(0);
  await page.getByTestId('date-range').click();
  await page.getByRole('button', { name: /^গতকাল/ }).click();
  await expect(page).toHaveURL(/date=\d{4}-\d{2}-\d{2}/);
  await expect(page.getByTestId('kpi-present')).toBeVisible();
});

test('day: a person opens in the drawer with punches, photo and map; correct from there', async ({ page }) => {
  await page.goto('/mf/attendance/?drawer=u-fs-1');
  const drawer = page.getByTestId('att-drawer');
  await expect(drawer).toBeVisible();
  await expect(drawer.getByTestId('att-punch').first()).toBeVisible();
  await expect(drawer.getByTestId('att-photo').first()).toBeVisible();
  await expect(drawer.getByTestId('att-map')).toBeVisible();
  await shot(page, 'drawer');
  await page.getByRole('button', { name: bn.correct, exact: true }).click();
  const dlg = page.getByRole('dialog', { name: bn.edit.title });
  await dlg.getByRole('button', { name: bn.edit.save }).click();
  await expect(dlg.getByText(bn.edit.errors.reason)).toBeVisible();
  // 00:00 is never in the future on today's Dhaka date; the default 09:00 is rejected before 09:00 Dhaka (the page's own rule)
  await dlg.getByLabel(bn.edit.time).fill('00:00');
  await dlg.getByLabel(bn.edit.reason).fill('ফোন বন্ধ ছিল');
  await shot(page, 'edit');
  await dlg.getByRole('button', { name: bn.edit.save }).click();
  await expect(dlg).toBeHidden();
  await expect(page.getByText(/যোগ হয়েছে/)).toBeVisible();
});

test('day: set a past day status with a reason; the row shows the manager badge', async ({ page }) => {
  const yesterday = new Date(Date.now() + 6 * 3600_000 - 86400_000).toISOString().slice(0, 10);
  await page.goto(`/mf/attendance/?date=${yesterday}`);
  const row = page.locator('tbody tr', { hasText: 'FS-002' });
  await row.getByTestId('att-correct').click();
  const dlg = page.getByRole('dialog', { name: bn.edit.title });
  await dlg.getByRole('button', { name: bn.edit.status }).click();
  await dlg.getByLabel(bn.edit.newStatus).selectOption('leave');
  await dlg.getByLabel(bn.edit.reason).fill('অনুমোদিত ছুটি');
  await dlg.getByRole('button', { name: bn.edit.save }).click();
  await expect(dlg).toBeHidden();
  await expect(page.locator('tbody tr', { hasText: 'FS-002' }).getByTestId('att-overridden')).toBeVisible();
});

test('month: heat map with legend and totals, CSV download, a cell opens the day', async ({ page }) => {
  await page.getByRole('tab', { name: bn.tabs.month }).click();
  await expect(page).toHaveURL(/view=month/);
  const phone = (page.viewportSize()?.width ?? 1280) < 768;
  // a phone gets one card of day tiles per person, a desktop gets the heat map
  await expect(page.getByTestId(phone ? 'att-month-card' : 'att-month-row')).toHaveCount(8);
  await expect(page.getByTestId('att-legend')).toBeVisible();
  await shot(page, 'month');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByTestId('att-export').click()]);
  expect(dl.suggestedFilename()).toMatch(/\.csv$/);
  const text = await (await import('node:fs')).promises.readFile((await dl.path())!, 'utf8');
  expect(text).toContain('FS-001');
  if (phone) await page.getByTestId('att-month-card').first().getByRole('button', { name: /উপস্থিত|দেরি/ }).first().click();
  else await page.getByTestId('att-cell').and(page.locator('[data-status="present"]')).first().click();
  await expect(page.getByTestId('att-drawer')).toBeVisible();
  await expect(page).toHaveURL(/dd=\d{4}-\d{2}-\d{2}/);
});
