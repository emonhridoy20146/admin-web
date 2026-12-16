import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import systemBn from '../../src/features/system/i18n/bn.json' with { type: 'json' };
import commonBn from '../../src/shared/i18n/common.bn.json' with { type: 'json' };
import attendanceBn from '../../src/features/attendance/i18n/bn.json' with { type: 'json' };
import { login, nav, S, submenu } from '../fixtures';

// Owner request 2026-11-22 (FR-W-054/055, master FR-MED-002..004, field-api 1.37.0 ADR-050): photos live in Cloudinary;
// from the 5th the previous months' photos can be deleted in one go after typing DELETE <YYYY-MM>; an admin deletes the
// attendance photos of a staff member's day and a log stays where each photo was.

// axe reads colours as they are at that instant: wait until the dialog's pop-in and the button's opacity transition
// have ended, or a half-faded text is reported as low contrast (seen once in CI on 2026-12-12, `color-contrast` on
// the confirm dialog's hint). The check itself is unchanged.
const serious = async (page: import('@playwright/test').Page) => {
  await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running' || a.effect?.getComputedTiming().iterations === Infinity));
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
  return r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id}: ${v.nodes[0]?.target.join(' ')}`);
};

test('photo storage: alert from the 5th, typed confirmation, deletes every previous month with progress', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-11-22T10:00:00+06:00'));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await login(page, 'admin');
  // the dashboard card turns into the alert
  await expect(page.getByTestId('purge-alert').first()).toBeVisible();

  await nav(page, systemBn.photos.title, S.admin);
  await expect(page.getByTestId('photo-store')).toHaveText(systemBn.photos.store.cloudinary);
  await expect(page.getByTestId('purge-alert')).toBeVisible();
  const months = page.getByTestId('purge-months');
  await expect(months.locator('tbody tr')).toHaveCount(3);
  await expect(months.locator('tfoot')).toContainText('৮৯৫'); // 95 + 388 + 412 photos

  // only some months: up to the end of the oldest one (before = the next month)
  const upTo = page.getByTestId('purge-upto');
  await upTo.selectOption('2026-09');
  await expect(months.locator('tbody tr')).toHaveCount(1);
  await expect(months.locator('tfoot')).toContainText('৯৫');
  await expect(page.getByTestId('proofs-count')).toContainText('৪টি');
  await upTo.selectOption('2026-11');
  await expect(months.locator('tfoot')).toContainText('৮৯৫');

  // money proofs: a separate danger zone that names how many there are, never deleted unless ticked
  const zone = page.getByTestId('danger-zone');
  await expect(zone).toContainText(systemBn.photos.danger.title);
  await expect(page.getByTestId('proofs-count')).toContainText('২৮টি');
  const tick = zone.getByRole('checkbox');
  await tick.click();
  await expect(months.locator('tfoot')).toContainText('৯২৩'); // + 28 proofs
  expect(await serious(page)).toEqual([]);

  // with proofs, the typed word is not enough: a second acknowledgement is needed
  await page.getByRole('button', { name: /৯২৩/ }).click();
  let dialog = page.getByRole('dialog').filter({ hasText: systemBn.photos.confirm.title });
  await dialog.getByRole('textbox').fill('DELETE 2026-11');
  await expect(dialog.getByRole('button', { name: /৯২৩/ })).toBeDisabled();
  await dialog.getByRole('checkbox').click();
  await expect(dialog.getByRole('button', { name: /৯২৩/ })).toBeEnabled();
  expect(await serious(page)).toEqual([]);
  await dialog.getByRole('button', { name: commonBn.actions.cancel }).click();
  await expect(dialog).toBeHidden();
  await tick.click();
  await expect(months.locator('tfoot')).toContainText('৮৯৫');

  await page.getByRole('button', { name: /৮৯৫/ }).click();
  dialog = page.getByRole('dialog').filter({ hasText: systemBn.photos.confirm.title });
  const confirm = dialog.getByRole('button', { name: /৮৯৫/ });
  await expect(confirm).toBeDisabled();
  const box = dialog.getByRole('textbox');
  await box.fill('delete 2026-11'); // not exact: still off
  await expect(confirm).toBeDisabled();
  await box.fill('DELETE 2026-11');
  await expect(confirm).toBeEnabled();
  expect(await serious(page)).toEqual([]);
  await confirm.click();
  await expect(dialog).toBeHidden();

  await expect(page.getByTestId('purge-done')).toContainText('৮৯৫');
  await expect(page.getByText(systemBn.photos.old.empty)).toBeVisible();
  await expect(page.getByTestId('purge-alert')).toHaveCount(0);
  await expect(page.getByRole('button', { name: '০টি ছবি মুছুন', exact: true })).toBeDisabled();
});

test('photo storage is not offered to a manager (media.delete is super admin only)', async ({ page }) => {
  await login(page, 'manager');
  await expect(page.getByRole('navigation').first().getByRole('link', { name: new RegExp(`^${systemBn.photos.title}`) })).toHaveCount(0);
  // FR-W-075: photos is a page of the Admin submenu; the manager sees the Admin section (users) without it
  const admin = submenu(page.getByRole('navigation').first(), S.admin);
  await expect(admin).toBeVisible();
  await expect(admin.getByRole('link').first()).toBeVisible();
  await expect(admin.getByRole('link', { name: new RegExp(`^${systemBn.photos.title}`) })).toHaveCount(0);
  await expect(page.getByTestId('purge-alert')).toHaveCount(0);
});

test('attendance: an admin deletes the photos of a staff member\'s day and the log stays where each photo was', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await login(page, 'admin');
  await nav(page, attendanceBn.title, S.staff);
  // A past working day: yesterday, or the day before when yesterday was Friday (the weekly day off: nobody
  // worked, no photos). The mock's day status is a hash of staff member and date, so whoever is first in the
  // list may be absent or on leave that day; only rows with clock times are tried.
  const prev = page.getByRole('button', { name: attendanceBn.prevDay });
  // the day is read from the link: the date box shows it day first (DD/MM/YYYY)
  const day = () => new URL(page.url()).searchParams.get('date')!;
  await prev.click();
  await expect(page).toHaveURL(/date=\d{4}-\d{2}-\d{2}/);
  if (new Date(`${day()}T12:00:00Z`).getUTCDay() === 5) {
    const friday = day();
    await prev.click();
    await expect.poll(day).not.toBe(friday);
  }
  const button = page.getByRole('dialog').getByRole('button', { name: attendanceBn.events.deletePhotos.button });
  // the first staff member with photos that day (the drawer reads the page's date, so a row still on screen
  // from the day before only opens that person's day here)
  const rows = page.locator('tbody tr').filter({ hasText: /AM|PM/ });
  await expect(rows.first()).toBeVisible();
  let found = false;
  for (let i = 0; i < Math.min(8, await rows.count()); i++) {
    await rows.nth(i).locator('td').nth(3).click();
    const drawer = page.getByRole('dialog');
    await expect(drawer).toBeVisible();
    await expect(drawer.locator('ol li').first().or(drawer.getByText(attendanceBn.events.empty))).toBeVisible();
    if (await button.isVisible()) {
      found = true;
      break;
    }
    await page.keyboard.press('Escape');
    await expect(drawer).toBeHidden();
  }
  expect(found).toBe(true);
  await button.click();
  const confirm = page.getByRole('dialog').filter({ hasText: attendanceBn.events.deletePhotos.title });
  await confirm.getByRole('textbox').fill('DELETE');
  await confirm.getByRole('button', { name: /মুছুন/ }).last().click();
  await expect(confirm).toBeHidden();

  const drawer = page.getByRole('dialog');
  const logs = drawer.getByTestId('selfie-deleted');
  await expect(logs.first()).toBeVisible();
  const [before, after] = attendanceBn.events.deletedBy.split('{{name}}').map((x) => x.trim());
  await expect(logs.first()).toContainText(before!);
  await expect(logs.first()).toContainText(after!);
  await expect(drawer.getByText(attendanceBn.events.photoDeleted).first()).toBeVisible();
  await expect(drawer.getByRole('button', { name: attendanceBn.events.deletePhotos.button })).toHaveCount(0);
  expect(await serious(page)).toEqual([]);
});
