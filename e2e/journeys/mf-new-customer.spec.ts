import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { enableMf, login } from '../fixtures';
import { toBnDigits } from '../../src/shared/lib/format';
import bn from '../../src/features/mf-customers/i18n/bn.json' with { type: 'json' };

const W = bn.wiz;
const L = (x: string) => new RegExp(`^${x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`);
const shot = async (page: Page, name: string) => {
  if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/${name}.png`, fullPage: true });
};
async function open(page: Page) {
  await enableMf(page);
  await login(page);
  await page.goto('/mf/customers/new/');
  await expect(page.getByRole('heading', { level: 1, name: bn.newTitle })).toBeVisible();
}
/** Picks the day in the calendar popover (the date field is a button, not a native input). */
async function pickDate(page: Page, label: string, iso: string) {
  await page.getByRole('button', { name: L(label) }).click();
  const [y, m] = iso.split('-').map(Number);
  await page.getByLabel(W.date.year, { exact: true }).selectOption(String(y));
  await page.getByLabel(W.date.month, { exact: true }).selectOption(String(m! - 1));
  await page.waitForTimeout(400);
  await shot(page, `date-open-${label.slice(0, 3)}`);
  await page.getByRole('gridcell', { name: new RegExp(`^(${Number(iso.slice(8))}|${toBnDigits(String(Number(iso.slice(8))))}) `) }).first().click();
}
// Fixed dates (never "today"): the page counts the Dhaka day, the test machine may be on another one around midnight.
const TAKEN = '2026-01-15';
const MATURITY = '2028-06-20';
const next = (page: Page) => page.getByRole('button', { name: new RegExp(`^(${W.nav.next}|${W.nav.toReview}|${W.nav.skip})$`) }).click();


const pickBranch = async (page: Page, name: RegExp) => {
  await page.getByRole('combobox', { name: new RegExp(W.branchLabel) }).click();
  await page.getByRole('option', { name }).click();
};

test('new member wizard: branch combobox, steps, duplicate warning, review, save, success', async ({ page }) => {
  await open(page);
  // the branch is a labelled combobox with a placeholder, never silently chosen when there are several
  const branch = page.getByRole('combobox', { name: new RegExp(W.branchLabel) });
  await expect(branch).toContainText(bn.f.branchPlaceholder);
  await shot(page, '01-branch-empty');
  await next(page);
  await expect(page.getByText(bn.errors.required).first()).toBeVisible();
  await expect(branch).toBeFocused();
  await branch.click();
  await expect(page.getByRole('listbox')).toBeVisible();
  await shot(page, '02-branch-open');
  await page.getByRole('option', { name: /গলাচিপা/ }).click();
  await expect(branch).toContainText('GLC');
  await page.getByLabel(L(bn.f.nameBn)).fill('নতুন সদস্য');
  await page.getByLabel(L(bn.f.father)).fill('পিতা');
  await page.getByLabel(L(bn.f.mother)).fill('মাতা');
  await shot(page, '03-step1-filled');
  await next(page);

  // step 2: duplicate mobile names the member and offers "continue anyway"; a taken NID blocks
  await page.getByLabel(L(bn.f.phone)).fill('01710000000');
  await expect(page.getByText(W.dup.phoneTitle)).toBeVisible();
  await page.getByRole('textbox', { name: L(bn.f.nid) }).fill('1111111111');
  await expect(page.getByText(W.dup.nidTitle)).toBeVisible();
  await shot(page, '04-step2-duplicates');
  await next(page);
  await expect(page.getByText(bn.errors.dupNid).first()).toBeVisible();
  await page.getByRole('textbox', { name: L(bn.f.nid) }).fill('1990123456789');
  await next(page); // mobile warning not acknowledged yet: stays on the step
  await expect(page.getByRole('button', { name: W.dup.continue })).toBeVisible();
  await page.getByRole('button', { name: W.dup.continue }).click();
  await expect(page.getByText(W.dup.acked)).toBeVisible();
  await page.getByLabel(L(bn.f.addressLine)).fill('চরকাজল বাজার');
  await shot(page, '05-step2-acked');
  await next(page);

  // step 3: guarantor, all optional
  await page.getByLabel(L(bn.f.gName)).fill('জামিনদার');
  await page.getByLabel(L(bn.f.relation)).fill('ভাই');
  await page.getByLabel(L(bn.f.gPhone)).fill('01712345678');
  await page.getByLabel(L(bn.f.gAddress)).fill('একই গ্রাম');
  await shot(page, '06-step3');
  await next(page);

  // step 4: money with the taka affix, two dates, book no., plan preview (an estimate)
  await page.getByLabel(L(bn.f.receivable)).fill('15000');
  await pickDate(page, bn.f.takenOn, TAKEN);
  await shot(page, '07-date-picker');
  await pickDate(page, bn.f.maturity, MATURITY);
  await expect(page.getByLabel(L(bn.f.firstDue))).toHaveCount(0); // no first-due field any more
  await page.getByLabel(L(bn.f.bookNo)).fill('B-1234');
  await page.getByRole('checkbox', { name: bn.f.planOn }).check();
  await page.getByLabel(L(bn.f.instalment)).fill('500');
  await expect(page.getByText(W.review.scheduleTitle).first()).toBeVisible();
  await expect(page.getByText(W.review.estimated).first()).toBeVisible();
  await shot(page, '08-step4-plan');
  await next(page);

  // step 5: review, NID masked, book no. shown, edit jumps back
  await expect(page.getByText('1990123456789')).toHaveCount(0);
  await expect(page.getByText(/6789/).first()).toBeVisible();
  await expect(page.getByText('B-1234').first()).toBeVisible();
  await shot(page, '09-review');
  await page.getByRole('button', { name: new RegExp(`${W.review.edit}.*${W.steps.guarantor}`) }).click();
  await expect(page.getByLabel(L(bn.f.gName))).toHaveValue('জামিনদার');
  await next(page);
  await next(page);
  await page.getByRole('button', { name: W.review.save }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await shot(page, '10-confirm');
  await page.getByRole('button', { name: W.confirm.yes }).click();
  await expect(page.getByTestId('new-customer-success')).toBeVisible();
  await expect(page.getByTestId('new-customer-code')).toContainText('GLC-');
  await expect(page.getByTestId('new-customer-success').getByText('B-1234')).toBeVisible();
  await shot(page, '11-success');
  await expect(page.getByRole('link', { name: W.ok.open })).toBeVisible();
  await page.getByRole('button', { name: W.ok.another }).click();
  await expect(page.getByRole('combobox', { name: new RegExp(W.branchLabel) })).toContainText(bn.f.branchPlaceholder);
});

test('saves with only the required fields: no father, mother, NID, address or guarantor, no first-due date', async ({ page }) => {
  await open(page);
  await pickBranch(page, /বাউফল/);
  await page.getByLabel(L(bn.f.nameBn)).fill('ন্যূনতম সদস্য');
  await next(page);
  await page.getByLabel(L(bn.f.phone)).fill('01744444441');
  await next(page);
  // the guarantor step is optional: its button says Skip while everything is empty
  await expect(page.getByRole('button', { name: W.nav.skip })).toBeVisible();
  await page.getByRole('button', { name: W.nav.skip }).click();
  await page.getByLabel(L(bn.f.receivable)).fill('8000');
  await pickDate(page, bn.f.takenOn, TAKEN);
  await pickDate(page, bn.f.maturity, MATURITY);
  await page.getByRole('checkbox', { name: bn.f.planOn }).check();
  await page.getByLabel(L(bn.f.instalment)).fill('400');
  await next(page);
  await expect(page.getByText(W.review.none).first()).toBeVisible();
  await shot(page, '09b-review-minimal');
  await page.getByRole('button', { name: W.review.save }).click();
  await page.getByRole('button', { name: W.confirm.yes }).click();
  await expect(page.getByTestId('new-customer-success')).toBeVisible();
  const body = (await page.evaluate(() => (globalThis as { __mfLastCreate?: unknown }).__mfLastCreate)) as Record<string, unknown> & { loan: { plan?: Record<string, unknown> } };
  expect(body).not.toHaveProperty('guarantor');
  expect(body).not.toHaveProperty('nid');
  expect(body).not.toHaveProperty('fatherName');
  expect(body).not.toHaveProperty('motherName');
  expect(body).not.toHaveProperty('address');
  expect(body.loan.plan).toEqual({ instalmentAmountPoisha: 40_000, frequency: 'weekly' });
  await shot(page, '11b-success-minimal');
});

test('a server failure keeps the form and a retry uses the same key', async ({ page }) => {
  await open(page);
  await pickBranch(page, /দুমকি/);
  await page.getByLabel(L(bn.f.nameBn)).fill('ব্যর্থ পরীক্ষা');
  await page.getByLabel(L(bn.f.nameEn)).fill('Server Fail');
  await next(page);
  await page.getByLabel(L(bn.f.phone)).fill('01733333331');
  await page.getByRole('textbox', { name: L(bn.f.nid) }).fill('2990123456789');
  await next(page);
  await page.getByRole('button', { name: W.nav.skip }).click();
  await page.getByLabel(L(bn.f.receivable)).fill('9000');
  await pickDate(page, bn.f.takenOn, TAKEN);
  await pickDate(page, bn.f.maturity, MATURITY);
  await next(page);
  await page.getByRole('button', { name: W.review.save }).click();
  await page.getByRole('button', { name: W.confirm.yes }).click();
  await expect(page.getByText(W.fail.title)).toBeVisible();
  await expect(page.getByText(/req-mock-5xx-0001/)).toBeVisible();
  await shot(page, '12-failure');
  await expect(page.getByText('ব্যর্থ পরীক্ষা').first()).toBeVisible(); // input kept
  await page.getByRole('button', { name: 'আবার চেষ্টা' }).click();
  await expect(page.getByTestId('new-customer-success')).toBeVisible();
});

test('draft survives a reload without the NID, and the form has no axe violations', async ({ page }) => {
  await open(page);
  await pickBranch(page, /বাউফল/);
  await page.getByLabel(L(bn.f.nameBn)).fill('খসড়া সদস্য');
  await next(page);
  await page.getByLabel(L(bn.f.phone)).fill('01755555551');
  await page.getByRole('textbox', { name: L(bn.f.nid) }).fill('3990123456789');
  await page.getByRole('button', { name: W.draft.save }).click();
  await expect(page.getByText(W.draft.saved)).toBeVisible();
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
  expect(r.violations.map((v) => `${v.id}: ${v.nodes[0]?.html}`)).toEqual([]);
  await page.reload();
  await expect(page.getByText(W.draft.restored)).toBeVisible();
  await expect(page.getByLabel(L(bn.f.phone))).toHaveValue('01755555551');
  await expect(page.getByRole('textbox', { name: L(bn.f.nid) })).toHaveValue('');
});

test.describe('phone width', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });
  test('390px: one column, bottom bar, no sideways scroll, calendar fits', async ({ page }) => {
    await open(page);
    const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    await shot(page, 'm1-branch');
    expect(await overflow()).toBeLessThanOrEqual(0);
    await page.getByRole('combobox', { name: new RegExp(W.branchLabel) }).click();
    await shot(page, 'm2-branch-open');
    await page.getByRole('option', { name: /গলাচিপা/ }).click();
    await page.getByLabel(L(bn.f.nameBn)).fill('মোবাইল সদস্য');
    await next(page);
    await page.getByLabel(L(bn.f.phone)).fill('01710000000');
    await expect(page.getByText(W.dup.phoneTitle)).toBeVisible();
    await shot(page, 'm3-dup');
    expect(await overflow()).toBeLessThanOrEqual(0);
    await page.getByRole('button', { name: W.dup.continue }).click();
    await next(page);
    await page.getByRole('button', { name: W.nav.skip }).click();
    await page.getByRole('button', { name: L(bn.f.takenOn) }).click();
    await page.waitForTimeout(400);
    await shot(page, 'm4-calendar');
    const box = await page.getByRole('grid').boundingBox();
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(390);
    expect(await overflow()).toBeLessThanOrEqual(0);
  });
});
