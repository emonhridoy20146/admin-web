import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { enableMf, login } from '../fixtures';
import bn from '../../src/features/mf-admin/i18n/bn.json' with { type: 'json' };
import commonBn from '../../src/shared/i18n/common.bn.json' with { type: 'json' };

const A = bn.audit;
const SHOT = process.env.SHOT_DIR;
const shot = async (page: Page, name: string) => { if (SHOT) await page.screenshot({ path: `${SHOT}/${name}.png`, fullPage: true }); };
/** The page shows Bangla digits (the mock's user setting): a masked number reads ০১৭****৫৬৭৮. */
const bd = (s: string) => s.replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[Number(d)]!);
/** None of the mock's full NIDs or phone numbers may be on screen or in a file, in either digit set. */
const FULL = ['1990123456789', '1990987654321', '1234567890', '8512345678', '01712345678', '01898765432', '+8801712345678', '+8801700000310'];
const expectMasked = (text: string) => { for (const f of FULL) { expect(text).not.toContain(f); expect(text).not.toContain(bd(f)); } };
const HEX24 = /\b[0-9a-f]{24}\b/i;
/** The mock has 40 entries over several days: every check below holds at any hour (the default range is "all time"). */
const TOTAL = 40;

async function openAudit(page: Page, query = '') {
  await enableMf(page);
  await login(page);
  await page.goto(`/mf/admin/audit/${query}`);
  await expect(page.getByRole('heading', { level: 1, name: A.title })).toBeVisible();
  await expect(page.getByTestId('audit-action').filter({ visible: true }).first()).toBeVisible();
}
/** Every visible sentence in the list is `text` (the list may still show the previous rows for a moment while a filter loads). */
const allAre = (page: Page, text: string) => expect.poll(async () => { const t = await page.getByTestId('audit-action').filter({ visible: true }).allInnerTexts(); return t.length > 0 && t.every((x) => x === text); }).toBe(true);
const row = (page: Page, sentence: string) => page.locator('tbody tr').filter({ hasText: sentence }).first();

test('Microfinance audit log: who, what in words, and no ids or JSON in the list', async ({ page }) => {
  await openAudit(page);
  // who: a name, a role badge and a staff code (never an id)
  const first = page.locator('tbody tr').first();
  await expect(first.getByTestId('audit-actor')).toContainText(/\S/);
  await expect(page.getByTestId('audit-actor').filter({ hasText: 'শাহীন আলম' }).first()).toBeVisible();
  await expect(page.getByTestId('audit-actor').filter({ hasText: bn.roles.mf_branch_manager }).first()).toBeVisible();
  await expect(page.getByTestId('audit-actor').filter({ hasText: 'BM-001' }).first()).toBeVisible();
  // what: sentences, also for an action the page does not know
  await expect(row(page, A.actions['customer.rename'])).toBeVisible();
  await expect(row(page, A.actions['collection.void'])).toBeVisible();
  await expect(row(page, A.genericAny)).toBeVisible();
  await expect(row(page, A.genericEntity.replace('{{entity}}', A.entities.loan))).toBeVisible();
  // on what: the record's name and a link where the record has a page
  await expect(page.getByTestId('audit-target').getByRole('link').first()).toHaveAttribute('href', /\/mf\/(customers|loans)\/view\/\?id=/);
  // nothing in the list looks like a database id or JSON
  const text = await page.locator('main').innerText();
  expect(text).not.toMatch(HEX24);
  expect(text).not.toMatch(/[{}"]/);
  expect(text).not.toMatch(/\b(customer|loan|collection)\.[a-z_.]+\b/);
  await shot(page, 'list');
});

test('Microfinance audit log: the drawer shows what changed, before → after, in words', async ({ page }) => {
  await openAudit(page);
  await row(page, A.actions['customer.update']).click();
  const drawer = page.getByTestId('audit-drawer');
  await expect(drawer).toBeVisible();
  expect(page.url()).toMatch(/drawer=au-\d+/);
  const table = drawer.getByTestId('audit-changes');
  // field names in words, the old value struck and red, the new one green
  const father = table.locator('tr').filter({ hasText: A.fields.fatherName });
  await expect(father.getByTestId('audit-before')).toHaveText('আব্দুল করিম');
  await expect(father.getByTestId('audit-after')).toHaveText('আব্দুল জব্বার');
  await expect(father.getByTestId('audit-before')).toHaveClass(/line-through/);
  await expect(father.getByTestId('audit-after')).toHaveClass(/text-success/);
  // the reason, the person, and no ids or JSON; the unchanged field waits behind a button
  await expect(drawer.getByTestId('audit-reason')).toContainText('পিতার নাম ভুল ছিল');
  await expect(drawer.getByTestId('audit-actor')).toContainText('শাহীন আলম');
  await expect(table.locator('tr').filter({ hasText: A.fields.note })).toHaveCount(0);
  await drawer.getByRole('button', { name: /অপরিবর্তিত/ }).click();
  await expect(table.locator('tr').filter({ hasText: A.fields.note })).toHaveCount(1);
  const text = await drawer.innerText();
  expect(text).not.toMatch(HEX24);
  expect(text).not.toMatch(/[{}"]/);
  await shot(page, 'drawer');
  // Escape closes it and clears the address
  await page.keyboard.press('Escape');
  await expect(drawer).toBeHidden();
  expect(page.url()).not.toContain('drawer=');
});

test('Microfinance audit log: a NID and phone numbers are masked in the drawer, the raw view and the CSV', async ({ page }) => {
  await openAudit(page);
  await row(page, A.actions['customer.nid.update']).click();
  const drawer = page.getByTestId('audit-drawer');
  await expect(drawer.getByTestId('audit-before').first()).toBeVisible();
  const text = await drawer.innerText();
  expect(text).toContain(bd('****6789'));
  expect(text).toContain(bd('****4321'));
  expectMasked(text);
  // raw data: closed by default, a warning when opened, still masked
  await expect(drawer.getByTestId('audit-raw')).toHaveCount(0);
  await drawer.getByTestId('audit-raw-toggle').click();
  await expect(drawer.getByTestId('audit-raw')).toBeVisible();
  await expect(drawer.getByText(A.detail.rawWarn)).toBeVisible();
  const raw = await drawer.getByTestId('audit-raw').innerText();
  expect(raw).toContain('****6789');
  expectMasked(raw);
  await page.keyboard.press('Escape');
  // a phone number inside a reason is masked in the list too
  const list = await page.locator('main').innerText();
  expectMasked(list);
  // the phone change
  await row(page, A.actions['customer.phone.edited']).click();
  const phone = await page.getByTestId('audit-drawer').innerText();
  expect(phone).toContain(bd('017****5678'));
  expect(phone).toContain(bd('018****5432'));
  expectMasked(phone);
});

test('Microfinance audit log: filters live in the address, "show more" appends, search narrows', async ({ page }) => {
  await openAudit(page);
  // 25 rows first, then the rest
  await expect(page.locator('tbody tr')).toHaveCount(25);
  await page.getByTestId('audit-more').click();
  await expect(page.locator('tbody tr')).toHaveCount(TOTAL);
  await expect(page.getByTestId('audit-more')).toHaveCount(0);
  await expect(page.getByTestId('audit-foot')).toContainText(A.end);
  // record type
  await page.getByTestId('audit-entity-filter').selectOption('loan');
  await expect(page).toHaveURL(/entity=loan/);
  await expect.poll(async () => { const t = await page.getByTestId('audit-target').filter({ visible: true }).allInnerTexts(); return t.length > 0 && t.every((x) => x.includes(A.entities.loan)); }).toBe(true);
  // action
  await page.getByTestId('audit-entity-filter').selectOption('');
  await expect(page).not.toHaveURL(/entity=/);
  await page.getByTestId('audit-action-filter').selectOption('loan.close');
  await expect(page).toHaveURL(/action=loan\.close/);
  await allAre(page, A.actions['loan.close']);
  await page.getByTestId('audit-action-filter').selectOption('');
  await expect(page).not.toHaveURL(/action=/);
  // staff
  const staff = page.getByTestId('audit-actor-filter');
  await staff.selectOption({ index: 1 });
  await expect(page).toHaveURL(/actor=/);
  await expect(page.locator('tbody tr').first()).toBeVisible();
  await staff.selectOption('');
  await expect(page).not.toHaveURL(/actor=/);
  // date range: the shared filter writes it to the address
  await page.getByTestId('date-range').click();
  await page.getByRole('button', { name: new RegExp(`^${commonBn.range['7d']}`) }).click();
  await expect(page).toHaveURL(/range=7d/);
  await page.getByTestId('date-range').click();
  await page.getByRole('button', { name: new RegExp(`^${commonBn.range.all}`) }).click();
  await expect(page).not.toHaveURL(/range=/);
  // search over the loaded rows
  await page.getByTestId('audit-search').fill('সেটিং বদলেছেন');
  await expect(page).toHaveURL(/q=/);
  await allAre(page, A.actions['settings.update']);
  // a link with filters opens the same screen
  await page.goto('/mf/admin/audit/?entity=user&action=user.deactivate');
  await expect(page.getByTestId('audit-entity-filter')).toHaveValue('user');
  await expect(page.getByTestId('audit-action-filter')).toHaveValue('user.deactivate');
  await allAre(page, A.actions['user.deactivate']);
});

test('Microfinance audit log: a CSV of the filtered rows, masked', async ({ page }) => {
  await openAudit(page);
  const dl = page.waitForEvent('download');
  await page.getByTestId('audit-export').click();
  const file = await dl;
  expect(file.suggestedFilename()).toMatch(/\.csv$/);
  const csv = readFileSync((await file.path())!, 'utf8');
  expect(csv.split('\r\n').filter(Boolean)).toHaveLength(TOTAL + 1);
  expect(csv).toContain(A.csv.who);
  expect(csv).toContain('শাহীন আলম');
  expect(csv).toContain(A.actions['customer.rename']);
  expect(csv).toContain(bd('****6789'));
  expect(csv).not.toMatch(HEX24);
  expectMasked(csv);
  await expect(page.getByTestId('audit-export-note')).toContainText(`${TOTAL}`.replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[Number(d)]!));
  // a filter narrows the file
  await page.goto('/mf/admin/audit/?entity=collection');
  await expect(page.getByTestId('audit-action').first()).toBeVisible();
  const dl2 = page.waitForEvent('download');
  await page.getByTestId('audit-export').click();
  const csv2 = readFileSync((await (await dl2).path())!, 'utf8');
  const lines = csv2.split('\r\n').filter(Boolean);
  expect(lines.length).toBeGreaterThan(1);
  expect(lines.length).toBeLessThan(TOTAL);
  for (const l of lines.slice(1)) expect(l).toContain(A.entities.collection);
});

test('Microfinance audit log: a failed load shows an error banner with retry, not an empty list', async ({ page }) => {
  await enableMf(page);
  await login(page);
  await page.goto('/mf/admin/audit/');
  await expect(page.getByRole('heading', { level: 1, name: A.title })).toBeVisible();
  await page.evaluate(() => { (window as unknown as { __FOS_MOCK_AUDIT_FAIL: boolean }).__FOS_MOCK_AUDIT_FAIL = true; });
  await page.getByTestId('audit-entity-filter').selectOption('loan'); // asks the server again
  const banner = page.locator('main [role=alert]');
  await expect(banner).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText(A.emptyTitle)).toHaveCount(0);
  await page.evaluate(() => { (window as unknown as { __FOS_MOCK_AUDIT_FAIL: boolean }).__FOS_MOCK_AUDIT_FAIL = false; });
  await banner.getByRole('button', { name: commonBn.actions.retry }).click();
  await expect(page.getByTestId('audit-action').filter({ visible: true }).first()).toBeVisible();
  await expect(banner).toHaveCount(0);
});

test.describe('390 px', () => {
test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
test('Microfinance audit log at 390 px: cards, 44 px targets, the drawer is a full screen, no sideways scroll', async ({ page }) => {
  await openAudit(page);
  const noSideScroll = async () => expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
  await noSideScroll();
  // the cards carry the same words
  await expect(page.getByTestId('audit-actor').filter({ visible: true }).first()).toContainText(/\S/);
  // the controls are at least 44 px tall
  for (const loc of [page.getByTestId('audit-export'), page.getByTestId('audit-entity-filter'), page.getByTestId('audit-search'), page.getByTestId('date-range')]) {
    await expect.poll(async () => (await loc.boundingBox())?.height ?? 0, { message: 'touch target height' }).toBeGreaterThanOrEqual(44);
  }
  await shot(page, 'm-list'); // after the measures: a full-page screenshot resizes the emulated device
  await page.getByTestId('audit-action').filter({ visible: true }).first().click();
  const drawer = page.getByTestId('audit-drawer');
  await expect(drawer).toBeVisible();
  const box = (await page.getByRole('dialog').boundingBox())!;
  expect(box.width).toBeGreaterThanOrEqual(388);
  await shot(page, 'm-drawer');
  await noSideScroll();
});
});

test('Microfinance audit log: rows the server sends half-empty (no record kind, no actor, odd before/after) do not break the page', async ({ page }) => {
  await enableMf(page);
  await login(page);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => { (window as unknown as { __FOS_MOCK_AUDIT_AWKWARD: boolean }).__FOS_MOCK_AUDIT_AWKWARD = true; });
  await page.goto('/mf/admin/audit/');
  await expect(page.getByRole('heading', { level: 1, name: A.title })).toBeVisible();
  await expect(page.getByTestId('audit-action').filter({ visible: true }).first()).toBeVisible();
  await expect(page.locator('tbody tr')).toHaveCount(25);
  // opening each awkward row's drawer works too
  await page.locator('tbody tr').first().click();
  await expect(page.getByTestId('audit-drawer')).toBeVisible();
  await page.keyboard.press('Escape');
  const text = await page.locator('main').innerText();
  expect(text).not.toMatch(/undefined|null|\[object/);
  expect(errors).toEqual([]);
});
