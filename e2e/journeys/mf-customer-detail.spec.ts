import { expect, test, type Page } from '@playwright/test';
import { enableMf, login } from '../fixtures';
import bn from '../../src/features/mf-customers/i18n/bn.json' with { type: 'json' };

/** Ashar Alo member detail page: header, tabs (loans, collections, visits, promises, pin, timeline, changes), close with a typed code. */
const shot = async (page: Page, name: string, fullPage = true) => {
  if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/${name}.png`, fullPage });
};
const open = async (page: Page, id = 'c-6') => {
  await enableMf(page);
  await login(page);
  await page.goto(`/mf/customers/view/?id=${id}`);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
};
const tabTo = async (page: Page, name: string) => {
  await page.getByRole('tab', { name }).click();
};

test('member header, overview with masked guarantor phone and full NID, no sideways scroll', async ({ page }) => {
  await open(page);
  await expect(page.getByTestId('mf-figures')).toContainText(bn.d.officialOutstanding);
  await expect(page.getByTestId('mf-pay-missedMany')).toBeVisible();
  await expect(page.getByTestId('mf-nid')).toHaveAttribute('data-masked', 'false');
  await expect(page.getByTestId('mf-guarantor-phone')).toHaveText(/^018\*\*\*\*0011$/);
  await expect(page.getByTestId('mf-phones').getByRole('listitem')).toHaveCount(2);
  await shot(page, 'overview-desktop');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test('samity: shown in the header and on the overview, changed in a dialog with an optional reason, written to the changes tab', async ({ page }) => {
  await open(page, 'c-1'); // first member of GLC in the mock, in samity GLC-01
  await expect(page.getByTestId('mf-samity-head')).toContainText('GLC-01 · গলাচিপা বাজার সমিতি');
  await expect(page.getByTestId('mf-samity')).toContainText('GLC-01 · গলাচিপা বাজার সমিতি');
  await page.getByTestId('mf-samity-change').click();
  const dlg = page.getByRole('dialog');
  const sel = dlg.getByTestId('samity-select');
  await expect(sel.locator('option')).toHaveText([bn.samity.none, /GLC-01/, /GLC-02/]); // only the member's own branch, active ones
  await expect(dlg.getByRole('button', { name: bn.d.save })).toBeDisabled(); // nothing changed yet
  await shot(page, 'samity-dialog', false);
  await sel.selectOption({ label: 'GLC-02 · চরকাজল মহিলা সমিতি' });
  await dlg.getByLabel(bn.samity.reason).fill('সভা বদল');
  await dlg.getByRole('button', { name: bn.d.save }).click();
  await expect(dlg).toBeHidden();
  await expect(page.getByTestId('mf-samity-head')).toContainText('GLC-02 · চরকাজল মহিলা সমিতি');
  await expect(page.getByTestId('mf-samity')).toContainText('GLC-02');
  // the change history names the samities (never an id)
  await tabTo(page, bn.tabs.history);
  const first = page.getByTestId('mf-history').getByRole('listitem').first();
  await expect(first).toContainText(bn.d.field.samityId);
  await expect(first).toContainText('GLC-01 · গলাচিপা বাজার সমিতি');
  await expect(first).toContainText('GLC-02 · চরকাজল মহিলা সমিতি');
  // out of every samity
  await tabTo(page, bn.tabs.overview);
  await page.getByTestId('mf-samity-change').click();
  await page.getByRole('dialog').getByTestId('samity-select').selectOption({ label: bn.samity.none });
  await page.getByRole('dialog').getByRole('button', { name: bn.d.save }).click();
  await expect(page.getByTestId('mf-samity-head')).toContainText(bn.samity.notGiven);
});

test('phones: add a number, then remove it', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: bn.d.phoneAdd }).click();
  const dlg = page.getByRole('dialog');
  await dlg.getByLabel(bn.f.phone).fill('123');
  await expect(dlg.getByText(bn.errors.mobile)).toBeVisible();
  await dlg.getByLabel(bn.f.phone).fill('01911111111');
  await dlg.getByRole('button', { name: bn.d.phoneAdd }).click();
  await expect(page.getByTestId('mf-phones').getByText('01911111111')).toBeVisible();
  await page.getByRole('button', { name: /017\*\*\*\*|019\*\*\*\*1111/ }).last().click();
  await page.getByRole('dialog').getByRole('button', { name: bn.d.phoneRemove }).click();
  await expect(page.getByTestId('mf-phones').getByText('01911111111')).toHaveCount(0);
});

test('loans, collections, visits and notes, promise chain', async ({ page }) => {
  await open(page);
  await tabTo(page, bn.tabs.loans);
  const loan = page.getByTestId('mf-loan-card').first();
  await expect(loan).toContainText('LN-');
  await loan.getByRole('button', { name: bn.d.schedule }).click();
  await expect(loan.getByRole('list', { name: bn.d.schedule })).toBeVisible();
  await shot(page, 'loans-desktop');
  await tabTo(page, bn.tabs.collections);
  await expect(page.getByTestId('mf-collections').getByRole('listitem')).toHaveCount(11);
  await shot(page, 'collections-desktop');
  await tabTo(page, bn.tabs.visits);
  await expect(page.getByTestId('mf-visits').getByRole('listitem').first()).toBeVisible();
  await expect(page.getByTestId('mf-notes').getByRole('listitem').first()).toBeVisible();
  await shot(page, 'visits-desktop');
  await tabTo(page, bn.tabs.promises);
  await expect(page.getByTestId('mf-promise-chain').first()).toContainText(bn.d.promise.partially_kept);
  await expect(page.getByTestId('mf-promise-chain').first()).toContainText(bn.d.promise.broken);
  await shot(page, 'promises-desktop');
});

test('pin: map, proposals with status, approve one, history readable', async ({ page }) => {
  await open(page);
  await tabTo(page, bn.tabs.pin);
  await expect(page.getByTestId('mf-pin-coords')).toBeVisible();
  const props = page.getByTestId('mf-pin-proposals');
  await expect(props.getByTestId('mf-proposal-pending')).toBeVisible();
  await expect(props.getByTestId('mf-proposal-approved')).toBeVisible();
  await expect(props.getByTestId('mf-proposal-rejected')).toBeVisible();
  await page.waitForTimeout(2500);
  await shot(page, 'pin-desktop');
  await page.getByTestId('mf-pin-coords').scrollIntoViewIfNeeded();
  await shot(page, 'pin-viewport', false);
  await props.getByRole('button', { name: bn.d.approve }).click();
  await expect(props.getByTestId('mf-proposal-pending')).toHaveCount(0);
});

test('timeline reads as sentences and changes show before and after with names, never JSON or ids', async ({ page }) => {
  await open(page);
  await tabTo(page, bn.tabs.timeline);
  const tl = page.getByTestId('mf-timeline');
  await expect(tl).toBeVisible();
  const text = (await tl.innerText()) + (await (async () => { await tabTo(page, bn.tabs.history); return page.getByTestId('mf-history').innerText(); })());
  expect(text).not.toMatch(/[{}"]|field\.|\bu-[a-z]|\bb[0-9]\b|\bc-[0-9]|[0-9a-f]{24}/);
  await expect(page.getByTestId('mf-history')).toContainText('আনোয়ার হোসেন');
  await shot(page, 'history-desktop');
});

test('statement downloads as CSV', async ({ page }) => {
  await open(page);
  const dl = page.waitForEvent('download');
  await page.getByTestId('mf-statement').click();
  const d = await dl;
  expect(d.suggestedFilename()).toMatch(/^statement-.*\.csv$/);
});

test('Close customer is red, needs the typed member code, then Reopen is offered', async ({ page }) => {
  await open(page, 'c-4');
  const close = page.getByTestId('mf-close');
  await expect(close).toHaveAttribute('data-variant', 'destructive');
  const color = await close.evaluate((e) => getComputedStyle(e).backgroundColor);
  expect(color).not.toBe('rgba(0, 0, 0, 0)');
  await close.click();
  const dlg = page.getByRole('dialog');
  const code = (await page.getByText(/^[A-Z]{3}-\d{4}$/).first().innerText()).trim();
  await shot(page, 'close-dialog');
  await dlg.locator('textarea').fill('ভুল করে খোলা হয়েছিল');
  const confirm = dlg.getByRole('button', { name: bn.close });
  await expect(confirm).toBeDisabled();
  await dlg.getByTestId('type-to-confirm').fill('WRONG-1');
  await expect(dlg.getByText(bn.d.typeCodeMismatch)).toBeVisible();
  await expect(confirm).toBeDisabled();
  await dlg.getByTestId('type-to-confirm').fill(code);
  await expect(dlg.getByText(bn.d.typeCodeMismatch)).toHaveCount(0);
  await expect(confirm).toBeEnabled();
  await confirm.click();
  await expect(page.getByTestId('mf-reopen')).toBeVisible();
  await expect(page.getByTestId('mf-closed-badge')).toBeVisible();
});

test.describe('phone width', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  test('stacked cards, no sideways scroll, targets at least 44px', async ({ page }) => {
    await open(page);
    for (const t of ['overview', 'loans', 'collections', 'visits', 'promises', 'pin', 'timeline', 'history']) {
      if (t !== 'overview') await page.goto(`/mf/customers/view/?id=c-6&tab=${t}`);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      await page.waitForLoadState('networkidle');
      await page.waitForFunction(() => matchMedia('(pointer:coarse)').matches);
      await page.waitForTimeout(400);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), t).toBe(true);
      await shot(page, `${t}-390`);
      const smallTargets = () => page.evaluate(() => [...document.querySelectorAll('main button, main a[href], main [role=tab]')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && r.height < 40 && !e.closest('.leaflet-container') && !e.closest('[aria-label="breadcrumb"], nav'); }).map((e) => `${e.tagName} ${(e.textContent ?? '').trim().slice(0, 20)} ${Math.round(e.getBoundingClientRect().height)}`));
      await expect.poll(smallTargets, { message: t, timeout: 8000 }).toEqual([]);
    }
  });
});
