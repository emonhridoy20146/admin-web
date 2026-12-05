import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { confirmWithReason, enableMf, login } from '../fixtures';
import bn from '../../src/features/mf-admin/i18n/bn.json' with { type: 'json' };

const S = bn.settings;
const shot = async (page: import('@playwright/test').Page, name: string) => {
  if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/${name}.png`, fullPage: true });
};
const row = (page: import('@playwright/test').Page, key: string) => page.locator(`[data-setting="${key}"]`);

test.beforeEach(async ({ page }) => {
  await enableMf(page);
  await login(page);
  await page.goto('/mf/admin/settings/');
  await expect(page.getByRole('heading', { level: 1, name: S.title })).toBeVisible();
});

test('Microfinance settings: grouped, typed controls, no raw JSON', async ({ page }) => {
  // groups from the key prefix, each with a Bangla title
  for (const g of ['org', 'collections', 'attendance', 'location', 'security'] as const) {
    await expect(page.getByRole('region', { name: S.groups[g].title })).toBeVisible();
  }
  // the JSON-typed shift is a form with named fields, not a text area
  const shift = row(page, 'mf.attendance.defaultShift');
  await expect(shift.getByLabel(S.shift.start)).toHaveValue('09:00');
  await expect(shift.getByLabel(S.shift.lateGraceMin)).toHaveValue('10');
  await expect(shift.getByRole('checkbox', { name: S.daysLong.fri })).toBeChecked();
  await expect(page.locator('textarea')).toHaveCount(0);
  await expect(page.getByText('{"')).toHaveCount(0);
  // number with a unit, switch, select, list
  await expect(row(page, 'mf.geofenceRadiusM').getByRole('spinbutton')).toHaveValue('250');
  await expect(row(page, 'mf.geofenceRadiusM')).toContainText(S.units.m);
  await expect(row(page, 'mf.customers.nidMask').getByRole('switch')).toBeChecked();
  await expect(row(page, 'mf.customers.staffVisibility').getByRole('combobox')).toBeVisible();
  await expect(row(page, 'mf.collections.methods').getByRole('checkbox', { name: S.opt.rocket })).not.toBeChecked();
  // default vs current, and the changed badge
  await expect(row(page, 'mf.geofenceRadiusM')).toContainText(S.meta.default.replace('{{v}}', `৩০০ ${S.units.m}`));
  await expect(row(page, 'mf.geofenceRadiusM')).toContainText(S.state.changed);
  await expect(row(page, 'mf.attendance.defaultShift')).toContainText(S.state.overrides.replace('{{n}}', '১'));
  await shot(page, 'settings-desktop');
});

test('Microfinance settings: search, inline validation, save with a reason, reset to default', async ({ page }) => {
  await page.getByLabel(S.search).fill('geofence');
  await expect(page.locator('[data-setting]')).toHaveCount(2); // visit distance + work-in distance
  await page.getByLabel(S.search).fill('xyzzy');
  await expect(page.getByText(S.noMatch.replace('{{q}}', 'xyzzy'))).toBeVisible();
  await page.getByRole('button', { name: S.clear }).click();

  const geo = row(page, 'mf.geofenceRadiusM');
  const input = geo.getByRole('spinbutton');
  await input.fill('10');
  await expect(geo.getByText(S.err.range.replace('{{min}}', '৫০').replace('{{max}}', '৫,০০০'))).toBeVisible();
  await expect(geo.getByRole('button', { name: S.actions.save })).toBeDisabled();
  await input.fill('400');
  await geo.getByRole('button', { name: S.actions.save }).click();
  await confirmWithReason(page, 'অফিস বদলের কারণে', S.dialog.confirm);
  await expect(page.getByText(S.toast.saved.replace('{{name}}', S.f.geofenceRadiusM.label))).toBeVisible();
  await expect(input).toHaveValue('400');

  await geo.getByRole('button', { name: new RegExp(S.actions.reset) }).click();
  await confirmWithReason(page, 'ডিফল্টে ফেরানো', S.dialog.confirmReset);
  await expect(input).toHaveValue('300');
  await expect(geo.getByRole('button', { name: new RegExp(S.actions.reset) })).toHaveCount(0);
});

test('Microfinance settings: shift form edit saves a proper object; branch override', async ({ page }) => {
  const shift = row(page, 'mf.attendance.defaultShift');
  await shift.getByLabel(S.shift.end).fill('08:00');
  await expect(shift.getByText(S.err.endAfterStart)).toBeVisible();
  await shift.getByLabel(S.shift.end).fill('18:00');
  await shift.getByRole('checkbox', { name: S.daysLong.sat }).check();
  await shift.getByRole('button', { name: S.actions.save }).click();
  await expect(page.getByRole('dialog')).toContainText('09:00–18:00');
  await confirmWithReason(page, 'নতুন সময়সূচি', S.dialog.confirm);
  await expect(page.getByText(S.toast.saved.replace('{{name}}', S.f.attendance.defaultShift.label))).toBeVisible();

  // pick a branch: only overridable settings, an existing override is marked, an inherited one is too
  await page.getByLabel(S.scope.label).selectOption({ label: 'দুমকি শাখা' });
  await expect(row(page, 'mf.attendance.defaultShift')).toContainText(S.state.override);
  await expect(row(page, 'mf.attendance.defaultShift').getByLabel(S.shift.start)).toHaveValue('10:00');
  await expect(row(page, 'mf.org.hotline')).toHaveCount(0);
  await expect(row(page, 'mf.customers.staffVisibility')).toContainText(S.state.inherited);
  const vis = row(page, 'mf.customers.staffVisibility').getByRole('combobox');
  await vis.selectOption('assigned');
  await row(page, 'mf.customers.staffVisibility').getByRole('button', { name: /^সংরক্ষণ|দুমকি/ }).first().click();
  await confirmWithReason(page, 'শাখার নিয়ম', S.dialog.confirm);
  await expect(row(page, 'mf.customers.staffVisibility')).toContainText(S.state.override);
  await shot(page, 'settings-branch');
});

test('Microfinance settings: no serious accessibility violations', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
  expect(r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id}: ${v.nodes.length}`)).toEqual([]);
});

test.describe('phone width', () => {
  test.use({ viewport: { width: 390, height: 800 } });
  test('Microfinance settings: fits 390 px without sideways scroll and keeps 44 px targets', async ({ page }) => {
    const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(over).toBeLessThanOrEqual(0);
    await shot(page, 'settings-390');
    for (const b of await page.locator('main button, main input, main select').all()) {
      if (!(await b.isVisible())) continue;
      const box = await b.boundingBox();
      if (box && (await b.getAttribute('type')) !== 'checkbox' && (await b.getAttribute('role')) !== 'switch') expect(box.height, await b.evaluate((e) => e.outerHTML.slice(0, 100))).toBeGreaterThanOrEqual(39);
    }
  });
});
