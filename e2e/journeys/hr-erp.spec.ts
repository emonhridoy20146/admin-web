import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import hrBn from '../../src/features/hr/i18n/bn.json' with { type: 'json' };
import staffBn from '../../src/features/staff/i18n/bn.json' with { type: 'json' };
import settingsBn from '../../src/features/admin-settings/i18n/bn.json' with { type: 'json' };
import { confirmWithReason, labelRe, login, nav, S, submenu, unfold } from '../fixtures';

/**
 * FR-W-081 (contract 1.59.1, field-api FR-HR-001..006 / ADR-077; owner request 2026-11-30): the ERP's attendance,
 * salary, advances, targets and shift rules in the staff drawer; team targets and payroll in the Staff section; ERP HR
 * data quality in Admin; everything hidden behind a short note when `erp.hrSync` is off. The mock has `erp.hrSync` on,
 * payroll up to last month, one field staff member not linked to an ERP employee and two refused attendance items.
 * Time is pinned to midday Dhaka (CLAUDE.md §6).
 */
const NOW = new Date('2026-11-30T12:00:00+06:00');

async function settle(page: Page) {
  await page.waitForLoadState('networkidle');
  await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running' || a.effect?.getComputedTiming().iterations === Infinity));
}
async function seriousAxe(page: Page, include?: string) {
  let b = new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']);
  if (include) b = b.include(include);
  const r = await b.analyze();
  return r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id} (${v.nodes.length}): ${v.nodes[0]?.target.join(' ')}`);
}
const noSideScroll = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
const shown = (page: Page, sel: string) => page.locator(`main ${sel}`).filter({ visible: true });

for (const width of [390, 1440]) {
  test.describe(`ERP HR at ${width} px`, () => {
    test.use({ viewport: { width, height: width < 640 ? 844 : 900 } });

    test('staff drawer: ERP attendance, salary, advance, target (set with confirm) and shift rules (edit); axe clean', async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.clock.setFixedTime(NOW);
      await login(page);
      // from the team targets (linked staff first) to the person's drawer
      await page.goto('/hr/targets/');
      await shown(page, 'a[href*="stab=hr-target"]').first().click();
      await expect(page).toHaveURL(/\/staff\/\?drawer=.+&stab=hr-target/);
      const drawer = page.getByRole('dialog');
      await expect(drawer).toBeVisible();
      await expect(drawer.getByTestId('hr-target')).toBeVisible();
      const tabs = drawer.getByRole('tablist', { name: staffBn.tabs.label });
      for (const k of ['attendance', 'payslip', 'advance', 'target', 'rules'] as const) await expect(tabs.getByRole('tab', { name: hrBn.tabs[k] })).toBeVisible();

      // ERP attendance: the ERP's month with badges and the summary
      await tabs.getByRole('tab', { name: hrBn.tabs.attendance }).click();
      await expect(page).toHaveURL(/stab=hr-attendance/);
      const att = drawer.getByTestId('hr-attendance');
      await expect(att.getByTestId('hr-source-badge')).toHaveText(hrBn.source.erp);
      expect(await att.getByTestId('hr-day').count()).toBeGreaterThan(20);
      await expect(att.getByTestId('hr-payable-days')).toBeVisible();
      await expect(att.getByTestId('hr-deduction-days')).toBeVisible();
      await att.getByTestId('hr-rules-help').locator('summary').click();
      await expect(att.getByText(hrBn.rules.smallLates)).toBeVisible();
      if (width < 640) expect(await noSideScroll(page)).toBe(true);
      await settle(page);
      expect(await seriousAxe(page, '[role=dialog]')).toEqual([]);

      // Salary: last month's payslip, the per-day rate = gross ÷ 30, net, paid / unpaid
      await tabs.getByRole('tab', { name: hrBn.tabs.payslip }).click();
      const slip = drawer.getByTestId('hr-payslip-item');
      await expect(drawer.getByTestId('hr-month')).toHaveText('অক্টোবর ২০২৬');
      await expect(slip.getByTestId('hr-per-day')).toContainText('÷ ৩০');
      await expect(slip.getByTestId('hr-net')).toContainText('৳');
      await expect(slip.getByTestId('hr-payslip-status')).toBeVisible();
      await expect(drawer.getByText(hrBn.payslip.readOnly)).toBeVisible();
      // this month has no payroll yet
      await drawer.getByRole('button', { name: hrBn.month.next }).click();
      await expect(drawer.getByText(hrBn.payslip.none)).toBeVisible();
      await settle(page);
      expect(await seriousAxe(page, '[role=dialog]')).toEqual([]);

      // Advance: balance and list (or none)
      await tabs.getByRole('tab', { name: hrBn.tabs.advance }).click();
      await expect(drawer.getByTestId('hr-adv-outstanding')).toBeVisible();

      // Target: set this month's totals; the confirmation names both amounts; the ERP's answer shows
      await tabs.getByRole('tab', { name: hrBn.tabs.target }).click();
      await expect(drawer.getByTestId('hr-sales')).toBeVisible();
      await drawer.getByRole('button', { name: hrBn.target.set }).click();
      const dlg = page.getByRole('dialog').filter({ hasText: hrBn.target.dialogHelp });
      await dlg.getByLabel(hrBn.target.salesTaka).fill('৫০০০০০');
      await dlg.getByLabel(hrBn.target.collectionTaka).fill('300000');
      await dlg.getByRole('button', { name: hrBn.target.review }).click();
      const confirm = dlg.getByTestId('hr-target-confirm');
      await expect(confirm).toContainText('৳৫,০০,০০০');
      await expect(confirm).toContainText('৳৩,০০,০০০');
      await settle(page);
      expect(await seriousAxe(page, '[role=dialog]')).toEqual([]);
      await confirm.click();
      await expect(dlg).toBeHidden();
      await expect(drawer.getByTestId('hr-sales')).toContainText('৳৫,০০,০০০');
      await expect(drawer.getByTestId('hr-collections')).toContainText('৳৩,০০,০০০');

      // Shift & weekly off: branch rule applies; give the person their own shift
      await tabs.getByRole('tab', { name: hrBn.tabs.rules }).click();
      const rules = drawer.getByTestId('hr-rules');
      await expect(rules.getByTestId('hr-branch-rule')).toBeVisible();
      await rules.getByRole('button', { name: hrBn.shiftRules.edit }).click();
      const form = rules.getByTestId('hr-rules-form');
      const own = form.getByRole('switch', { name: hrBn.shiftRules.ownShift });
      if ((await own.getAttribute('aria-checked')) !== 'true') await own.click();
      await form.getByLabel(hrBn.shiftRules.start).fill('09:00');
      await form.getByLabel(hrBn.shiftRules.end).fill('18:00');
      await settle(page);
      expect(await seriousAxe(page, '[role=dialog]')).toEqual([]);
      await form.getByRole('button', { name: hrBn.shiftRules.save }).click();
      await expect(rules.getByTestId('hr-rule-shift')).toHaveAttribute('data-scope', 'employee');
      await expect(rules.getByTestId('hr-rule-shift')).toContainText('০৯:০০–১৮:০০');
      if (width < 640) expect(await noSideScroll(page)).toBe(true);
    });

    test('team ERP targets (sortable) and payroll overview in the Staff section; axe clean', async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.clock.setFixedTime(NOW);
      await login(page);
      // FR-HR-012: the team targets are one request, never one per person
      const calls = { team: 0, person: 0, payroll: 0, payslips: 0 };
      page.on('request', (r) => {
        const p = new URL(r.url()).pathname;
        if (p.endsWith('/hr/performance')) calls.team += 1;
        if (/\/hr\/users\/[^/]+\/performance$/.test(p)) calls.person += 1;
        if (p.endsWith('/hr/payroll')) calls.payroll += 1;
        if (/\/users\/[^/]+\/payslips$/.test(p)) calls.payslips += 1;
      });
      if (width >= 640) {
        await nav(page, hrBn.targets.title, S.staff);
      } else {
        await page.goto('/hr/targets/');
        await expect(page.getByRole('heading', { level: 1 })).toHaveText(hrBn.targets.title);
      }
      await expect(page.getByTestId('hr-month')).toHaveText('নভেম্বর ২০২৬');
      await expect(shown(page, 'a[href*="stab=hr-target"]').first()).toBeVisible();
      // FR-HR-012: the field month sits next to the ERP's, with the share of the month gone and the ERP's "as of"
      await expect(page.getByTestId('hr-expected')).toContainText(hrBn.targets.expected.split('{{')[0]!.trim());
      await expect(page.getByTestId('hr-team-summary').getByTestId('hr-source')).toBeVisible();
      expect(calls.team).toBeGreaterThanOrEqual(1);
      expect(calls.person).toBe(0);
      // a person's per-branch split stays one tap away on this page too (the target drawer, deep-linkable)
      const href = (await shown(page, 'a[href*="stab=hr-target"]').first().getAttribute('href'))!;
      const id = new URLSearchParams(href.split('?')[1]).get('drawer')!;
      await page.goto(`/hr/targets/?drawer=${id}`);
      const targetDrawer = page.getByRole('dialog');
      await expect(targetDrawer.getByTestId('hr-target')).toBeVisible();
      await expect(targetDrawer.getByText(hrBn.target.byBranch)).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(page).not.toHaveURL(/drawer=/);
      if (width >= 640) await expect(page.getByTestId('hr-field-month').first()).toBeVisible();
      if (width >= 640) {
        await page.getByRole('button', { name: new RegExp(`^${hrBn.target.collections}`) }).click();
        await expect(page).toHaveURL(/sort=-collectionPct/);
      }
      if (width < 640) expect(await noSideScroll(page)).toBe(true);
      await settle(page);
      expect(await seriousAxe(page)).toEqual([]);

      if (width >= 640) {
        const menu = page.getByRole('navigation').first();
        await unfold(menu, S.staff);
        await submenu(menu, S.staff).getByRole('link', { name: labelRe(hrBn.payroll.title) }).click();
      } else {
        await page.goto('/hr/payroll/');
      }
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(hrBn.payroll.title);
      await expect(page.getByTestId('hr-month')).toHaveText('অক্টোবর ২০২৬');
      await expect(page.getByTestId('hr-kpi-net')).toContainText('৳');
      await expect(page.getByText(hrBn.payroll.allErp)).toBeVisible();
      await expect(shown(page, 'a[href*="stab=hr-payslip"]').first()).toBeVisible();
      // FR-HR-013: payroll is one request too, with the ERP's "as of" and the linked count
      await expect(page.getByTestId('hr-payroll-summary').getByTestId('hr-source')).toBeVisible();
      expect(calls.payroll).toBeGreaterThanOrEqual(1);
      expect(calls.payslips).toBe(0);
      // a manager's payslip opens on this page
      await shown(page, '[data-testid=hr-open-payslip]').first().click();
      await expect(page).toHaveURL(/drawer=/);
      await expect(page.getByRole('dialog')).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(page).not.toHaveURL(/drawer=/);
      if (width < 640) expect(await noSideScroll(page)).toBe(true);
      await settle(page);
      expect(await seriousAxe(page)).toEqual([]);
    });

    test('ERP HR data: unlinked staff link to the user form, refused attendance listed; with erp.hrSync off the screens say so; axe clean', async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.clock.setFixedTime(NOW);
      await login(page);
      await page.goto('/admin/hr/');
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(hrBn.dq.title);
      const fix = shown(page, `a[href*="/admin/users/?drawer=user:"]`);
      await expect(fix.first()).toHaveText(hrBn.dq.link);
      await expect(shown(page, '[data-status=rejected]').first()).toBeVisible();
      await expect(page.getByText(hrBn.dq.codes.LOCKED).filter({ visible: true }).first()).toBeVisible();
      if (width < 640) expect(await noSideScroll(page)).toBe(true);
      await settle(page);
      expect(await seriousAxe(page)).toEqual([]);

      // switch ERP HR off in the settings (the mock keeps it within the session), then the screens say so
      if (width < 640) return;
      await nav(page, settingsBn.title, S.admin);
      await page.getByRole('switch', { name: settingsBn.fields['erp.hrSync'].label }).click();
      await page.getByRole('button', { name: settingsBn.review }).click();
      await confirmWithReason(page, 'ERP-তে HR এখনো চালু হয়নি', settingsBn.saveConfirm);
      await expect(page.getByText(settingsBn.saved)).toBeVisible();
      await nav(page, hrBn.targets.title, S.staff);
      await expect(page.getByTestId('hr-off')).toContainText(hrBn.off.title);
      await nav(page, staffBn.title, S.staff);
      await shown(page, 'button').filter({ has: page.locator('span[lang]') }).first().click();
      const drawer = page.getByRole('dialog');
      await expect(drawer.getByRole('tab', { name: hrBn.tabs.attendance })).toBeVisible();
      await expect(drawer.getByRole('tab', { name: hrBn.tabs.payslip })).toHaveCount(0);
      await drawer.getByRole('tab', { name: hrBn.tabs.attendance }).click();
      await expect(drawer.getByTestId('hr-off')).toBeVisible();
      await settle(page);
      expect(await seriousAxe(page, '[role=dialog]')).toEqual([]);
    });
  });
}
