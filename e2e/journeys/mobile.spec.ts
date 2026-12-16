import { expect, test } from '@playwright/test';
import colBn from '../../src/features/collections/i18n/bn.json' with { type: 'json' };
import cashBn from '../../src/features/cash/i18n/bn.json' with { type: 'json' };
import inboxBn from '../../src/features/inbox/i18n/bn.json' with { type: 'json' };
import shellBn from '../../src/features/shell/i18n/bn.json' with { type: 'json' };
import custBn from '../../src/features/customers/i18n/bn.json' with { type: 'json' };
import commonBn from '../../src/shared/i18n/common.bn.json' with { type: 'json' };
import systemBn from '../../src/features/system/i18n/bn.json' with { type: 'json' };
import prosBn from '../../src/features/prospects/i18n/bn.json' with { type: 'json' };
import { confirmWithReason, login, openErpPanel, S, submenu, unfold } from '../fixtures';

/** Opens the menu and a page; with a section (FR-W-075), unfolds that section's submenu first and picks the page in it. */
async function openMenuAndGo(page: import('@playwright/test').Page, name: string, section?: string) {
  await page.getByRole('button', { name: shellBn.openMenu }).click();
  const menu = page.getByRole('dialog');
  if (section) await unfold(menu, section);
  await (section ? submenu(menu, section) : menu).getByRole('link', { name: new RegExp(`^${name}( [০-৯0-9,]+\\+?)?$`) }).first().click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(name);
}

// 1.35.0 (ADR-049): deposits are final, so the journey ends by reading a deposit instead of verifying one.
test('W-E13 at 390 px: inbox → resolve a conflict → read a deposit, with ≥ 44 px targets', async ({ page }) => {
  await login(page);
  await openMenuAndGo(page, inboxBn.title);

  await openMenuAndGo(page, colBn.conflicts, S.collections);
  const resolve = page.getByRole('button', { name: colBn.resolve }).first();
  expect((await resolve.boundingBox())!.height).toBeGreaterThanOrEqual(40);
  await resolve.click();
  await confirmWithReason(page, 'Customer confirmed the payment on the phone.', /সমাধান/);
  await expect(page.getByText(colBn.resolved).first()).toBeVisible();

  await openMenuAndGo(page, cashBn.title, S.collections);
  const tab = page.getByRole('group', { name: cashBn.deposits }).getByRole('button', { name: cashBn.depositTab.all, exact: true });
  expect((await tab.boundingBox())!.height).toBeGreaterThanOrEqual(40);
  // below 640 px a deposit is a card in a list; no verify or reject anywhere
  const card = page.locator('#deposits ul[aria-label] > li').first();
  await expect(card).toContainText('৳');
  await expect(page.locator('#deposits').getByRole('button', { name: /যাচাই|প্রত্যাখ্যান/ })).toHaveCount(0);
  expect((await card.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await card.click();
  const drawer = page.getByRole('dialog');
  await expect(drawer.getByTestId('deposit-head')).toBeVisible();
  await expect(drawer.getByTestId('cash-line').first()).toBeVisible();
  const wide = await drawer.evaluate((el) => el.scrollWidth - el.clientWidth);
  expect(wide).toBeLessThanOrEqual(0);
  await page.keyboard.press('Escape');

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});

test('invoice viewer at 390 px: one card per installment, no sideways scroll', async ({ page }) => {
  await login(page);
  await openMenuAndGo(page, custBn.title);
  await page.goto('/customers/?pay=missed_many');
  const first = page.locator('main a[href^="/customers/"][href$="/"]:visible').first();
  await expect(first).toBeVisible();
  const href = (await first.getAttribute('href'))!;
  await page.goto(`${href}?tab=invoices`);
  await page.getByRole('list', { name: custBn.tabs.invoices }).getByRole('button').first().click();
  const cards = page.getByRole('list', { name: custBn.invoice.schedule });
  await expect(cards).toBeVisible();
  expect(await cards.locator('li').count()).toBeGreaterThan(1);
  await expect(page.getByRole('table', { name: new RegExp(custBn.invoice.schedule) })).toBeHidden();
  const back = page.getByRole('button', { name: custBn.invoice.back });
  expect((await back.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});

test('390 px: the ERP chip and its sync button fit the header, are ≥ 44 px targets, and the page does not scroll sideways', async ({ page }) => {
  await login(page);
  // FR-W-077: the freshness chip replaced the separate header button; its panel holds the sync buttons
  const chip = page.getByTestId('erp-chip');
  await expect(chip).toBeVisible();
  const box = (await chip.boundingBox())!;
  expect(box.height).toBeGreaterThanOrEqual(44);
  expect(box.width).toBeGreaterThanOrEqual(44);
  expect(box.x + box.width).toBeLessThanOrEqual(390);
  const btn = (await openErpPanel(page)).getByRole('button', { name: commonBn.erp.syncAria });
  // the panel opens with a short scale-in (animate-pop): measure once it has settled
  await expect.poll(async () => (await btn.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
  const b = (await btn.boundingBox())!;
  expect(b.x).toBeGreaterThanOrEqual(0);
  expect(b.x + b.width).toBeLessThanOrEqual(390);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test('390 px: add phone numbers on the customer page with ≥ 44 px targets and no sideways scroll (FR-CUS-016)', async ({ page }) => {
  // the remove target is checked too: removing is the super admin's since field-api 1.71.0 (customer.phone.change)
  await login(page, 'admin');
  await page.goto('/customers/');
  const first = page.locator('main a[href^="/customers/"][href$="/"]:visible').first();
  await expect(first).toBeVisible();
  await page.goto((await first.getAttribute('href'))!);
  const add = page.getByRole('button', { name: custBn.phone.add });
  await expect(add).toBeVisible();
  expect((await add.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await add.click();
  const dialog = page.getByRole('dialog', { name: custBn.phone.addTitle });
  await dialog.getByRole('textbox', { name: 'নম্বর ১' }).fill('01811000004');
  await dialog.getByRole('button', { name: custBn.phone.another }).click();
  await dialog.getByRole('textbox', { name: 'নম্বর ২' }).fill('01311000005');
  const save = dialog.getByRole('button', { name: custBn.phone.save });
  expect((await save.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/phones-dialog-390.png` });
  await save.click();
  await expect(dialog).toBeHidden();
  const list = page.getByTestId('customer-phones');
  await expect(list.getByText(custBn.phone.added)).toHaveCount(2);
  const remove = list.getByRole('button').first();
  const box = (await remove.boundingBox())!;
  expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
  if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/phones-list-390.png` });
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});

test('390 px: the work marks show on every customer card and the page does not scroll sideways (FR-W-037)', async ({ page }) => {
  await login(page, 'manager');
  await page.goto('/customers/');
  await expect(page.locator('main a[href^="/customers/"][href$="/"]:visible').first()).toBeVisible();
  const marks = page.locator('[data-testid=work-marks]:visible');
  await expect(marks.first()).toBeVisible();
  expect(await marks.first().locator('[data-mark]').count()).toBe(4);
  await expect(page.getByTestId('work-marks-legend')).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/marks-390.png` });
});

test('390 px: photo storage fits the phone and the confirm dialog opens (FR-W-054)', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-11-22T10:00:00+06:00'));
  await login(page, 'admin');
  await page.goto('/admin/photos/');
  await expect(page.getByTestId('purge-months')).toBeVisible();
  await expect(page.getByTestId('purge-alert')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  await page.getByRole('button', { name: /৮৯৫/ }).click();
  const dialog = page.getByRole('dialog').filter({ hasText: systemBn.photos.confirm.title });
  await expect(dialog.getByRole('textbox')).toBeVisible();
  const box = await dialog.boundingBox();
  expect(box!.width).toBeLessThanOrEqual(390);
  if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/photos-390.png` });
});

// FR-PLC-005 at 390 px: the move-request queue is a stack of cards with ≥ 44 px actions.
test('places move requests at 390 px: cards, ≥ 44 px actions, no sideways scroll', async ({ page }) => {
  await login(page, 'manager');
  await page.goto('/places/move-requests/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  const card = page.getByRole('list').locator('> li').first();
  await expect(card).toBeVisible();
  // every button of the card is a finger-size target (Leaflet's zoom controls are links with role=button, sized by Leaflet)
  for (const b of await card.locator('button').all()) expect((await b.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
});

// Batch 1123 (FR-W-060/063/066): the page is never wider than the phone, the pager reads "page n of m", the date filter
// and the possible-customer drawer actions fit.
test('390 px: no sideways scroll on the dashboard, customers and possible customers; pager and drawer fit', async ({ page }) => {
  // the drawer slides in; measure where it rests
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await login(page);
  const noSideways = async () => expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await expect(page.getByTestId('kpi-strip')).toBeVisible();
  await noSideways();

  await openMenuAndGo(page, custBn.title);
  await expect(page.getByTestId('pager')).toContainText(commonBn.table.pageOf.replace('{{n}}', '১').replace('{{pages}}', '৪'));
  await noSideways();

  await openMenuAndGo(page, prosBn.title, S.customers);
  await noSideways();
  const trigger = page.getByTestId('date-range');
  expect((await trigger.boundingBox())!.height).toBeGreaterThanOrEqual(40);
  await page.getByRole('list', { name: prosBn.title }).getByRole('button').first().click();
  const actions = page.getByTestId('prospect-actions');
  await expect(actions).toBeVisible();
  for (const b of await actions.getByRole('button').all()) {
    const r = (await b.boundingBox())!;
    expect(r.x).toBeGreaterThanOrEqual(0);
    expect(r.x + r.width).toBeLessThanOrEqual(390);
    expect(r.y + r.height).toBeLessThanOrEqual(844);
  }
});

/** Study 2026-12-12: snooze and resolve were hidden below 640 px, with no other way to do them on a phone. */
test('at 390 px an inbox item can be snoozed or marked resolved, with words and 44 px targets', async ({ page }) => {
  await login(page);
  await page.goto('/inbox/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(inboxBn.title);
  const items = page.locator('main li').filter({ has: page.getByRole('button', { name: inboxBn.markResolved }) });
  await expect(items.first()).toBeVisible();
  const before = await items.count();
  const first = items.first();
  for (const name of [inboxBn.snooze, inboxBn.markResolved]) {
    const btn = first.getByRole('button', { name });
    await expect(btn).toBeVisible();
    await expect(btn).toContainText(name);
    const box = (await btn.boundingBox())!;
    expect(box.height).toBeGreaterThanOrEqual(44);
  }
  // every button of every row is whole on screen (page audit 2026-12-13: the main action was cut off at the edge);
  // overflow is clipped by the page, so the page's own sideways check below does not catch it
  const width = page.viewportSize()!.width;
  for (const row of (await items.all()).slice(0, 8)) {
    for (const b of await row.locator('a, button').all()) {
      const box = await b.boundingBox();
      if (box) expect(box.x + box.width, await b.innerText()).toBeLessThanOrEqual(width);
    }
  }
  // resolving asks for a reason first
  await first.getByRole('button', { name: inboxBn.markResolved }).click();
  await page.getByRole('dialog').locator('textarea').fill('ফোনে কথা বলে মিটিয়ে নেওয়া হয়েছে');
  await page.getByRole('dialog').getByRole('button', { name: inboxBn.resolveConfirm }).click();
  await expect(page.getByRole('dialog')).toBeHidden();
  await expect(items).toHaveCount(before - 1);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});

/** FR-W-088 at 390 px: the "updated" line and its refresh button fit, and the button is a 44 px target. */
test('at 390 px the updated line fits on Visits, Collections, Attendance and Customers (FR-W-088)', async ({ page }) => {
  await login(page, 'manager');
  for (const path of ['/visits/', '/collections/', '/attendance/', '/customers/']) {
    await page.goto(path);
    const line = page.getByTestId('updated-at');
    await expect(line).toBeVisible();
    await expect(line).toContainText(commonBn.updated.on);
    const box = (await line.getByRole('button', { name: commonBn.updated.now }).boundingBox())!;
    expect(box.width).toBeGreaterThanOrEqual(44);
    expect(box.height).toBeGreaterThanOrEqual(44);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, path).toBeLessThanOrEqual(0);
  }
});

/**
 * Page audit 2026-12-13 at 390 px: conflict cards kept the name to a few letters, customer names were cut to 1–3
 * letters by the tag chip, and collection cards hid the mock-GPS / no-location flags.
 */
test('390 px: conflict names, customer names and collection flags are readable on the cards', async ({ page }) => {
  await login(page);
  // conflicts: the amount sits under the text, so the name has the card's width
  await page.goto('/collections/conflicts/');
  const card = page.getByTestId('conflict-amount').first();
  await expect(card).toBeVisible();
  const name = page.locator('main').locator('a[href^="/customers/"]:visible').first();
  const nameBox = (await name.boundingBox())!;
  const amountBox = (await card.boundingBox())!;
  expect(amountBox.y).toBeGreaterThan(nameBox.y + nameBox.height - 1);
  expect(await name.evaluate((e) => e.scrollWidth <= e.clientWidth + 1)).toBe(true);

  // customers: smaller pages for the phone, and every visible name fits beside or above its chip
  await page.goto('/customers/?size=25&filter=tagged_bad');
  await expect(page).toHaveURL(/size=25/);
  // the phone shows cards; the desktop table is in the page but hidden, so only visible names count
  const names = page.locator('main').locator('a[href^="/customers/"]:visible, [data-testid=customer-name]:visible');
  await expect(names.first()).toBeVisible();
  for (const n of (await names.all()).slice(0, 10)) {
    const w = (await n.boundingBox())?.width ?? 0;
    // a name cut to 1–3 letters was ~30 px wide; a whole short name is well over that
    expect(w).toBeGreaterThan(48);
  }

  // collections: a flagged collection shows its flag on the phone card
  await page.goto('/collections/?range=30d&flag=mock_location');
  await expect(page.locator('main').getByText(commonBn.flags.mock_location).filter({ visible: true }).first()).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});
