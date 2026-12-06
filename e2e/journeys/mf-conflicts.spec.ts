import { expect, test, type Page } from '@playwright/test';
import { enableMf, login } from '../fixtures';
import bn from '../../src/features/mf-collections/i18n/bn.json' with { type: 'json' };

const shot = async (page: Page, name: string) => {
  if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/${name}.png`, fullPage: true });
};
const open = async (page: Page) => {
  await enableMf(page);
  await login(page);
  await page.goto('/mf/collections/conflicts/');
  await expect(page.getByTestId('conflict-total')).toBeVisible();
};

test.describe('MF collection conflicts (desktop)', () => {
  test('queue with member names, reason words and a chip with a count per reason', async ({ page }) => {
    await open(page);
    await expect(page.getByRole('region', { name: bn.cq.summary })).toBeVisible();
    for (const k of ['LOAN_CLOSED', 'LOAN_NOT_FOUND', 'CUSTOMER_CLOSED', 'NOT_IN_SCOPE_AT_RECORD_TIME']) {
      await expect(page.getByRole('button', { name: new RegExp(bn.code[k as keyof typeof bn.code]) })).toContainText(/[০-৯]/);
    }
    const first = page.locator('tbody tr').first();
    await expect(first.locator('a[href*="/mf/customers/view"]')).toBeVisible();
    await expect(first).toContainText(/(লোন|ঋণ|সদস্য|বন্ধ|পাওয়া|শাখার)/);
    await expect(page.locator('tbody')).not.toContainText('LOAN_CLOSED');
    await expect(page.locator('input[type=date]')).toHaveCount(0);
    await page.getByRole('button', { name: new RegExp(bn.code.LOAN_NOT_FOUND) }).click();
    await expect(page).toHaveURL(/reason=LOAN_NOT_FOUND/);
    for (const r of await page.locator('tbody tr').all()) await expect(r).toContainText(bn.code.LOAN_NOT_FOUND);
    await shot(page, 'conflicts-d');
  });

  test('drawer shows the receipt; voiding goes through ReasonDialog and a toast, and the row leaves the queue', async ({ page }) => {
    await open(page);
    const before = await page.locator('tbody tr').count();
    await page.locator('tbody tr').first().click();
    const drawer = page.getByRole('dialog');
    await expect(drawer.getByRole('region', { name: bn.cq.receipt })).toBeVisible();
    await expect(drawer.getByText(bn.cq.whyTitle)).toBeVisible();
    await shot(page, 'conflicts-drawer-d');
    await drawer.getByTestId('action-void').click();
    const dlg = page.getByRole('dialog').last();
    await dlg.getByRole('textbox').fill('ভুল আদায়, সদস্য জানিয়েছেন');
    await dlg.getByRole('button', { name: bn.cq.action.void }).click();
    await expect(page.getByText(bn.cq.done.void)).toBeVisible();
    await expect(page.locator('tbody tr')).toHaveCount(before - 1);
  });

  test('apply to another loan is offered when the member has one', async ({ page }) => {
    await open(page);
    await page.getByRole('button', { name: new RegExp(bn.code.LOAN_CLOSED) }).click();
    const rows = page.locator('tbody tr');
    for (let i = 0; i < (await rows.count()); i++) {
      await rows.nth(i).click();
      const btn = page.getByRole('dialog').getByTestId('action-apply_to_loan');
      if (await btn.isEnabled()) {
        await btn.click();
        const dlg = page.getByRole('dialog').last();
        await dlg.getByRole('textbox').fill('অন্য ঋণে জমা হবে');
        await dlg.getByRole('button', { name: bn.cq.action.apply_to_loan }).click();
        await expect(page.getByText(bn.cq.done.apply_to_loan)).toBeVisible();
        return;
      }
      await page.keyboard.press('Escape');
    }
    test.info().annotations.push({ type: 'note', description: 'no member with a second loan in this data' });
  });

  test('a failing queue shows an inline error, not the empty state', async ({ page }) => {
    await enableMf(page);
    await login(page);
    await page.route('**/api/v1/mf/collections/conflicts*', (r) => r.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ code: 'INTERNAL', status: 500, title: 'x' }) }));
    await page.goto('/mf/collections/conflicts/');
    await expect(page.getByRole('alert').first()).toBeVisible();
    await expect(page.getByText(bn.noConflicts)).toHaveCount(0);
  });
});

test.describe('MF collection conflicts (390 px)', () => {
  test.use({ viewport: { width: 390, height: 844 } });
  test('cards and a usable drawer', async ({ page }) => {
    await open(page);
    await expect(page.locator('table').first()).toBeHidden();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await shot(page, 'conflicts-m');
    await page.getByRole('list', { name: bn.conflictsTitle }).locator('li').first().click();
    await expect(page.getByRole('dialog').getByTestId('action-void')).toBeVisible();
    await shot(page, 'conflicts-drawer-m');
  });
});
