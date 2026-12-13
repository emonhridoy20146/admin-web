import { expect, test, type Page } from '@playwright/test';
import visitsBn from '../../src/features/visits/i18n/bn.json' with { type: 'json' };
import colBn from '../../src/features/collections/i18n/bn.json' with { type: 'json' };
import attendanceBn from '../../src/features/attendance/i18n/bn.json' with { type: 'json' };
import custBn from '../../src/features/customers/i18n/bn.json' with { type: 'json' };
import commonBn from '../../src/shared/i18n/common.bn.json' with { type: 'json' };
import { login } from '../fixtures';

/** Counts the list requests of one endpoint (`/api/v1/visits?…`, not `/visits/{id}` or other paths). */
function countRequests(page: Page, path: string, has?: [string, string]) {
  const state = { n: 0 };
  page.on('request', (r) => {
    const u = new URL(r.url());
    if (r.method() === 'GET' && u.pathname.endsWith(path) && (!has || u.searchParams.get(has[0]) === has[1])) state.n += 1;
  });
  return state;
}

const stamp = (page: Page) => page.getByTestId('updated-at');

/**
 * FR-W-088: Visits reloads by itself every minute, waits while a visit is open in the drawer, and carries on after
 * the drawer closes. The clock is Playwright's, so the test does not wait real minutes.
 */
test('visits: the list reloads every minute, waits while the drawer is open, then carries on (FR-W-088)', async ({ page }) => {
  await page.clock.install();
  const visits = countRequests(page, '/visits');
  await login(page, 'manager');
  await page.goto('/visits/?range=30d');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(visitsBn.title);
  await expect(stamp(page)).toHaveAttribute('data-state', 'on');
  await expect(stamp(page)).toContainText(commonBn.updated.on);
  await expect(page.locator('tbody tr button').first()).toBeVisible();
  const first = visits.n;
  expect(first).toBeGreaterThan(0);

  await page.clock.fastForward(61_000);
  await expect.poll(() => visits.n).toBe(first + 1);

  // a visit is open: the list waits, however long the drawer stays open
  await page.locator('tbody tr button').first().click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect(stamp(page)).toHaveAttribute('data-state', 'paused');
  await page.clock.fastForward(5 * 60_000);
  await page.waitForTimeout(300);
  expect(visits.n).toBe(first + 1);
  await expect(page.getByRole('dialog')).toBeVisible();

  // closed: it carries on
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toBeHidden();
  await expect(stamp(page)).toHaveAttribute('data-state', 'on');
  await page.clock.fastForward(61_000);
  await expect.poll(() => visits.n).toBeGreaterThan(first + 1);

  // the button reloads at once
  const before = visits.n;
  await stamp(page).getByRole('button', { name: commonBn.updated.now }).click();
  await expect.poll(() => visits.n).toBe(before + 1);
});

test('collections and attendance reload by themselves; a past attendance day and a 500-row customers page do not (FR-W-088)', async ({ page }) => {
  await page.clock.install();
  const collections = countRequests(page, '/collections');
  const days = countRequests(page, '/attendance/days');
  // the list page itself (100 rows), not the sidebar's broken-promise count, which has its own two-minute timer
  const customers = countRequests(page, '/customers', ['limit', '100']);
  await login(page, 'manager');

  await page.goto('/collections/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(colBn.title);
  await expect(stamp(page)).toHaveAttribute('data-state', 'on');
  const c0 = collections.n;
  await page.clock.fastForward(61_000);
  await expect.poll(() => collections.n).toBe(c0 + 1);

  await page.goto('/attendance/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(attendanceBn.title);
  await expect(stamp(page)).toHaveAttribute('data-state', 'on');
  const d0 = days.n;
  await page.clock.fastForward(61_000);
  await expect.poll(() => days.n).toBe(d0 + 1);

  // yesterday cannot change by itself: the time of the last read and the button, no timer
  await page.getByRole('button', { name: attendanceBn.prevDay }).click();
  await expect(stamp(page)).toHaveAttribute('data-state', 'off');
  await expect(stamp(page)).not.toContainText(commonBn.updated.on);
  const d1 = days.n;
  await page.clock.fastForward(5 * 60_000);
  await page.waitForTimeout(300);
  expect(days.n).toBe(d1);

  // customers: 100 rows reload every two minutes; 500 rows only on the button
  await page.goto('/customers/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(custBn.title);
  await expect(stamp(page)).toHaveAttribute('data-state', 'on');
  const k0 = customers.n;
  await page.clock.fastForward(61_000);
  await page.waitForTimeout(300);
  expect(customers.n).toBe(k0);
  await page.clock.fastForward(60_000);
  await expect.poll(() => customers.n).toBe(k0 + 1);
  await page.goto('/customers/?size=500');
  await expect(stamp(page)).toHaveAttribute('data-state', 'off');
});
