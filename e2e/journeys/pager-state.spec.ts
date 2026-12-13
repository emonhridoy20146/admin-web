import { expect, test } from '@playwright/test';
import shellBn from '../../src/features/shell/i18n/bn.json' with { type: 'json' };
import visitsBn from '../../src/features/visits/i18n/bn.json' with { type: 'json' };
import commonBn from '../../src/shared/i18n/common.bn.json' with { type: 'json' };
import { login } from '../fixtures';

/**
 * Study 2026-12-12: after a branch switch the cursor pager still said "Page 2" and Previous replayed the old
 * branch's cursors; Customers kept `?page=` and could show an empty page. A reload on a cursor page said "Page 1".
 */
test('a branch switch starts the list over; a reloaded cursor page is "a later page" with a way back', async ({ page }) => {
  await login(page, 'admin');
  await page.goto('/visits/?range=30d');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(visitsBn.title);
  const label = page.getByTestId('pager-range');
  await page.getByRole('button', { name: commonBn.table.next }).click();
  await expect(page).toHaveURL(/cursor=/);
  await expect(label).toContainText(commonBn.table.page.replace('{{n}}', '২'));

  // reload on that page: it cannot know its number; Previous goes back to the start
  await page.reload();
  await expect(label).toContainText(commonBn.table.pageLater);
  await page.getByRole('button', { name: commonBn.table.prev }).click();
  await expect(page).not.toHaveURL(/cursor=/);
  await expect(label).toContainText(commonBn.table.page.replace('{{n}}', '১'));

  // page 2 again, then switch the header branch: back to page 1, no Previous
  await page.getByRole('button', { name: commonBn.table.next }).click();
  await expect(page).toHaveURL(/cursor=/);
  await page.getByRole('button', { name: new RegExp(`^${shellBn.branch}:`) }).click();
  await page.getByRole('menuitem').nth(1).click();
  await expect(page).not.toHaveURL(/cursor=/);
  await expect(label).toContainText(commonBn.table.page.replace('{{n}}', '১'));
  await expect(page.getByRole('button', { name: commonBn.table.prev })).toBeDisabled();

  // customers: the numbered page goes too
  await page.goto('/customers/?page=3');
  // the shell puts the branch chosen above back into the link first; switch only after that, or its write can land last
  await expect(page).toHaveURL(/(?=.*[?&]page=3)(?=.*[?&]branch=)/);
  await page.getByRole('button', { name: new RegExp(`^${shellBn.branch}:`) }).click();
  await page.getByRole('menuitem').nth(1).click();
  await expect(page).not.toHaveURL(/[?&]page=/);
});
