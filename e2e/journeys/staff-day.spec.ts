import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import locBn from '../../src/features/location/i18n/bn.json' with { type: 'json' };
import staffBn from '../../src/features/staff/i18n/bn.json' with { type: 'json' };
import { dmyBn, login } from '../fixtures';

/**
 * FR-LOC-020 (contract 1.101.0, coordinator C4): a staff member's day as one ordered list in the staff drawer —
 * attendance, visits, collections, stops and tracking gaps — gated on `location.history.view`, one request.
 * Time is pinned to midday Dhaka (CLAUDE.md §6); the day before has a full day of work.
 */
const NOW = new Date('2026-12-10T12:00:00+06:00');

async function openFirstStaff(page: Page) {
  await page.goto('/staff/');
  // the table on a wide screen, the card list (`main ul li`) on a phone
  const row = page.locator('main tbody tr, main ul[aria-label] > li').filter({ visible: true }).first();
  await row.getByRole('button').first().click();
  await expect(page).toHaveURL(/drawer=/);
}

for (const width of [390, 1440]) {
  test(`staff drawer at ${width} px: the Day tab lists the day in order, each line opens its item; axe clean`, async ({ page }) => {
    await page.setViewportSize({ width, height: width < 640 ? 844 : 900 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.clock.setFixedTime(NOW);
    await login(page, 'admin');
    const calls: string[] = [];
    page.on('request', (r) => {
      const p = new URL(r.url()).pathname;
      if (/\/staff\/[^/]+\/day$/.test(p) || /\/(location\/history|tracking\/gaps|attendance\/events)$/.test(p)) calls.push(p);
    });
    await openFirstStaff(page);
    const drawer = page.getByRole('dialog');
    const tabs = drawer.getByRole('tablist', { name: staffBn.tabs.label });
    // right after the overview
    await expect(tabs.getByRole('tab').nth(1)).toHaveText(locBn.day.tab);
    await tabs.getByRole('tab', { name: locBn.day.tab }).click();
    await expect(page).toHaveURL(/stab=day/);
    const day = drawer.getByTestId('staff-day');
    await expect(day.getByTestId('staff-day-summary')).toBeVisible();
    // the day before: a full working day
    await day.getByRole('button', { name: locBn.routes.prevDay }).click();
    await expect(day.getByTestId('staff-day-date')).toHaveValue(dmyBn('2026-12-09'));
    const list = day.getByTestId('staff-day-list');
    await expect(list.locator('li').first()).toBeVisible();
    // in time order, starting with the work-in
    await expect(list.locator('li').first()).toHaveAttribute('data-kind', 'attendance');
    const kinds = await list.locator('li').evaluateAll((els) => els.map((e) => e.getAttribute('data-kind')));
    expect(kinds).toContain('visit');
    expect(kinds).toContain('stop');
    // today is the last day: no day after it
    await day.getByRole('button', { name: locBn.routes.nextDay }).click();
    await expect(day.getByTestId('staff-day-date')).toHaveValue(dmyBn('2026-12-10'));
    await expect(day.getByRole('button', { name: locBn.routes.nextDay })).toBeDisabled();
    await day.getByRole('button', { name: locBn.routes.prevDay }).click();
    await expect(list.locator('li').first()).toBeVisible();
    // one request per day, never the separate reads it merges
    expect(calls.filter((c) => c.includes('/day')).length).toBeGreaterThanOrEqual(2);
    expect(calls.filter((c) => !c.includes('/day'))).toEqual([]);
    if (width < 640) expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.waitForLoadState('networkidle');
    const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).include('[role=dialog]').analyze();
    expect(r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => v.id)).toEqual([]);
    // a visit line opens that visit
    await list.locator('li[data-kind=visit] a').first().click();
    await expect(page).toHaveURL(/\/visits\/\?drawer=/);
    await expect(page.getByRole('dialog')).toBeVisible();
  });
}

test('the route link opens the same person and day on the route page', async ({ page }) => {
  await page.clock.setFixedTime(NOW);
  await login(page, 'admin');
  await openFirstStaff(page);
  await page.getByRole('dialog').getByRole('tab', { name: locBn.day.tab }).click();
  await page.getByTestId('staff-day-route').click();
  await expect(page).toHaveURL(/\/routes\/\?user=.+&date=2026-12-10/);
});

test('a viewer without location.history.view gets no Day tab', async ({ page }) => {
  await page.clock.setFixedTime(NOW);
  await login(page, 'viewer');
  await page.goto('/staff/');
  await page.locator('tbody tr').filter({ visible: true }).first().getByRole('button').first().click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect(page.getByRole('dialog').getByRole('tab', { name: locBn.day.tab })).toHaveCount(0);
});
