import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { enableMf, login } from '../fixtures';
import bn from '../../src/features/mf-admin/i18n/bn.json' with { type: 'json' };

const P = bn.permissions;
const shot = async (page: Page, name: string) => { if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/${name}.png`, fullPage: false }); };
const serious = async (page: Page) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.waitForLoadState('networkidle');
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
  return r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id} (${v.nodes.length}): ${v.nodes[0]?.target.join(' ')}`);
};
async function open(page: Page, query = '') {
  await enableMf(page);
  await login(page);
  await page.goto(`/mf/admin/permissions/${query}`);
  await expect(page.getByRole('heading', { level: 1, name: P.title })).toBeVisible();
}

test('role matrix: grouped, labelled in Bangla, locked cells explain themselves, search and role filter work', async ({ page }) => {
  await open(page);
  const matrix = page.getByTestId('perm-matrix');
  await expect(matrix).toBeVisible();
  // groups with a readable label + description for the key
  await expect(matrix.getByTestId('perm-group-customer')).toBeVisible();
  const row = matrix.getByTestId('perm-row-mf.customer.nid.view');
  await expect(row.getByText(P.perm.customer_nid_view.label)).toBeVisible();
  await expect(row.getByText(P.perm.customer_nid_view.desc)).toBeVisible();
  // states are icon + words; "never" cell is locked and says why on hover/focus
  const placeManage = matrix.getByTestId('perm-row-mf.place.manage');
  const never = placeManage.locator('[data-state=never]');
  await expect(never).toContainText(P.state.never);
  await never.focus();
  await expect(page.getByRole('tooltip').first()).toContainText(P.neverHint.replace('{{role}}', bn.roles.mf_field_staff));
  await expect(matrix.getByTestId('perm-row-mf.rbac.manage').locator('[data-state=protected]')).toContainText(P.state.protected);
  await shot(page, 'matrix-desktop');
  // collapse a group
  const head = matrix.getByTestId('perm-group-customer');
  await head.click();
  await expect(head).toHaveAttribute('aria-expanded', 'false');
  await expect(row).toBeHidden();
  // search by English text (the UI is Bangla): finds it and opens the group
  await page.getByLabel(P.search).fill('NID');
  await expect(row).toBeVisible();
  await expect(matrix.getByTestId('perm-row-mf.loan.view')).toHaveCount(0);
  await page.getByLabel(P.search).fill('zzzz');
  await expect(page.getByText(P.noMatch)).toBeVisible();
  await page.getByLabel(P.search).fill('');
  // role filter keeps one role column
  await page.getByRole('combobox', { name: P.roleFilter }).selectOption('mf_viewer');
  await expect(matrix.getByRole('columnheader', { name: new RegExp(bn.roles.mf_viewer) })).toBeVisible();
  await expect(matrix.getByRole('columnheader', { name: new RegExp(bn.roles.mf_field_staff) })).toHaveCount(0);
});

test('one user: overrides shown with their source; stage, review the diff, reason is mandatory, save toasts, reset to default', async ({ page }) => {
  await open(page, '?tab=user&user=u-bm1');
  const exp = page.getByTestId('perm-row-mf.customer.export');
  await expect(exp).toHaveAttribute('data-changed', 'true');
  await expect(exp.getByText(P.changedFrom)).toBeVisible();
  await expect(exp.getByText(P.source.user)).toBeVisible();
  // only-changed filter
  await page.getByLabel(P.changedOnly).check();
  await expect(page.getByTestId('perm-row-mf.report.export')).toBeVisible();
  await expect(page.getByTestId('perm-row-mf.loan.view')).toHaveCount(0);
  await shot(page, 'user-changed-only');
  await page.getByLabel(P.changedOnly).uncheck();
  // protected: a branch manager keeps own view? (not self) - but never-locked rows show the reason in words
  await expect(page.getByTestId('perm-row-mf.rbac.manage').getByText(P.neverHint.replace('{{role}}', bn.roles.mf_branch_manager))).toHaveCount(0);
  // stage: allow a new key, reset another override
  const loanAdjust = page.getByTestId('perm-row-mf.loan.adjust');
  await loanAdjust.getByLabel(P.effect.allow, { exact: true }).check({ force: true });
  await exp.getByRole('button', { name: P.resetNamed.replace('{{name}}', P.perm.customer_export.label) }).click();
  await expect(page.getByRole('status').filter({ hasText: '২' })).toBeVisible();
  await shot(page, 'user-staged');
  await page.getByRole('button', { name: P.review }).click();
  const dlg = page.getByRole('dialog');
  await expect(dlg.getByTestId('perm-diff').getByText(P.perm.loan_adjust.label)).toBeVisible();
  await expect(dlg.getByRole('note')).toContainText('১'); // access grows: warning
  await shot(page, 'user-review');
  // reason is mandatory
  await dlg.getByRole('button', { name: P.confirm }).click();
  await expect(dlg).toBeVisible();
  await dlg.getByRole('textbox').fill('শাখা ব্যবস্থাপক এখন ঋণ সমন্বয় করবেন');
  await dlg.getByRole('button', { name: P.confirm }).click();
  await expect(page.getByText(/অনুমতি পরিবর্তন সংরক্ষিত/).first()).toBeVisible();
  await expect(dlg).toBeHidden();
  // server state now reflects it
  await expect(loanAdjust).toHaveAttribute('data-changed', 'true');
  await expect(exp).toHaveAttribute('data-changed', 'false');
});

test('one user: a super admin cannot lose protected permissions and your own manage access is locked', async ({ page }) => {
  await open(page, '?tab=user&user=u-sa');
  const manage = page.getByTestId('perm-row-mf.rbac.manage');
  await expect(manage.getByText(P.protectedHint.replace('{{role}}', bn.roles.mf_super_admin))).toBeVisible();
  await expect(manage.getByRole('radio')).toHaveCount(0);
  await expect(page.getByTestId('perm-row-mf.loan.adjust').getByRole('radio')).toHaveCount(3);
  await shot(page, 'user-superadmin');
});

test('one branch: pick branch and role, stage a change, save with a reason', async ({ page }) => {
  await open(page, '?tab=branch');
  await page.getByRole('combobox', { name: P.role, exact: true }).selectOption('mf_field_staff');
  await expect(page.getByText(/এই শাখায় এই ভূমিকার/)).toBeVisible();
  const row = page.getByTestId('perm-row-mf.cash.deposit.verify');
  await row.getByLabel(P.effect.allow, { exact: true }).check({ force: true });
  await page.getByRole('button', { name: P.review }).click();
  const dlg = page.getByRole('dialog');
  await dlg.getByRole('textbox').fill('জমা যাচাইয়ের জন্য এই শাখায় ব্যতিক্রম');
  await dlg.getByRole('button', { name: P.confirm }).click();
  await expect(page.getByText(/অনুমতি পরিবর্তন সংরক্ষিত/).first()).toBeVisible();
  await shot(page, 'branch');
});

test('permissions page has no serious axe violations (matrix, user, branch)', async ({ page }) => {
  await open(page);
  expect(await serious(page)).toEqual([]);
  await page.goto('/mf/admin/permissions/?tab=user&user=u-bm1');
  await expect(page.getByTestId('perm-row-mf.customer.export')).toBeVisible();
  expect(await serious(page)).toEqual([]);
  await page.goto('/mf/admin/permissions/?tab=branch');
  await expect(page.getByTestId('perm-row-mf.customer.view')).toBeVisible();
  expect(await serious(page)).toEqual([]);
});

test.describe('phone', () => {
  test.use({ viewport: { width: 390, height: 844 } });
  test('390px: per-role list instead of the matrix, editor wraps, no horizontal page scroll, 44px targets', async ({ page }) => {
    await open(page);
    await expect(page.getByTestId('perm-matrix')).toBeHidden();
    const list = page.getByTestId('perm-role-list');
    await expect(list).toBeVisible();
    await page.getByRole('combobox', { name: P.mobileRole, exact: true }).selectOption('mf_field_staff');
    await expect(list.getByText(P.perm.place_manage.label)).toBeVisible();
    await expect(list.getByText(P.neverHint.replace('{{role}}', bn.roles.mf_field_staff)).first()).toBeVisible();
    await shot(page, 'matrix-390');
    const wide = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
    expect(wide).toBe(false);
    await page.goto('/mf/admin/permissions/?tab=user&user=u-bm1');
    await expect(page.getByTestId('perm-row-mf.customer.export')).toBeVisible();
    await shot(page, 'user-390');
    expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)).toBe(false);
    const small = await page.getByTestId('perm-row-mf.customer.export').locator('input[type=radio] + span, button').evaluateAll((els) => els.filter((e) => e.getBoundingClientRect().height < 43).length);
    expect(small).toBe(0);
  });
});
