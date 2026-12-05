import { expect, test } from '@playwright/test';
import { enableMf, login } from '../fixtures';
import usersBn from '../../src/features/mf-admin/i18n/bn.json' with { type: 'json' };

/** Ashar Alo users (FR-MF-161): own shift and weekly off days, deactivated users can be seen and restored. */
test('Microfinance users: the status chips show deactivated people and restore them; a person gets an own shift and weekly off days', async ({ page }) => {
  await enableMf(page);
  await login(page);
  await page.goto('/mf/admin/users/');
  await expect(page.getByRole('heading', { level: 1, name: usersBn.users.title })).toBeVisible();
  const chips = page.getByRole('group', { name: usersBn.users.status });
  await chips.getByRole('button', { name: new RegExp(`^${usersBn.users.show.inactive}`) }).click();
  const rows = page.locator('tbody tr');
  await expect(rows).toHaveCount(1);
  await expect(rows.first().getByRole('button', { name: usersBn.users.activate })).toBeVisible();
  await chips.getByRole('button', { name: new RegExp(`^${usersBn.users.show.all}`) }).click();
  // edit a field staff member: own shift + own weekly off days
  const row = page.locator('tbody tr').filter({ hasText: 'FS-001' });
  await row.getByRole('button', { name: usersBn.common.edit }).click();
  const dlg = page.getByRole('dialog');
  await expect(dlg.getByLabel(usersBn.users.shift)).toBeVisible();
  await dlg.getByLabel(usersBn.users.offBranch).uncheck();
  await dlg.getByRole('checkbox', { name: usersBn.days.sat }).check();
  await dlg.getByRole('button', { name: usersBn.common.save }).click();
  await expect(dlg).toBeHidden();
});
