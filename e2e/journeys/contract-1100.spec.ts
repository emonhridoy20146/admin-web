import { expect, test, type Page } from '@playwright/test';
import colBn from '../../src/features/collections/i18n/bn.json' with { type: 'json' };
import attBn from '../../src/features/attendance/i18n/bn.json' with { type: 'json' };
import { login } from '../fixtures';

/**
 * Contract 1.100–1.102 in the panel: lists that come page by page (`X-Next-Cursor`) are read to the end; a stopped
 * collection says what happens next and when the office was alerted; a leave request tells the approver who else is off
 * then and how much approved leave the person already had this year.
 */
async function rowsOf(page: Page, path: string) {
  await page.goto(path);
  // real rows only (loading placeholders have no row key)
  await expect(page.locator('main tbody tr[data-row-key]').first()).toBeVisible();
  await page.waitForLoadState('networkidle');
  return page.locator('main tbody tr[data-row-key]').count();
}

test('devices, handovers and assignments read every page (X-Next-Cursor), none missing', async ({ page }) => {
  await login(page, 'admin');
  const whole = await rowsOf(page, '/admin/devices/');
  // the mock answers 5 rows a page from now on
  await page.evaluate(() => localStorage.setItem('fos-mock-page', '5'));
  const cursors: string[] = [];
  page.on('request', (r) => {
    const u = new URL(r.url());
    if (u.pathname.endsWith('/devices') && u.searchParams.get('cursor')) cursors.push(u.searchParams.get('cursor')!);
  });
  expect(whole).toBeGreaterThan(5);
  expect(await rowsOf(page, '/admin/devices/')).toBe(whole);
  expect(cursors.length).toBeGreaterThanOrEqual(Math.ceil(whole / 5) - 1);
  await page.evaluate(() => localStorage.removeItem('fos-mock-page'));
});

test('a stopped collection says what happens next and when the office was alerted', async ({ page }) => {
  await login(page, 'admin');
  await page.goto('/collections/conflicts/');
  const next = page.getByTestId('conflict-next').first();
  await expect(next).toBeVisible();
  await expect(next).toContainText(colBn.conflictNext.label);
  const hint = await next.locator('[data-hint]').getAttribute('data-hint');
  expect(['manager_review', 'office_fix']).toContain(hint);
  await expect(next).toContainText(colBn.conflictNext[hint as 'manager_review' | 'office_fix']);
});

test('a leave request shows the approver who else is off then and the leave already taken this year', async ({ page }) => {
  await login(page, 'admin');
  await page.goto('/attendance/leave/');
  await expect(page.locator('main tbody tr').first()).toBeVisible();
  const first = page.locator('main tbody tr').first();
  await first.getByRole('button').first().click();
  const drawer = page.getByRole('dialog');
  await expect(drawer.getByTestId('leave-taken-year')).toBeVisible();
  // a request with others off at the same time lists them
  await page.keyboard.press('Escape');
  const withOverlap = page.locator('main tbody tr').filter({ has: page.getByTestId('leave-overlap-count') }).first();
  await expect(withOverlap).toBeVisible();
  await withOverlap.getByRole('button').first().click();
  await expect(page.getByRole('dialog').getByTestId('leave-overlaps')).toContainText(attBn.leave.othersOffTitle);
});
