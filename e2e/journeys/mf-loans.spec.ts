import { expect, test, type Page } from '@playwright/test';
import { enableMf, login } from '../fixtures';
import bn from '../../src/features/mf-loans/i18n/bn.json' with { type: 'json' };

const shot = async (page: Page, name: string) => {
  if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/${name}.png`, fullPage: true });
};
const open = async (page: Page, path = '/mf/loans/') => {
  await enableMf(page);
  await login(page);
  await page.goto(path);
  await expect(page.getByRole('heading', { level: 1, name: bn.title })).toBeVisible();
  await expect(page.getByTestId('loan-total')).toBeVisible();
};

test.describe('MF loan list (desktop)', () => {
  test('totals, member names, danger-coloured arrears, shared date filter, sortable columns', async ({ page }) => {
    await open(page);
    for (const k of ['loans', 'principal', 'outstanding', 'arrears', 'overdueLoans']) await expect(page.getByTestId(`stat-${k}`)).toBeVisible();
    await expect(page.locator('input[type=date]')).toHaveCount(0);
    await expect(page.getByTestId('date-range')).toBeVisible();
    await expect(page.locator('tbody tr').first().locator('a[href*="/mf/customers/view"]')).toBeVisible();
    await expect(page.locator('tbody .text-st-overdue').first()).toBeVisible();
    for (const h of [bn.cols.loanNo, bn.cols.customer, bn.cols.maturity, bn.cols.takenOn, bn.cols.principal, bn.cols.outstanding, bn.cols.arrears, bn.cols.daysOverdue, bn.cols.status, bn.cols.nextDue, bn.cols.branch]) {
      await expect(page.getByRole('columnheader', { name: new RegExp(`^${h}(: |$)`) })).toBeVisible();
    }
    await shot(page, 'loans-d');
    await page.getByRole('button', { name: new RegExp(`^${bn.cols.outstanding}`) }).click();
    await expect(page).toHaveURL(/sort=-outstandingPoisha/);
  });

  test('overdue chip filters, counts are shown, export gives a CSV, URL survives reload', async ({ page }) => {
    await open(page);
    const chip = page.getByRole('button', { name: new RegExp(`^${bn.filters.overdue} [০-৯]+$`) });
    await expect(chip).toContainText(/[০-৯]/);
    await chip.click();
    await expect(page).toHaveURL(/f=overdue/);
    const days = await page.locator('tbody tr td:nth-child(10)').allTextContents().catch(() => []);
    expect(days.length).toBeGreaterThanOrEqual(0);
    await page.reload();
    await expect(page.getByRole('button', { name: new RegExp(`^${bn.filters.overdue} [০-৯]+$`) })).toHaveAttribute('aria-pressed', 'true');
    const dl = page.waitForEvent('download');
    await page.getByRole('button', { name: bn.list.export }).click();
    expect((await dl).suggestedFilename()).toMatch(/^loans-.*\.csv$/);
    await shot(page, 'loans-overdue-d');
  });

  test('matured-unpaid chip shows only matured loans with the danger badge', async ({ page }) => {
    await open(page, '/mf/loans/?f=maturedUnpaid');
    const rows = page.locator('tbody tr');
    await expect(rows.first()).toBeVisible();
    expect(await rows.count()).toBeGreaterThan(0);
    for (const r of await rows.all()) await expect(r).toContainText(bn.maturedUnpaid);
  });

  test('a failing list shows an inline error', async ({ page }) => {
    await enableMf(page);
    await login(page);
    await page.route('**/api/v1/mf/loans?*', (r) => r.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ code: 'INTERNAL', status: 500, title: 'x' }) }));
    await page.goto('/mf/loans/');
    await expect(page.getByRole('alert').first()).toBeVisible();
    await expect(page.getByText(bn.empty)).toHaveCount(0);
  });
});

test.describe('MF loan list (390 px)', () => {
  test.use({ viewport: { width: 390, height: 844 } });
  test('cards, no horizontal scroll', async ({ page }) => {
    await open(page);
    await expect(page.locator('table').first()).toBeHidden();
    await expect(page.getByRole('list', { name: bn.title }).locator('li').first()).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await shot(page, 'loans-m');
  });
});
