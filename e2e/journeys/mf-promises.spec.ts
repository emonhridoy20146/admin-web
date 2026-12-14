import { expect, test, type Page } from '@playwright/test';
import { enableMf, login } from '../fixtures';
import bn from '../../src/features/mf-field/i18n/bn.json' with { type: 'json' };

/**
 * Ashar Alo promises (FR-MF-120..129): the Howlader page on microfinance data. Broken tab first, the KPI strip, status
 * chips with counts, filters in the link, a drawer with the chain and the three actions (resolve, cancel, follow-up).
 */
const P = bn.promises;
const shot = async (page: Page, name: string) => { if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/${name}.png`, fullPage: true }); };

async function open(page: Page, qs = '') {
  await enableMf(page);
  await login(page);
  await page.goto(`/mf/promises/${qs}`);
  await expect(page.getByRole('heading', { level: 1, name: P.title })).toBeVisible();
}

test('promises: broken first, KPI strip, names and status with colour and icon, no error banner', async ({ page }) => {
  await open(page);
  await expect(page.getByTestId('promise-tab-broken')).toHaveAttribute('data-state', 'active');
  await expect(page.getByTestId('kpi-open-today')).toBeVisible();
  await expect(page.getByTestId('kpi-broken')).toBeVisible();
  await expect(page.getByTestId('kpi-kept-rate')).toContainText('%');
  const rows = page.locator('tbody tr');
  await expect(rows.first()).toBeVisible();
  // the member and the staff are names, never ids; the member code sits under the name
  await expect(rows.first()).not.toContainText(/c-\d+|u-fs-|pr-\d+/);
  await expect(rows.first().getByTestId('promise-status-broken').or(rows.first().getByTestId('promise-status-partially_kept'))).toBeVisible();
  await expect(page.locator('tbody').getByText(P.followUp.none).locator('visible=true').first()).toBeVisible();
  await expect(page.getByRole('alert').filter({ hasText: /\S/ })).toHaveCount(0);
  await shot(page, 'mf-promises-broken-d');
});

test('promises: status chips with counts and the filters are in the link', async ({ page }) => {
  await open(page, '?tab=all&range=all');
  const chips = page.getByRole('group', { name: P.chips.label });
  await expect(chips.getByRole('button', { name: new RegExp(`^${P.s.broken}`) })).toContainText(/[0-9০-৯]+/);
  await chips.getByRole('button', { name: new RegExp(`^${P.s.kept}`) }).click();
  await expect(page).toHaveURL(/status=kept/);
  await expect(page.locator('tbody tr').first().getByTestId('promise-status-kept')).toBeVisible();
  await expect(page.locator('tbody tr').getByTestId('promise-status-broken')).toHaveCount(0);
  await chips.getByRole('button', { name: new RegExp(`^${P.chips.noFollowUp}`) }).click();
  await expect(page).toHaveURL(/nofollow=1/);
  await expect(page.getByTestId('date-range')).toBeVisible();
  await shot(page, 'mf-promises-all-d');
});

test('promises: the drawer shows the chain; a broken promise gets a follow-up, which is toasted and opens', async ({ page }) => {
  await open(page, '?tab=all&range=all');
  // the member with the chain of four: the original is the first broken one with a follow-up marker
  await page.getByRole('group', { name: P.chips.label }).getByRole('button', { name: new RegExp(`^${P.chips.noFollowUp}`) }).click();
  await expect(page).toHaveURL(/nofollow=1/);
  // the list keeps the old rows until the new ones arrive: wait for the narrowed list
  await expect(page.locator('tbody tr').getByTestId('promise-status-open')).toHaveCount(0);
  const first = page.locator('tbody tr[data-row-key]').first();
  await first.click();
  await expect(page).toHaveURL(/drawer=/);
  const drawer = page.getByRole('dialog');
  await expect(drawer.getByTestId('promise-follow-up')).toBeVisible();
  await drawer.getByTestId('promise-follow-up').click();
  const dlg = page.getByRole('dialog').last();
  await dlg.getByLabel(P.followUp.amount).fill('2500');
  await dlg.getByRole('button', { name: P.followUp.pick.tomorrow }).click();
  await dlg.getByTestId('follow-up-save').click();
  await expect(page.getByText(P.followUp.created)).toBeVisible();
  // the new promise opens in the drawer as attempt 2 and the chain has two steps
  await expect(page.getByTestId('promise-chain').locator('li')).toHaveCount(2);
  await expect(page.getByTestId('promise-status-open').first()).toBeVisible();
  await shot(page, 'mf-promises-drawer-d');
});

test('promises: resolve with a note, cancel with a reason code (red), both toasted', async ({ page }) => {
  await open(page, '?tab=all&range=all&status=broken');
  await page.locator('tbody tr').nth(1).click();
  await page.getByTestId('promise-resolve').click();
  let dlg = page.getByRole('dialog').last();
  await dlg.getByRole('combobox').selectOption('paid_outside_app');
  await dlg.getByRole('textbox').fill('অফিসে এসে টাকা দিয়ে গেছেন');
  await dlg.getByRole('button', { name: P.resolve.action }).click();
  await expect(page.getByText(P.resolve.done)).toBeVisible();
  await expect(page.getByTestId('promise-status-resolved').first()).toBeVisible();
  await page.keyboard.press('Escape');
  await page.goto('/mf/promises/?tab=all&range=all&status=open');
  await page.locator('tbody tr').first().click();
  const cancel = page.getByTestId('promise-cancel');
  await expect(cancel).toHaveAttribute('data-variant', 'destructive');
  await cancel.click();
  dlg = page.getByRole('dialog').last();
  await dlg.getByRole('combobox').selectOption('wrong_amount');
  await dlg.getByRole('textbox').fill('টাকা ভুল লেখা হয়েছিল');
  await dlg.getByRole('button', { name: P.cancel.action }).click();
  await expect(page.getByText(P.cancel.done)).toBeVisible();
});

test('promises: CSV export downloads the filtered list', async ({ page }) => {
  await open(page, '?tab=all&range=all');
  const dl = page.waitForEvent('download');
  await page.getByTestId('promises-export').click();
  const file = await dl;
  expect(file.suggestedFilename()).toMatch(/^promises-\d{4}-\d{2}-\d{2}\.csv$/);
});

test.describe('promises at 390px', () => {
  test.use({ viewport: { width: 390, height: 844 } });
  test('cards, not a squeezed table; no sideways page scroll', async ({ page }) => {
    await open(page);
    await expect(page.getByRole('list', { name: P.tabs.broken }).locator('> li').first()).toBeVisible();
    await expect(page.locator('thead:visible')).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
    await shot(page, 'mf-promises-broken-m');
    await page.getByRole('list', { name: P.tabs.broken }).locator('> li').first().click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await shot(page, 'mf-promises-drawer-m');
  });
});
