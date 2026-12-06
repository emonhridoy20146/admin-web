import { expect, test, type Page } from '@playwright/test';
import { enableMf, login } from '../fixtures';
import bn from '../../src/features/mf-admin/i18n/bn.json' with { type: 'json' };

/** Ashar Alo small admin pages: branches, devices, holidays and shifts, feature flags, system. Dates are fixed (2026-12). */
const RAW = /mf\.module\.|dev-\d|\bu-fs-\d|\[object|undefined|"\w+":|\{\{|loan-overdue-recalc|media-orphan-sweep/;

async function open(page: Page, path: string, title: string) {
  await enableMf(page);
  await login(page);
  await page.goto(path);
  await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();
}
const noRaw = async (page: Page) => expect(await page.locator('main').innerText()).not.toMatch(RAW);
const noOverflow = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
async function shot(page: Page, name: string) {
  if (!process.env.SHOT_DIR) return;
  await page.waitForTimeout(450);
  await page.screenshot({ path: `${process.env.SHOT_DIR}/${name}.png`, fullPage: true });
}

test.describe('desktop', () => {
  test('branches: summary strip, coloured status, deactivate asks first and can be undone', async ({ page }) => {
    await open(page, '/mf/admin/branches/', bn.branches.title);
    await expect(page.getByRole('region', { name: bn.branches.kpi })).toBeVisible();
    await expect(page.getByTestId('stat-total')).toHaveText('৩');
    await expect(page.getByRole('button', { name: bn.branches.new })).toHaveAttribute('data-variant', 'primary');
    const row = page.locator('tbody tr').filter({ hasText: 'BFL' });
    await shot(page, 'd-branches');
    await row.getByRole('button', { name: bn.branches.deactivate }).click();
    const dlg = page.getByRole('dialog');
    await expect(dlg).toContainText(bn.branches.deactivateBody);
    await dlg.getByRole('button', { name: bn.branches.deactivate }).click();
    await expect(dlg).toBeHidden();
    await expect(page.getByTestId('stat-inactive')).toHaveText('১');
    await expect(row.getByText(bn.common.inactive)).toBeVisible();
    await row.getByRole('button', { name: bn.branches.activate }).click();
    await page.getByRole('dialog').getByRole('button', { name: bn.branches.activate }).click();
    await expect(page.getByTestId('stat-inactive')).toHaveText('০');
    await noRaw(page);
  });

  test('devices: pending phones first with coloured approve and reject, remove asks first', async ({ page }) => {
    await open(page, '/mf/admin/devices/', bn.devices.title);
    await expect(page.getByTestId('stat-pending')).toHaveText('২');
    await expect(page.getByRole('status')).toContainText('২');
    const rows = page.locator('tbody tr');
    await expect(rows.first()).toContainText(bn.devices.s.pending);
    await expect(rows.first().getByRole('button', { name: bn.devices.approve })).toHaveAttribute('data-variant', 'primary');
    await expect(rows.first().getByRole('button', { name: bn.devices.reject })).toHaveAttribute('data-variant', 'destructive');
    await shot(page, 'd-devices');
    await rows.first().getByRole('button', { name: bn.devices.approve }).click();
    await expect(page.getByTestId('stat-pending')).toHaveText('১');
    // reject needs a confirmation
    await page.locator('tbody tr').first().getByRole('button', { name: bn.devices.reject }).click();
    const dlg = page.getByRole('dialog');
    await expect(dlg).toContainText(bn.devices.rejectBody);
    await dlg.getByRole('button', { name: bn.devices.reject }).click();
    await expect(page.getByTestId('stat-pending')).toHaveText('০');
    await expect(page.getByTestId('stat-unbound')).toHaveText('২');
    // filter chips
    await page.getByRole('group', { name: bn.devices.filter }).getByRole('button', { name: new RegExp(`^${bn.devices.s.unbound}`) }).click();
    await expect(page.locator('tbody tr')).toHaveCount(2);
    await noRaw(page);
  });

  test('calendar: month grid, add a holiday for one branch with a date picked in the dialog, delete asks first', async ({ page }) => {
    await open(page, '/mf/admin/calendar/?month=2026-12', bn.calendar.title);
    await expect(page.getByTestId('month-title').first()).toContainText('২০২৬');
    const list = page.getByTestId('holiday-list');
    await expect(list).toContainText('বিজয় দিবস');
    await expect(list).toContainText('বড়দিন');
    await shot(page, 'd-calendar');
    // press a day in the grid: the dialog opens on that date, no native date input anywhere
    await page.getByRole('button', { name: new RegExp(`${bn.calendar.addOn.replace('{{date}}', '').trim()}$`) }).first();
    await page.getByRole('group', { name: bn.calendar.grid.replace('{{month}}', '2026-12') }).getByRole('button', { name: /২০ ডিসে/ }).first().click();
    const dlg = page.getByRole('dialog');
    await expect(dlg.getByTestId('picked-date')).toContainText('২০ ডিসে');
    expect(await dlg.locator('input[type=date]').count()).toBe(0);
    await dlg.getByRole('button', { name: /২২ ডিসে/ }).click();
    await expect(dlg.getByTestId('picked-date')).toContainText('২২ ডিসে');
    await dlg.getByLabel(bn.calendar.nameBn).fill('শাখা সভা');
    await dlg.getByLabel(bn.calendar.nameEn).fill('Branch meeting');
    await dlg.getByRole('radio', { name: bn.calendar.scopeSome }).check();
    await expect(dlg.getByRole('button', { name: bn.common.save })).toBeDisabled();
    await dlg.getByRole('checkbox', { name: /GLC/ }).check();
    await dlg.getByRole('button', { name: bn.common.save }).click();
    await expect(dlg).toBeHidden();
    const item = list.locator('li').filter({ hasText: 'শাখা সভা' });
    await expect(item).toContainText('GLC');
    // delete asks first
    await item.getByRole('button', { name: bn.common.delete }).click();
    await expect(page.getByRole('dialog')).toContainText('২২ ডিসে');
    await page.getByRole('dialog').getByRole('button', { name: bn.common.delete }).click();
    await expect(list).not.toContainText('শাখা সভা');
    // shifts
    await expect(page.getByTestId('shift-list')).toContainText('নিয়মিত শিফট');
    await noRaw(page);
  });

  test('flags: plain names with a one-line meaning, switches, turning a critical flag off asks why', async ({ page }) => {
    await open(page, '/mf/admin/flags/', bn.flags.title);
    const list = page.getByTestId('flag-list');
    await expect(list.locator('li')).toHaveCount(10);
    await expect(list).toContainText(bn.flags.desc['mf.module.collections'].what);
    await expect(list).toContainText(bn.flags.desc['mf.module.collections'].impact);
    await shot(page, 'd-flags');
    await expect(page.getByTestId('stat-off')).toHaveText('১');
    await page.getByRole('switch', { name: bn.flags.toggle.replace('{{name}}', bn.flags.names['mf.module.collections']) }).click();
    const dlg = page.getByRole('dialog');
    await expect(dlg).toContainText(bn.flags.offTitle.replace('{{name}}', bn.flags.names['mf.module.collections']));
    await expect(dlg.getByRole('button', { name: bn.flags.turnOff })).toHaveAttribute('data-variant', 'destructive');
    await dlg.locator('textarea').fill('পরীক্ষা চলছে');
    await dlg.getByRole('button', { name: bn.flags.turnOff }).click();
    await expect(dlg).toBeHidden();
    await expect(page.getByTestId('stat-off')).toHaveText('২');
    await noRaw(page);
  });

  test('system: health banner, a failed job in red with words, refresh', async ({ page }) => {
    await open(page, '/mf/admin/system/', bn.system.title);
    await expect(page.getByRole('status')).toContainText(bn.system.needsLook);
    const failed = page.locator('tbody tr').filter({ hasText: bn.system.jobNames['media-orphan-sweep'] });
    await expect(failed).toContainText(bn.system.failed);
    await expect(failed).toContainText(bn.system.failedHint);
    await expect(page.getByTestId('stat-c-customers')).toHaveText('৭২');
    await shot(page, 'd-system');
    await page.getByRole('button', { name: bn.system.refresh }).click();
    await expect(page.getByRole('status')).toBeVisible();
    await noRaw(page);
  });
});

test.describe('phone 390px', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  const big = async (page: Page, sel: string) => {
    const boxes = await page.locator(sel).evaluateAll((els) => els.filter((e) => (e as HTMLElement).offsetParent).map((e) => Math.round(e.getBoundingClientRect().height)));
    expect(boxes.length).toBeGreaterThan(0);
    for (const h of boxes) expect(h).toBeGreaterThanOrEqual(44);
  };

  test('branches and devices show cards with big buttons', async ({ page }) => {
    await open(page, '/mf/admin/branches/', bn.branches.title);
    await expect(page.getByTestId('branch-cards')).toBeVisible();
    await noOverflow(page);
    await big(page, '[data-testid=branch-cards] button');
    await shot(page, 'm-branches');
    await page.goto('/mf/admin/devices/');
    await expect(page.getByTestId('device-cards')).toBeVisible();
    await noOverflow(page);
    await big(page, '[data-testid=device-cards] button');
    await shot(page, 'm-devices');
    await noRaw(page);
  });

  test('calendar, flags and system fit the phone', async ({ page }) => {
    await open(page, '/mf/admin/calendar/?month=2026-12', bn.calendar.title);
    await expect(page.getByTestId('holiday-list')).toContainText('বিজয় দিবস');
    await noOverflow(page);
    await shot(page, 'm-calendar');
    await page.goto('/mf/admin/flags/');
    await expect(page.getByTestId('flag-list')).toBeVisible();
    await noOverflow(page);
    await shot(page, 'm-flags');
    await page.goto('/mf/admin/system/');
    await expect(page.getByTestId('job-cards')).toBeVisible();
    await noOverflow(page);
    await shot(page, 'm-system');
    await noRaw(page);
  });
});
