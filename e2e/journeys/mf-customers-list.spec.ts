import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { enableMf, login } from '../fixtures';
import bn from '../../src/features/mf-customers/i18n/bn.json' with { type: 'json' };

const shot = async (page: Page, name: string) => {
  if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/${name}.png`, fullPage: true });
};
const open = async (page: Page, path = '/mf/customers/') => {
  await enableMf(page);
  await login(page);
  await page.goto(path);
  await expect(page.getByRole('heading', { level: 1, name: bn.title })).toBeVisible();
  await expect(page.getByTestId('member-total')).toBeVisible();
};

test.describe('MF member list (desktop)', () => {
  test('summary, one set of pay chips with pin icons and counts, masked phones, no native date inputs', async ({ page }) => {
    await open(page);
    await expect(page.getByRole('region', { name: bn.list.summary })).toBeVisible();
    for (const k of ['members', 'withPin', 'arrearsCount', 'outstanding', 'dueToday']) await expect(page.getByTestId(`stat-${k}`)).toBeVisible();
    // each pay state chip exists exactly once (the audit found them twice) and carries a count
    for (const s of ['bad', 'missedMany', 'missedOne', 'dueToday', 'onTrack', 'paidOff']) {
      const chip = page.getByTestId(`pay-chip-${s}`);
      await expect(chip).toHaveCount(1);
      await expect(chip.locator('svg').first()).toBeVisible();
      await expect(chip).toContainText(/[০-৯]/);
    }
    await expect(page.getByRole('button', { name: bn.pay.bad })).toHaveCount(1);
    // phones masked
    const phones = await page.getByTestId('phone-masked').allTextContents();
    expect(phones.length).toBeGreaterThan(0);
    for (const p of phones) expect(p).toMatch(/^01\d\*{4}\d{4}$/);
    await expect(page.locator('body')).not.toContainText(/\+?8801\d{8,9}/);
    await expect(page.locator('input[type=date]')).toHaveCount(0);
    // overdue amounts use the danger token and carry an icon
    await expect(page.locator('tbody .text-st-overdue').first()).toBeVisible();
    await shot(page, 'customers-d');
  });

  test('filters live in the URL: pay chip, search, branch, sort header; the Map link keeps them', async ({ page }) => {
    await open(page);
    await page.getByTestId('pay-chip-missedMany').click();
    await expect(page).toHaveURL(/pay=missedMany/);
    await expect(page.getByTestId('pay-chip-missedMany')).toHaveAttribute('aria-pressed', 'true');
    // the session may refresh once right after sign-in and remount the page: retry the pick until it sticks
    await expect(async () => {
      await page.getByRole('combobox', { name: bn.branch }).selectOption({ index: 1 });
      await expect(page).toHaveURL(/br=.*pay=|pay=.*br=/, { timeout: 2000 });
    }).toPass({ timeout: 15_000 });
    const rows = page.locator('tbody tr');
    await expect(rows.first()).toBeVisible();
    await page.getByRole('button', { name: new RegExp(`^${bn.cols.outstanding}`) }).click();
    await expect(page).toHaveURL(/sort=-outstandingPoisha/);
    await expect(page).toHaveURL(/br=/);
    const href = await page.getByRole('link', { name: bn.list.map }).getAttribute('href');
    expect(href).toContain('/mf/customers/map/');
    expect(href).toContain('pay=missedMany');
    expect(href).toContain('branch=');
    await shot(page, 'customers-filtered-d');
    // reload keeps the state
    await page.reload();
    await expect(page.getByTestId('pay-chip-missedMany')).toHaveAttribute('aria-pressed', 'true');
    await page.getByRole('button', { name: bn.list.clearFilters }).click();
    await expect(page).not.toHaveURL(/pay=/);
  });

  test('row menu, CSV export of the filter, bulk assign with a toast', async ({ page }) => {
    await open(page, '/mf/customers/?pay=dueToday');
    await page.getByRole('button', { name: /আরও কাজ/ }).first().click();
    await expect(page.getByRole('menuitem', { name: bn.list.open })).toBeVisible();
    await page.keyboard.press('Escape');
    const dl = page.waitForEvent('download');
    await page.getByRole('button', { name: bn.list.export }).click();
    const d = await dl;
    expect(d.suggestedFilename()).toMatch(/^members-.*\.csv$/);
    await expect(page.getByText(/জনের তালিকা নামানো হয়েছে/)).toBeVisible();
    // bulk assign
    const boxes = page.locator('tbody').getByRole('checkbox');
    await boxes.nth(0).click();
    await boxes.nth(1).click();
    await page.getByRole('button', { name: bn.assign }).click();
    const dlg = page.getByRole('dialog');
    await dlg.getByRole('combobox', { name: bn.assignee }).selectOption({ index: 2 });
    await dlg.getByRole('button', { name: bn.assign }).click();
    await expect(page.getByText(/জন সদস্যের কর্মী বদলানো হয়েছে/)).toBeVisible();
    await shot(page, 'customers-assigned-d');
  });

  test('samity: a chip on each row, the multi-select filter lives in the URL (also "No samity"), the code finds members, the CSV has the column', async ({ page }) => {
    await open(page);
    const chips = page.getByTestId('samity-chip');
    await expect(chips.first()).toBeVisible();
    await expect(chips.first()).toHaveText(/^[A-Z]{3}-0\d · /);
    await shot(page, 'samity-chips-d');
    // filter: one samity, then a second one
    const filter = page.getByTestId('samity-filter');
    await expect(filter).toContainText(bn.samity.allSamities);
    await filter.click();
    await page.getByTestId('samity-opt-sm-1').click();
    await expect(page).toHaveURL(/samity=sm-1(&|$)/);
    await expect(filter).toContainText('GLC-01');
    await expect(page.locator('tbody tr').first()).toBeVisible();
    await expect.poll(async () => (await chips.allTextContents()).every((x) => x.startsWith('GLC-01'))).toBe(true);
    await page.getByTestId('samity-opt-sm-2').click();
    await expect(page).toHaveURL(/samity=sm-1%2Csm-2|samity=sm-1,sm-2/);
    await expect(filter).toContainText(/২|2/);
    await shot(page, 'samity-filter-d');
    await page.keyboard.press('Escape');
    // CSV of the filter carries the samity column
    const dl = page.waitForEvent('download');
    await page.getByRole('button', { name: bn.list.export }).click();
    const csv = readFileSync((await (await dl).path())!, 'utf8');
    expect(csv.split('\n')[0]).toContain(bn.samity.col);
    expect(csv).toMatch(/GLC-0[12] · /);
    await expect(page.getByText(/জনের তালিকা নামানো হয়েছে/)).toBeVisible();
    // "No samity": members without one show a dash, and the URL says `none`
    await filter.click();
    await page.getByTestId('samity-opt-sm-1').click();
    await expect(page).toHaveURL(/samity=sm-2(&|$)/);
    await page.getByTestId('samity-opt-sm-2').click();
    await expect(page).not.toHaveURL(/samity=/);
    await page.getByTestId('samity-opt-none').click();
    await expect(page).toHaveURL(/samity=none(&|$)/);
    await expect(page.locator('tbody tr').first()).toBeVisible();
    await expect(chips).toHaveCount(0);
    await page.keyboard.press('Escape');
    // a branch limits the list of samities, and a new branch clears the choice
    await page.getByRole('combobox', { name: bn.branch }).selectOption('b2');
    await expect(page).not.toHaveURL(/samity=/);
    await filter.click();
    await expect(page.locator('[data-testid^=samity-opt-]')).toHaveCount(3); // No samity + DMK-01 + DMK-02
    await expect(page.getByTestId('samity-opt-sm-4')).toBeVisible();
    await page.keyboard.press('Escape');
    // the search finds members by the samity code (the server does it)
    await page.getByRole('searchbox').fill('DMK-02');
    await expect(page).toHaveURL(/q=DMK-02/);
    await expect(chips.first()).toBeVisible();
    await expect.poll(async () => (await chips.allTextContents()).every((x) => x.startsWith('DMK-02'))).toBe(true);
  });

  test('a failing list shows an inline error in the table area, not an empty state', async ({ page }) => {
    await enableMf(page);
    await login(page);
    await page.route('**/api/v1/mf/customers?*', (r) => r.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ code: 'INTERNAL', status: 500, title: 'x' }) }));
    await page.goto('/mf/customers/');
    await expect(page.getByRole('alert').first()).toBeVisible();
    await expect(page.getByText(bn.empty)).toHaveCount(0);
    await expect(page.getByText(bn.list.emptyBody)).toHaveCount(0);
    await shot(page, 'customers-error-d');
  });
});

test.describe('MF member list (390 px)', () => {
  test.use({ viewport: { width: 390, height: 844 } });
  test('cards instead of a squeezed table, chips scroll, no horizontal page scroll', async ({ page }) => {
    await open(page);
    await expect(page.getByRole('list', { name: bn.title }).locator('li').first()).toBeVisible();
    await expect(page.locator('table').first()).toBeHidden();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await expect(page.getByRole('list', { name: bn.title }).locator('li').first()).toContainText(/01\d\*{4}\d{4}/);
    await expect(page.getByRole('list', { name: bn.title }).getByTestId('samity-chip').first()).toBeVisible(); // the chip is on the card too
    await shot(page, 'customers-m');
  });
});
