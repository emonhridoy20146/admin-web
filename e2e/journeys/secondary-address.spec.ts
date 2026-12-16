import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator, type Page } from '@playwright/test';
import custBn from '../../src/features/customers/i18n/bn.json' with { type: 'json' };
import inboxBn from '../../src/features/inbox/i18n/bn.json' with { type: 'json' };
import commonBn from '../../src/shared/i18n/common.bn.json' with { type: 'json' };
import { confirmWithReason, login } from '../fixtures';

/**
 * FR-W-085 (owner request 2026-12-03; contract 1.65.0, field-api FR-CUS-025 / ADR-081): one secondary address per
 * customer next to the ERP address. Managers decide staff requests on /address-requests (the inbox item opens it), and
 * change the address directly with a reason; a request-only user adds once and then asks. Checked at 390 and 1440 px
 * with axe.
 */
const A = custBn.addr;

async function axe(page: Page) {
  await page.waitForLoadState('networkidle');
  await page.mouse.move(1, 1);
  await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running' || a.effect?.getComputedTiming().iterations === Infinity));
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
  expect(r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
}

/** Table rows at ≥ 640 px, cards below. */
const rowsOf = (page: Page, width: number): Locator => (width < 640 ? page.locator('ul.sm\\:hidden > li') : page.locator('table tbody tr'));

for (const width of [390, 1440]) {
  test.describe(`secondary address at ${width} px`, () => {
    test.use({ viewport: { width, height: width < 640 ? 844 : 900 } });

    test('inbox → requests: reject a removal, approve a change; then edit, history, remove and add on the customer page', async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      // the super admin: approves like a manager, and since field-api 1.71.0 is the one who changes or removes the
      // address directly (customer.address.manage); what a manager sees instead is the next test
      await login(page, 'admin');

      // the customers list: the row (card below 640 px) carries the second address under the ERP one
      await page.goto('/customers/');
      await expect(page.getByTestId('row-second-address').filter({ visible: true }).first()).toContainText(A.rowSecond.split('{{')[0]!);

      // the inbox item says who asked and opens the approvals list
      await page.goto('/inbox/');
      const item = page.locator('li').filter({ hasText: inboxBn.types['customer.address_request'] }).filter({ hasText: 'tin-shed' });
      await expect(item).toHaveCount(1);
      await expect(item.getByTestId('inbox-ctx-staff')).toContainText(inboxBn.ctx.requestedBy);
      await item.getByRole('link', { name: new RegExp(inboxBn.action['customer.address_request']) }).click();
      await expect(page).toHaveURL(/\/address-requests\/$/);
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(A.req.title);

      const rows = rowsOf(page, width);
      await expect(rows).toHaveCount(3);
      await expect(page.getByTestId('offline-conflict').filter({ visible: true })).toHaveCount(1);
      await axe(page);

      // reject the removal: ReasonDialog, the row leaves the pending list
      const removal = rows.filter({ hasText: A.req.changeRemove });
      const rejectBtn = removal.getByRole('button').filter({ hasText: A.req.reject });
      if (width < 640) expect((await rejectBtn.boundingBox())!.height).toBeGreaterThanOrEqual(44);
      await rejectBtn.click();
      await confirmWithReason(page, 'গ্রাহক এখনো ওখানেই থাকেন, ফোনে নিশ্চিত।', A.req.reject);
      await expect(page.getByText(A.req.rejected)).toBeVisible();
      await expect(rows).toHaveCount(2);

      // approve the change: confirm names the new text
      const change = rows.filter({ hasText: 'tin-shed' });
      const code = (await change.locator('.font-mono').first().innerText()).trim();
      await change.getByRole('button').filter({ hasText: A.req.approve }).click();
      const confirm = page.getByRole('dialog', { name: A.req.approveTitle });
      await expect(confirm).toContainText('tin-shed');
      await confirm.getByRole('button', { name: A.req.approve }).click();
      await expect(confirm).toBeHidden();
      await expect(rows).toHaveCount(1);

      // approved tab: decided by the manager; open the customer
      await page.getByRole('group', { name: A.req.status }).getByRole('button', { name: A.req.tab.approved, exact: true }).click();
      const approved = rows.filter({ hasText: code });
      await expect(approved.getByText(commonBn.status.addr_approved)).toBeVisible();
      await approved.getByRole('link').first().click();
      await expect(page).toHaveURL(/\/customers\/[^/]+\/$/);

      // both addresses at a glance in the header, the full card under Contact
      await expect(page.getByTestId('address-lines')).toContainText('tin-shed');
      const card = page.getByTestId('customer-addresses');
      await expect(card.getByText(A.erp, { exact: true })).toBeVisible();
      const second = card.getByTestId('second-address');
      await expect(second).toContainText('tin-shed');
      await expect(second.getByTestId('address-pending')).toHaveCount(0);
      await axe(page);

      // edit: new text and a reason
      await card.getByRole('button', { name: A.edit }).click();
      const edit = page.getByRole('dialog', { name: A.editTitle });
      await edit.getByRole('textbox', { name: A.text }).fill('কালাতলা বাজার, স্কুলের দক্ষিণে টিনশেড ঘর');
      await edit.getByRole('textbox', { name: commonBn.reason.text }).fill('অফিসে ফোন করে ঠিক বানান দিলেন');
      await edit.getByRole('button', { name: A.editConfirm }).click();
      await expect(edit).toBeHidden();
      await expect(page.getByText(A.done.applied)).toBeVisible();
      await expect(second).toContainText('স্কুলের দক্ষিণে');

      // history: newest first, the office change on top, the approval and the add below
      await card.getByRole('button', { name: A.history }).click();
      const hist = page.getByRole('dialog', { name: A.hist.title });
      const entries = hist.getByTestId('address-history').locator('> li');
      await expect(entries.first()).toContainText(A.hist.mode.direct);
      await expect(entries.first()).toContainText('অফিসে ফোন করে');
      expect(await entries.count()).toBeGreaterThanOrEqual(3);
      await expect(hist.getByText(commonBn.status.addr_approved).first()).toBeVisible();
      await axe(page);
      await hist.getByRole('button', { name: A.hist.close }).last().click();
      await expect(hist).toBeHidden();

      // remove with a reason, then add again (super admin: at once)
      await card.getByRole('button', { name: A.remove }).click();
      await confirmWithReason(page, 'ভুল ঠিকানা, মুছে দিন', A.removeConfirm);
      await expect(page.getByText(A.done.removed)).toBeVisible();
      await expect(second).toContainText(A.none);
      await card.getByRole('button', { name: A.add, exact: true }).click();
      const add = page.getByRole('dialog', { name: A.addTitle });
      await add.getByRole('textbox', { name: A.text }).fill('  নতুন   ঠিকানা,\n বাজারের পাশে ');
      await add.getByRole('button', { name: A.save }).click();
      await expect(add).toBeHidden();
      await expect(second).toContainText('নতুন ঠিকানা, বাজারের পাশে');
    });
  });
}

test('a branch manager asks for a change instead of editing or removing the second address (field-api 1.71.0)', async ({ page }) => {
  await login(page, 'manager');
  await page.goto('/customers/');
  const withSecond = page.getByTestId('row-second-address').filter({ visible: true }).first();
  await expect(withSecond).toBeVisible();
  const href = await page.locator('table tbody tr, ul.sm\\:hidden > li').filter({ has: withSecond }).first().locator('a[href^="/customers/"][href$="/"]').first().getAttribute('href');
  await page.goto(href!);
  await expect(page).toHaveURL(/\/customers\/[^/]+\/$/);
  const card = page.getByTestId('customer-addresses');
  await expect(card.getByTestId('second-address')).toBeVisible();
  await expect(card.getByRole('button', { name: A.edit })).toHaveCount(0);
  await expect(card.getByRole('button', { name: A.remove })).toHaveCount(0);
  await expect(card.getByRole('button', { name: A.request })).toBeVisible();
});

test('request-only user: adds once, then asks; another staff member\'s waiting request is said in words', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  // the seed is the same on every load: read the codes of two customers from the manager's list first
  await login(page, 'manager');
  await page.goto('/address-requests/');
  const rows = page.locator('table tbody tr');
  await expect(rows).toHaveCount(3);
  const busy = (await rows.filter({ hasText: 'tin-shed' }).locator('.font-mono').first().innerText()).trim();
  await page.evaluate(() => sessionStorage.clear());

  await login(page, 'desk');
  // no approvals page for a request-only user
  await expect(page.getByRole('navigation').first().getByRole('link', { name: new RegExp(`^${A.req.title}`) })).toHaveCount(0);

  // someone else's request waits: "Request change" is offered, the note names who, the server's 409 is said in words
  await page.goto(`/customers/?q=${encodeURIComponent(busy)}`);
  const hit = page.locator('table tbody tr').filter({ hasText: busy });
  await expect(page.locator('table tbody tr')).toHaveCount(1);
  await expect(hit.getByTestId('row-second-address').getByText(commonBn.status.addr_pending)).toBeVisible();
  await hit.click({ position: { x: 8, y: 8 } });
  let drawer = page.getByRole('dialog');
  let card = drawer.getByTestId('customer-addresses');
  await expect(card.getByTestId('address-pending')).toBeVisible();
  await expect(card.getByRole('button', { name: A.edit })).toHaveCount(0);
  await card.getByRole('button', { name: A.request }).click();
  const ask = page.getByRole('dialog', { name: A.reqTitle });
  await ask.getByRole('textbox', { name: A.text }).fill('অন্য একটি ঠিকানা');
  await ask.getByRole('textbox', { name: commonBn.reason.text }).fill('গ্রাহক নিজে বললেন');
  await ask.getByRole('button', { name: A.reqConfirm }).click();
  await expect(ask.getByRole('alert')).toContainText(A.err.requestPending);
  await ask.getByRole('button', { name: commonBn.actions.cancel }).click();
  await page.keyboard.press('Escape');

  // a customer without one: add once (applied), then only "Request change"; asking to remove shows "Pending approval"
  await page.goto('/customers/');
  await expect(page.locator('table tbody tr a').first()).toBeVisible();
  const free = page.locator('table tbody tr').filter({ hasNot: page.getByTestId('row-second-address') }).first();
  await free.click({ position: { x: 8, y: 8 } });
  drawer = page.getByRole('dialog');
  card = drawer.getByTestId('customer-addresses');
  await expect(card.getByTestId('second-address')).toContainText(A.none);
  await card.getByRole('button', { name: A.add, exact: true }).click();
  const add = page.getByRole('dialog', { name: A.addTitle });
  await expect(add.getByText(A.addOnce)).toBeVisible();
  await add.getByRole('textbox', { name: A.text }).fill('পশ্চিম পাড়া, পুকুরের পাশে');
  await add.getByRole('button', { name: A.save }).click();
  await expect(add).toBeHidden();
  await expect(page.getByText(A.done.added)).toBeVisible();
  await expect(card.getByTestId('second-address')).toContainText('পশ্চিম পাড়া');
  await expect(card.getByRole('button', { name: A.add, exact: true })).toHaveCount(0);

  await card.getByRole('button', { name: A.request }).click();
  const req = page.getByRole('dialog', { name: A.reqTitle });
  await req.getByRole('combobox', { name: A.reqKind }).selectOption('remove');
  await expect(req.getByRole('textbox', { name: A.text })).toHaveCount(0);
  await req.getByRole('textbox', { name: commonBn.reason.text }).fill('ভুল করে যোগ হয়েছিল');
  await req.getByRole('button', { name: A.reqConfirm }).click();
  await expect(req).toBeHidden();
  await expect(page.getByText(A.done.requested)).toBeVisible();
  await expect(card.getByTestId('address-pending')).toBeVisible();
  await expect(card.getByTestId('address-pending-change')).toContainText(A.pendingRemove);
  await axe(page);
});
