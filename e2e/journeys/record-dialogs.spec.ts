import { expect, test, type Page } from '@playwright/test';
import colBn from '../../src/features/collections/i18n/bn.json' with { type: 'json' };
import visitsBn from '../../src/features/visits/i18n/bn.json' with { type: 'json' };
import promisesBn from '../../src/features/promises/i18n/bn.json' with { type: 'json' };
import commonBn from '../../src/shared/i18n/common.bn.json' with { type: 'json' };
import { login } from '../fixtures';

const dialog = (page: Page) => page.getByRole('dialog');

async function pickCustomer(page: Page) {
  await dialog(page).getByRole('searchbox').fill('BRL01');
  await dialog(page).locator('ul button').first().click();
}

/** Money action: the first button opens a review that names the amount and the customer; the second records it. */
async function confirmCollection(page: Page, amount: string) {
  await dialog(page).getByRole('button', { name: new RegExp(`^${colBn.collect}`) }).click();
  const review = dialog(page).getByTestId('collect-review');
  await expect(review).toContainText(colBn.collectConfirm.question.split('{{')[0]!.trim() || '');
  await expect(review).toContainText(amount);
  await dialog(page).getByTestId('collect-confirm').click();
}

async function fillCollection(page: Page, amount: string, receipt: string) {
  await pickCustomer(page);
  await dialog(page).getByLabel(colBn.collectField.amount).fill(amount);
  await dialog(page).getByLabel(colBn.collectField.receipt).fill(receipt);
}

/**
 * Money action. Two payments recorded one after the other, without leaving the page, are two collections (before
 * 2026-12-12 the second went out with the first one's Idempotency-Key and the server answered with the first one
 * again). A refused payment says why in the dialog, with the request id, and a corrected retry goes through.
 */
test('collections: two payments in a row are both recorded; a refused one says why and can be corrected', async ({ page }) => {
  const keys: string[] = [];
  page.on('request', (r) => {
    if (r.method() === 'POST' && new URL(r.url()).pathname.endsWith('/collections')) keys.push(r.headers()['idempotency-key'] ?? '');
  });
  await login(page, 'manager');
  await page.goto('/collections/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(colBn.title);

  await page.getByRole('button', { name: colBn.collect }).click();
  await fillCollection(page, '500', 'E2E-0001');
  await confirmCollection(page, '৫০০');
  await expect(dialog(page)).toBeHidden();
  await expect(page.locator('tbody')).toContainText('E2E-0001');

  await page.getByRole('button', { name: colBn.collect }).click();
  await fillCollection(page, '700', 'E2E-0002');
  await confirmCollection(page, '৭০০');
  await expect(dialog(page)).toBeHidden();
  await expect(page.locator('tbody')).toContainText('E2E-0002');
  await expect(page.locator('tbody')).toContainText('E2E-0001');
  expect(keys).toHaveLength(2);
  expect(keys[0]).not.toBe(keys[1]);

  // a receipt number already used: the dialog stays open and says so (an error is never a toast, and never silence)
  await page.getByRole('button', { name: colBn.collect }).click();
  await fillCollection(page, '300', 'E2E-0002');
  await confirmCollection(page, '৩০০');
  await expect(dialog(page).getByRole('alert')).toBeVisible();
  // back to the form: what was typed is still there
  await dialog(page).getByRole('button', { name: commonBn.actions.back }).click();
  await expect(dialog(page).getByLabel(colBn.collectField.amount)).toHaveValue('300');

  // corrected: a different payment, so a new key; it is recorded and the error is gone
  await dialog(page).getByLabel(colBn.collectField.receipt).fill('E2E-0003');
  await confirmCollection(page, '৩০০');
  await expect(dialog(page)).toBeHidden();
  await expect(page.locator('tbody')).toContainText('E2E-0003');
  expect(new Set(keys).size).toBe(4);

  // the next time the dialog opens it is clean
  await page.getByRole('button', { name: colBn.collect }).click();
  await expect(dialog(page).getByRole('alert')).toHaveCount(0);
  await expect(dialog(page).getByRole('button', { name: commonBn.actions.cancel })).toBeVisible();
});

test('visits and promises: the dialogs say "Cancel" in words, a visit is recorded with its note', async ({ page }) => {
  await login(page, 'manager');
  await page.goto('/visits/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(visitsBn.title);
  await page.getByRole('button', { name: visitsBn.create }).click();
  await expect(dialog(page).getByRole('button', { name: commonBn.actions.cancel, exact: true })).toBeVisible();
  await pickCustomer(page);
  await dialog(page).getByLabel(visitsBn.field.outcome).selectOption('not_home');
  await dialog(page).getByLabel(visitsBn.field.note).fill('দোকান বন্ধ ছিল, কাল সকালে আবার যাব');
  const saved = page.waitForResponse((r) => r.request().method() === 'POST' && new URL(r.url()).pathname.endsWith('/visits'));
  await dialog(page).getByRole('button', { name: visitsBn.create, exact: true }).click();
  const savedRes = await saved;
  expect(savedRes.status()).toBe(201);
  await expect(dialog(page)).toBeHidden();
  await expect(page.getByText(visitsBn.created)).toBeVisible();
  // the note is saved with the visit (contract 1.84.0) and shown in the drawer
  // (a page load would re-seed the in-browser mock, so the new visit is opened from the list: it is the newest row)
  const visit = (await savedRes.json()) as { id: string };
  await page.locator(`tbody tr[data-row-key="${visit.id}"]`).getByRole('button').first().click();
  await expect(page.getByRole('dialog')).toContainText('দোকান বন্ধ ছিল, কাল সকালে আবার যাব');
  await page.keyboard.press('Escape');

  await page.goto('/promises/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(promisesBn.title);
  await page.getByRole('button', { name: promisesBn.create }).click();
  await expect(dialog(page).getByRole('button', { name: commonBn.actions.cancel, exact: true })).toBeVisible();
});
