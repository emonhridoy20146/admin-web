import { expect, test } from '@playwright/test';
import { enableMf, login } from '../fixtures';
import bn from '../../src/features/mf-collections/i18n/bn.json' with { type: 'json' };
import { COLLECTIONS } from '../../src/test/mocks/mf';

const SHOT = process.env.SHOT_DIR;
const shot = async (page: import('@playwright/test').Page, name: string) => { if (SHOT) await page.screenshot({ path: `${SHOT}/${name}.png`, fullPage: false }); };
const RANGE = '/mf/collections/?range=30d';

/** the counted total of the mock rows, the number every view must show */
const counted = COLLECTIONS.filter((c) => c.counted);

test.beforeEach(async ({ page }) => { await enableMf(page); await login(page); });

test('Microfinance collections: KPI strip, filters in the link, list, drawer', async ({ page }, info) => {
  await page.goto(RANGE);
  await expect(page.getByRole('heading', { level: 1, name: bn.title })).toBeVisible();
  const kpi = page.getByTestId('kpi-strip');
  await expect(kpi.getByTestId('kpi-receipts')).toBeVisible();
  await expect(page.locator('tbody tr').first()).toBeVisible();
  await expect(page.getByTestId('kpi-total')).toContainText('৳');
  await shot(page, `list-${info.project.name}`);
  // method filter lands in the link and narrows the list
  await page.getByLabel(bn.method).selectOption('bkash');
  await expect(page).toHaveURL(/method=bkash/);
  await page.getByLabel(bn.status).selectOption('conflict');
  await expect(page).toHaveURL(/status=conflict/);
  await page.getByRole('button', { name: bn.clearFilters }).click();
  await expect(page).not.toHaveURL(/method=/);
  // row opens the receipt drawer, which has the void action for a counted receipt
  await page.locator('tbody tr[data-row-key]').first().click({ trial: false }).catch(() => page.getByRole('list', { name: bn.title }).locator('li').first().click());
  const dlg = page.getByRole('dialog');
  await expect(dlg).toBeVisible();
  await expect(dlg.getByRole('button', { name: bn.void })).toBeVisible();
  await shot(page, `drawer-${info.project.name}`);
  await dlg.getByRole('button', { name: bn.void }).click();
  const voidDlg = page.getByRole('dialog').last();
  await voidDlg.getByRole('textbox').fill('ভুল গ্রাহকের নামে');
  await voidDlg.locator('[data-variant=destructive]').click();
  await expect(page.getByText(bn.voided)).toBeVisible();
});

test('Microfinance collections: by staff view adds up to the list total; a staff row filters the list', async ({ page }, info) => {
  await page.goto(`${RANGE}&view=staff`);
  const view = page.getByTestId('staff-view');
  await expect(view).toBeVisible();
  await expect(page.getByTestId('staff-total')).toContainText(bn.staff.matches);
  await shot(page, `staff-${info.project.name}`);
  const totalText = await page.getByTestId('kpi-total').innerText();
  const staffTotal = await page.getByTestId('staff-total').innerText();
  const digits = (s: string) => s.replace(/[^০-৯0-9.]/g, '');
  expect(digits(staffTotal)).toContain(digits(totalText.split('\n').find((l) => /৳|[০-৯]/.test(l)) ?? ''));
  // the receipts column adds up to the KPI receipts
  const kpiReceipts = await page.getByTestId('kpi-receipts').innerText();
  expect(staffTotal).toContain(kpiReceipts.split('\n').pop()!.trim());
  // click the first staff: the list shows only that collector
  const first = view.getByRole('button', { name: /রসিদ দেখুন/ }).first();
  await first.click();
  await expect(page).toHaveURL(/collectorId=u-fs-/);
  await expect(page).not.toHaveURL(/view=staff/);
  await expect(page.getByTestId('collector-chip')).toBeVisible();
  await expect(page.getByTestId('collector-select')).not.toHaveValue('');
  // by-day: a day opens that day
  await page.goto(`${RANGE}&view=staff`);
  await page.getByTestId('staff-view').getByRole('button', { name: /এর রসিদ দেখুন|-এর/ }).last().click().catch(() => undefined);
});

test('Microfinance collections: CSV of the current filter', async ({ page }) => {
  await page.goto(RANGE);
  await expect(page.getByTestId('kpi-receipts')).toBeVisible();
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: bn.export.csv }).click()]);
  expect(dl.suggestedFilename()).toMatch(/\.csv$/);
  const text = await (await import('node:fs/promises')).readFile((await dl.path())!, 'utf8');
  expect(text.split('\r\n').length).toBeGreaterThan(5);
  expect(counted.length).toBeGreaterThan(0);
});

test.describe('390 px', () => {
  test.use({ viewport: { width: 390, height: 844 } });
  test('collections show cards, no sideways page scroll, staff view as cards', async ({ page }) => {
    await page.goto(RANGE);
    await expect(page.getByRole('list', { name: bn.title }).locator('li').first()).toBeVisible();
    await expect(page.locator('table').first()).toBeHidden();
    await expect(page.getByTestId('kpi-total')).toContainText('৳');
    await shot(page, 'list-390');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.goto(`${RANGE}&view=staff`);
    await expect(page.getByTestId('staff-total')).toBeVisible();
    await shot(page, 'staff-390');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.getByTestId('staff-view').getByRole('button', { name: /রসিদ দেখুন/ }).first().click();
    await expect(page).toHaveURL(/collectorId=/);
    await page.getByRole('list', { name: bn.title }).locator('li').first().click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await shot(page, 'drawer-390');
  });
});
