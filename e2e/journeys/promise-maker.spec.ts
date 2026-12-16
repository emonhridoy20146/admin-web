import { expect, test } from '@playwright/test';
import inboxBn from '../../src/features/inbox/i18n/bn.json' with { type: 'json' };
import actBn from '../../src/features/activity/i18n/bn.json' with { type: 'json' };
import { login } from '../fixtures';

// Owner report 2026-12-16 (contract 1.106.0): the office sees who made a promise. A broken promise in the inbox says
// who recorded it and, when someone else follows it up, who that is; an activity promise line carries the amount.
test('inbox: a broken promise names who made it and who follows it up', async ({ page }) => {
  await login(page, 'admin');
  await page.goto('/inbox/');
  const followUp = page.getByTestId('inbox-ctx-followup').first();
  await expect(followUp).toBeVisible();
  await expect(followUp).toContainText(inboxBn.ctx.followUp);
  const row = page.locator('li').filter({ has: followUp }).first();
  await expect(row.getByTestId('inbox-ctx-staff')).toContainText(inboxBn.ctx.promisedBy);
  // the maker and the follow-up person are different people
  const maker = (await row.getByTestId('inbox-ctx-staff').locator('.font-medium').textContent())!;
  const owner = (await followUp.locator('.font-medium').textContent())!;
  expect(maker).not.toBe(owner);
});

test('activity: a promise line carries the promised amount', async ({ page }) => {
  await login(page, 'admin');
  await page.goto('/activity/?type=promise');
  const amount = actBn.promisedAmount.replace('{{amount}}', '').trim();
  await expect(page.locator('main li').filter({ hasText: amount }).first()).toBeVisible();
});
