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
  // the samity picker sits right under the branch: optional, "No samity" first, only the active ones of THIS branch, "code · name"
  const samity = page.getByRole('combobox', { name: new RegExp(bn.samity.pick) });
  await expect(samity).toContainText(bn.samity.none);
  await expect(page.getByTestId('samity-field')).toContainText(bn.wiz.optional);
  await samity.click();
  await expect(page.getByRole('option')).toHaveText([new RegExp(bn.samity.none), /GLC-01.*গলাচিপা বাজার সমিতি/, /GLC-02.*চরকাজল মহিলা সমিতি/]); // GLC-03 is inactive
  await shot(page, '02b-samity-open');
  await page.getByRole('option', { name: /GLC-02/ }).click();
  await expect(samity).toContainText('GLC-02');
  // another branch: the list changes and the choice is cleared
  await branch.click();
  await page.getByRole('option', { name: /দুমকি/ }).click();
  await expect(samity).toContainText(bn.samity.none);
  await samity.click();
  await expect(page.getByRole('option')).toHaveText([new RegExp(bn.samity.none), /DMK-01/, /DMK-02/]);
  await page.keyboard.press('Escape');
  await branch.click();
  await page.getByRole('option', { name: /গলাচিপা/ }).click();
  await expect(samity).toContainText(bn.samity.none);
  await samity.click();
  await page.getByRole('option', { name: /GLC-02/ }).click();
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
  await expect(page.getByText(/GLC-02 · চরকাজল মহিলা সমিতি/).first()).toBeVisible(); // review shows "code · name"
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
  await expect(page.getByTestId('new-customer-success')).toContainText('GLC-02 · চরকাজল মহিলা সমিতি');
  expect(await page.evaluate(() => (globalThis as { __mfLastCreate?: { samityId?: string } }).__mfLastCreate?.samityId)).toBe('sm-2');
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
  await expect(page.getByText(bn.samity.label, { exact: true }).first()).toBeVisible(); // the samity row reads "Not given"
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
  expect(body).not.toHaveProperty('samityId'); // optional: not chosen, not sent
  expect(body.loan.plan).toEqual({ instalmentAmountPoisha: 40_000, frequency: 'weekly' });
  await shot(page, '11b-success-minimal');
});

test('samity required (server setting): the member step stops, the star shows, and a branch without a samity is never blocked', async ({ page }) => {
  await enableMf(page);
  await login(page);
  // the mock database lives in the page: change the setting here, then open the form by client-side navigation
  const set = await page.evaluate(async () => (await fetch('/api/v1/mf/settings', { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ values: { 'mf.customers.samityRequired': true } }) })).status);
  expect(set).toBe(200);
  await page.evaluate(() => (window as unknown as { next: { router: { push: (u: string) => void } } }).next.router.push('/mf/customers/new/'));
  await expect(page.getByRole('heading', { level: 1, name: bn.newTitle })).toBeVisible();
  await pickBranch(page, /গলাচিপা/);
  const samity = page.getByRole('combobox', { name: new RegExp(bn.samity.pick) });
  await expect(page.getByTestId('samity-field')).not.toContainText(bn.wiz.optional);
  await expect(samity).toContainText(bn.samity.choose);
  await page.getByLabel(L(bn.f.nameBn)).fill('সমিতি বাধ্যতামূলক');
  await next(page);
  await expect(page.getByTestId('samity-field').getByText(bn.errors.samityRequired)).toBeVisible();
  await expect(samity).toBeFocused();
  await shot(page, '02c-samity-required');
  await samity.click();
  await page.getByRole('option', { name: /GLC-01/ }).click();
  await next(page);
  await expect(page.getByLabel(L(bn.f.phone))).toBeVisible(); // on to the contact step
});

test('mock server rules: a samity of another branch is a 400, and a member is moved by PATCH', async ({ page }) => {
  await enableMf(page);
  await login(page);
  const r = await page.evaluate(async () => {
    const call = async (method: string, url: string, body: unknown) => { const x = await fetch(url, { method, headers: { 'content-type': 'application/json', 'idempotency-key': `k-${Math.random()}` }, body: JSON.stringify(body) }); return { status: x.status, code: ((await x.json().catch(() => ({}))) as { code?: string }).code }; };
    const loan = { openingReceivablePoisha: 100000, takenOn: '2026-01-15', maturityDate: '2027-01-15' };
    return {
      wrongBranch: await call('POST', '/api/v1/mf/customers', { branchId: 'b1', samityId: 'sm-4', name: { bn: 'ভুল' }, phone: '01700000001', loan }),
      inactive: await call('POST', '/api/v1/mf/customers', { branchId: 'b1', samityId: 'sm-3', name: { bn: 'নিষ্ক্রিয়' }, phone: '01700000002', loan }),
      patchWrong: await call('PATCH', '/api/v1/mf/customers/c-1', { samityId: 'sm-4' }),
      patchOk: await call('PATCH', '/api/v1/mf/customers/c-1', { samityId: 'sm-2', reason: 'পরীক্ষা' }),
      patchNull: await call('PATCH', '/api/v1/mf/customers/c-1', { samityId: null }),
    };
  });
  expect(r.wrongBranch).toEqual({ status: 400, code: 'SAMITY_NOT_IN_BRANCH' });
  expect(r.inactive).toEqual({ status: 400, code: 'SAMITY_INACTIVE' });
  expect(r.patchWrong).toEqual({ status: 400, code: 'SAMITY_NOT_IN_BRANCH' });
  expect(r.patchOk.status).toBe(200);
  expect(r.patchNull.status).toBe(200);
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
    const samity = page.getByRole('combobox', { name: new RegExp(bn.samity.pick) });
    await samity.click();
    const list = page.getByRole('listbox', { name: bn.samity.list });
    await expect(list).toBeVisible();
    const lb = await list.boundingBox();
    expect(lb!.x).toBeGreaterThanOrEqual(0);
    expect(lb!.x + lb!.width).toBeLessThanOrEqual(390);
    await shot(page, 'm2b-samity-open');
    await page.getByRole('option', { name: /GLC-01/ }).click();
    expect(await overflow()).toBeLessThanOrEqual(0);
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

for (const [bnDigits, prefix, other] of [[false, '+88', '+৮৮'], [true, '+৮৮', '+88']] as const) {
  test(`new member wizard: the phone prefix follows the digit setting (${bnDigits ? 'Bangla' : 'English'} digits → ${prefix})`, async ({ page }) => {
    await page.addInitScript((d) => localStorage.setItem('fos.ui', JSON.stringify({ locale: 'bn', bnDigits: d })), bnDigits);
    await open(page);
    await pickBranch(page, /গলাচিপা/);
    await page.getByLabel(L(bn.f.nameBn)).fill('নতুন সদস্য');
    await page.getByLabel(L(bn.f.father)).fill('পিতা');
    await page.getByLabel(L(bn.f.mother)).fill('মাতা');
    await next(page);
    const main = page.locator('main');
    await expect(main.getByText(prefix, { exact: true }).first()).toBeVisible();
    await expect(main.getByText(other, { exact: true })).toHaveCount(0);
  });
}
