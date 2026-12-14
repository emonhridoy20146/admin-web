import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import actBn from '../../src/features/activity/i18n/bn.json' with { type: 'json' };
import colBn from '../../src/features/collections/i18n/bn.json' with { type: 'json' };
import { login } from '../fixtures';

/**
 * FR-W-050 (contract 1.33.0, master FR-COL-017): the office sees who voided a collection and how (withdrawn by the
 * collector or voided by the office), that a collection was edited and what it was before, and the activity feed
 * has the new lines. Checked by test ids and labels, so the journey does not depend on the language.
 */
test('a voided collection says who and how; an edited one says what it was; the feed filters the new lines', async ({ page }) => {
  await login(page);

  await page.goto('/collections/?status=voided&from=2020-01-01&to=2099-12-31');
  await expect(page.locator('tbody tr').first()).toContainText(/[A-Z]{3}\d{2}-FS/);
  await page.locator('tbody tr').first().click();
  const voided = page.getByTestId('voided-block');
  await expect(voided).toBeVisible();
  await expect(voided).toContainText(new RegExp(`${colBn.detail.voidKind.admin}|${colBn.detail.voidKind.withdrawn}`));
  await page.keyboard.press('Escape');

  // the list marks edited collections; the drawer says who changed it and what the amount was
  await page.goto('/collections/?from=2020-01-01&to=2099-12-31');
  const edited = page.locator('tbody tr').filter({ hasText: colBn.editedBadge }).first();
  await expect(edited).toContainText(/[A-Z]{3}\d{2}-FS/);
  await edited.click();
  const block = page.getByTestId('edited-block');
  await expect(block).toBeVisible();
  await expect(block).toContainText('৳');
  await page.keyboard.press('Escape');

  await page.goto('/activity/?type=collection_edited');
  const lines = page.locator('main ol > li');
  await expect(lines.first()).toContainText(actBn.line.collection_edited);
  await expect(page.getByRole('button', { name: actBn.type.collection_withdrawn, exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: actBn.type.deposit_deleted, exact: true })).toBeVisible();

  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
  expect(r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => v.id)).toEqual([]);
});

/**
 * Owner report 2026-12-12: a voided payment must never look counted. In the list its amount is struck through with
 * "not counted"; voiding a collection takes its amount out of the total at once.
 */
test('a voided collection is struck through and leaves the total', async ({ page }) => {
  await login(page, 'manager');
  await page.goto('/collections/?status=voided&from=2020-01-01&to=2099-12-31');
  const first = page.locator('tbody tr').first();
  await expect(first.getByTestId('not-counted')).toContainText(colBn.notCounted);
  await expect(first.getByTestId('not-counted').locator('.line-through')).toBeVisible();
  // only voided rows are in view: nothing counts
  await expect(page.getByTestId('collections-total')).toHaveAttribute('data-poisha', '0');

  // void one that is still waiting for the ERP: the total drops by exactly its amount
  await page.goto('/collections/?status=received&from=2020-01-01&to=2099-12-31');
  const total = page.getByTestId('collections-total');
  await expect(page.locator('tbody tr').first()).toBeVisible();
  const before = Number(await total.getAttribute('data-poisha'));
  expect(before).toBeGreaterThan(0);
  const listed = page.waitForResponse((r) => new URL(r.url()).pathname.endsWith('/collections') && r.request().method() === 'GET');
  await page.reload();
  const row = (await (await listed).json()).items[0] as { id: string; amountPoisha: number };
  await page.locator(`tbody tr[data-row-key="${row.id}"]`).click();
  await page.getByRole('dialog').getByRole('button', { name: colBn.void }).click();
  // the reason dialog closes; the drawer stays open on the now voided collection
  const reason = page.getByRole('dialog').last();
  await reason.locator('textarea').fill('ভুল গ্রাহকের নামে রেকর্ড হয়েছিল');
  await reason.getByRole('button', { name: new RegExp(`৳.* ${colBn.voidConfirm.replace('{{amount}}', '').trim()}$`) }).click();
  await expect(page.getByTestId('voided-block')).toBeVisible();
  await expect.poll(async () => Number(await total.getAttribute('data-poisha'))).toBe(before - row.amountPoisha);
});

/**
 * Contract 1.82.0 (the owner's bug): a payment the office removed in the ERP keeps status `posted` but arrives with
 * `counted: false`, `notCountedReason: reversed_in_erp`. The panel follows `counted`: struck through with the reason,
 * the drawer says so, and the total leaves it out. The mock has one: yesterday's latest posted payment.
 */
test('a posted payment removed in the ERP is struck through with its reason and leaves the total', async ({ page }) => {
  await login(page, 'admin');
  await page.goto('/collections/?status=posted&range=yesterday');
  const reversed = page.locator('tbody tr').filter({ has: page.locator('[data-reason=reversed_in_erp]') });
  await expect(reversed).toHaveCount(1);
  await expect(reversed.getByTestId('not-counted')).toContainText(colBn.notCountedReason.reversed_in_erp);
  await expect(reversed.locator('.line-through')).toBeVisible();
  // every other posted row still counts
  await expect(page.locator('tbody [data-testid=not-counted]')).toHaveCount(1);
  await reversed.click();
  await expect(page.getByTestId('erp-reversed-block')).toContainText(colBn.detail.erpReversed);
});

/** CLAUDE.md §6, coordinator 2026-12-13: the big total never stands unlabelled over ERP and field money. */
test('the collections total says what it adds up, split into posted / on the way / stopped, each opening its list', async ({ page }) => {
  await login(page, 'admin');
  await page.goto('/collections/?range=7d');
  await expect(page.getByTestId('collections-total-label')).toContainText(colBn.totalLabel.field);
  const split = page.getByTestId('collections-total-split');
  await expect(split).toContainText(colBn.totalLabel.mixed);
  // FR-COL-018 (1.98.0): three labelled numbers that together make the total
  for (const k of ['posted', 'waiting', 'problem'] as const) await expect(split.getByTestId(`collections-stage-${k}`)).toContainText(colBn.totalLabel.stage[k]);
  const total = Number(await page.getByTestId('collections-total').getAttribute('data-poisha'));
  const parts = await Promise.all((['posted', 'waiting', 'problem'] as const).map(async (k) => Number(await split.getByTestId(`collections-stage-${k}`).getAttribute('data-poisha'))));
  expect(parts.reduce((a, b) => a + b, 0)).toBe(total);
  const posted = parts[0]!;
  await split.getByTestId('collections-stage-posted').click();
  // 1.103.0 `stage`: exactly the rows the figure counts (posted and resolved-as-posted)
  await expect(page).toHaveURL(/stage=posted/);
  await expect(page.getByTestId('collections-total-label')).toContainText(colBn.totalLabel.inErp);
  await expect(page.getByTestId('collections-total-split')).toHaveCount(0);
  await expect(page.getByTestId('collections-total')).toHaveAttribute('data-poisha', String(posted));
});
