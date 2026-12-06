import { expect, test } from '@playwright/test';
import { enableMf, login } from '../fixtures';
import bn from '../../src/features/mf-samities/i18n/bn.json' with { type: 'json' };
import usersBn from '../../src/features/mf-admin/i18n/bn.json' with { type: 'json' };

/** Ashar Alo samities (clusters under a branch): list, create, duplicate code, edit, deactivate, branch filter, staff access. */
const rowOf = (page: import('@playwright/test').Page, code: string) => page.locator('tbody tr').filter({ hasText: code });

test('Microfinance samities: create, duplicate code, edit, deactivate and reactivate, branch filter', async ({ page }) => {
  await enableMf(page);
  await login(page);
  await page.goto('/mf/samities/');
  await expect(page.getByRole('heading', { level: 1, name: bn.title })).toBeVisible();
  await expect(page.locator('tbody tr')).toHaveCount(8);

  // branch filter: "Select branch" narrows to one branch
  await page.getByLabel(bn.branchFilter).selectOption({ label: 'DMK · দুমকি শাখা' });
  await expect(page.locator('tbody tr')).toHaveCount(2);
  await page.getByLabel(bn.branchFilter).selectOption({ label: bn.allBranches });
  await expect(page.locator('tbody tr')).toHaveCount(8);

  // status chips carry counts
  const chips = page.getByRole('group', { name: bn.statusGroup });
  await chips.getByRole('button', { name: new RegExp(`^${bn.show.inactive}`) }).click();
  await expect(page.locator('tbody tr')).toHaveCount(2);
  await chips.getByRole('button', { name: new RegExp(`^${bn.show.all}`) }).click();

  // search by code
  await page.getByRole('searchbox', { name: bn.search }).fill('bfl-02');
  await expect(page.locator('tbody tr')).toHaveCount(1);
  await page.getByRole('searchbox', { name: bn.search }).fill('');

  // create: the code is upper-cased, a duplicate is explained inline and the dialog stays open
  await page.getByRole('button', { name: bn.new }).first().click();
  const dlg = page.getByRole('dialog');
  await dlg.getByRole('button', { name: bn.dialog.create }).click();
  await expect(dlg.getByText(bn.dialog.branchRequired)).toBeVisible();
  await expect(dlg.getByText(bn.dialog.codeRequired)).toBeVisible();
  await expect(dlg.getByText(bn.dialog.nameBnRequired)).toBeVisible();
  await dlg.getByLabel(bn.dialog.branch).selectOption({ label: 'GLC · গলাচিপা শাখা' });
  await dlg.getByLabel(bn.dialog.code).fill('glc-01');
  await expect(dlg.getByLabel(bn.dialog.code)).toHaveValue('GLC-01');
  await dlg.getByLabel(bn.dialog.nameBn).fill('নতুন বাজার সমিতি');
  await dlg.getByRole('button', { name: bn.dialog.create }).click();
  await expect(dlg.getByText(bn.dialog.codeTaken)).toBeVisible();
  await dlg.getByLabel(bn.dialog.code).fill('GLC-09');
  await expect(dlg.getByText(bn.dialog.codeTaken)).toBeHidden();
  await dlg.getByRole('button', { name: bn.dialog.create }).click();
  await expect(dlg).toBeHidden();
  await expect(rowOf(page, 'GLC-09')).toContainText('নতুন বাজার সমিতি');
  await expect(page.locator('tbody tr')).toHaveCount(9);

  // edit: code and branch are read only
  await rowOf(page, 'GLC-09').getByRole('button', { name: /GLC-09/ }).click();
  await page.getByRole('menuitem', { name: bn.edit }).click();
  await expect(dlg.getByLabel(bn.dialog.code)).toBeDisabled();
  await expect(dlg.getByLabel(bn.dialog.branch)).toBeDisabled();
  await dlg.getByLabel(bn.dialog.nameBn).fill('বাজার পূর্ব সমিতি');
  await dlg.getByRole('button', { name: bn.dialog.save }).click();
  await expect(dlg).toBeHidden();
  await expect(rowOf(page, 'GLC-09')).toContainText('বাজার পূর্ব সমিতি');

  // deactivate with a confirmation, then activate again
  await rowOf(page, 'GLC-09').getByRole('button', { name: /GLC-09/ }).click();
  await page.getByRole('menuitem', { name: bn.deactivate }).click();
  await expect(dlg.getByText(/নতুন সদস্য ঢোকানো যাবে না/)).toBeVisible();
  await dlg.getByRole('button', { name: bn.deactivate }).click();
  await expect(dlg).toBeHidden();
  await expect(rowOf(page, 'GLC-09')).toContainText(bn.status.inactive);
  await rowOf(page, 'GLC-09').getByRole('button', { name: /GLC-09/ }).click();
  await page.getByRole('menuitem', { name: bn.activate }).click();
  await dlg.getByRole('button', { name: bn.activate }).click();
  await expect(rowOf(page, 'GLC-09')).toContainText(bn.status.active);
});

test('Microfinance samities: a search with no hit says so instead of showing a blank table', async ({ page }) => {
  await enableMf(page);
  await login(page);
  await page.goto('/mf/samities/');
  await page.getByRole('searchbox', { name: bn.search }).fill('zzzz');
  await expect(page.getByText(bn.empty.noMatchTitle)).toBeVisible();
});

test('Microfinance staff: samities are picked per selected branch and cleared when the branch goes', async ({ page }) => {
  await enableMf(page);
  await login(page);
  await page.goto('/mf/admin/users/');
  await page.getByRole('button', { name: usersBn.users.new }).click();
  const dlg = page.getByRole('dialog');
  await expect(dlg.getByText(usersBn.users.samityPickBranch)).toBeVisible();
  await expect(dlg.getByText(usersBn.users.samityHelp)).toBeVisible();
  await dlg.getByLabel(usersBn.users.name).fill('পরীক্ষা কর্মী');
  await dlg.getByLabel(usersBn.users.phone).fill('01700000999');
  await dlg.getByLabel(usersBn.users.employeeCode).fill('FS-099');
  await dlg.getByRole('checkbox', { name: /^GLC · / }).check();
  await dlg.getByRole('checkbox', { name: /^DMK · / }).check();
  const access = dlg.getByRole('group', { name: new RegExp(usersBn.users.samityAccess.replace(/[()]/g, '\\$&')) });
  await expect(access.getByRole('group', { name: /GLC/ })).toBeVisible();
  await expect(access.getByRole('group', { name: /DMK/ })).toBeVisible();
  await expect(access.getByText(usersBn.users.allSamities, { exact: true })).toBeVisible();
  await access.getByRole('checkbox', { name: /GLC-01/ }).check();
  await access.getByRole('checkbox', { name: /DMK-01/ }).check();
  await expect(access.getByText(usersBn.users.samityChosen.replace('{{n}}', '২'))).toBeVisible();
  // removing the branch removes its samities
  await dlg.getByRole('checkbox', { name: /^DMK · / }).uncheck();
  await expect(access.getByRole('group', { name: /DMK/ })).toHaveCount(0);
  await expect(access.getByText(usersBn.users.samityChosen.replace('{{n}}', '১'))).toBeVisible();
  await dlg.getByRole('button', { name: usersBn.common.save }).click();
  await expect(page.getByTestId('mf-temp-password')).toBeVisible();
  await page.getByRole('button', { name: usersBn.common.done }).click();
  const row = page.locator('tbody tr').filter({ hasText: 'FS-099' });
  await expect(row).toContainText('GLC-01');
  await expect(row).not.toContainText('DMK-01');
  // a person without a limit shows "All samities"
  await expect(page.locator('tbody tr').filter({ hasText: 'AM-001' })).toContainText(usersBn.users.allSamities);
});

test.describe('390 px', () => {
  test.use({ viewport: { width: 390, height: 844 } });
  test('samities are cards and the dialog fits', async ({ page }) => {
    await enableMf(page);
    await login(page);
    await page.goto('/mf/samities/');
    await expect(page.getByRole('heading', { level: 1, name: bn.title })).toBeVisible();
    const card = page.locator('main ul li').filter({ hasText: 'GLC-01' });
    await expect(card).toHaveCount(1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await card.getByRole('button', { name: /GLC-01/ }).click();
    await page.getByRole('menuitem', { name: bn.edit }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });
});
