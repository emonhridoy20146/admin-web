import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import locBn from '../../src/features/location/i18n/bn.json' with { type: 'json' };
import inboxBn from '../../src/features/inbox/i18n/bn.json' with { type: 'json' };
import attBn from '../../src/features/attendance/i18n/bn.json' with { type: 'json' };
import settingsBn from '../../src/features/admin-settings/i18n/bn.json' with { type: 'json' };
import commonBn from '../../src/shared/i18n/common.bn.json' with { type: 'json' };
import { labelRe, login, S, submenu, unfold } from '../fixtures';

/**
 * FR-W-080 (owner request 2026-11-30: tracking must not stop silently; contract 1.58.0, field-api FR-LOC-014..018 /
 * ADR-076). The mock gives the first five active field staff of the first branch one problem each today — GPS off
 * (incident open), nothing arriving (incident open), permission denied (GPS-off incident open), battery optimisation,
 * old app — and everyone else OK; the three incidents raise inbox items. Past days have GPS-off 11:10–11:29 and
 * silent 15:00–15:25 on the attendance diagnostic day. Time is pinned to midday Dhaka (CLAUDE.md §6).
 */
const NOW = new Date('2026-11-30T12:00:00+06:00');
const TODAY = '2026-11-30';
const DIAG_NOW = new Date('2026-11-22T12:00:00+06:00');
const DIAG_DAY = '2026-11-21';
const T = locBn.tracking;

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
// the table (≥ 640 px) and the card list (below) are both in the page; only one is shown
const shown = (page: Page, sel: string) => page.locator(`main ${sel}`).filter({ visible: true });
const states = (page: Page, s: string) => shown(page, `[data-testid=tracking-state][data-status=tracking_${s}]`);

for (const width of [390, 1440]) {
  test.describe(`tracking status at ${width} px`, () => {
    test.use({ viewport: { width, height: width < 640 ? 844 : 900 } });

    test('inbox "GPS off" opens the person\'s tracking day; the board shows every state, filters, badge; axe clean', async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.clock.setFixedTime(NOW);
      await login(page);

      // the inbox item of a GPS-off incident, with its own label and a link to the person
      await page.goto('/inbox/');
      const item = page.locator('main li').filter({ hasText: inboxBn.types['tracking.gps_off'] }).filter({ hasText: ': ডিউটিতে GPS বন্ধ' }).first();
      await expect(item).toBeVisible();
      const open = item.getByRole('link', { name: inboxBn.action['tracking.gps_off'] });
      if (width < 640) expect((await open.boundingBox())!.height).toBeGreaterThanOrEqual(44);
      await open.click();
      await expect(page).toHaveURL(new RegExp(`/tracking/\\?.*userId=.+&date=${TODAY}`));
      await expect(shown(page, '[data-testid=tracking-state]').first()).toBeVisible();

      // the person's day: GPS off right now (still going on), and a closed silent stretch earlier
      const drawer = page.getByRole('dialog');
      await expect(drawer).toBeVisible();
      await expect(drawer.getByText(commonBn.status.tracking_gps_off).first()).toBeVisible();
      const gaps = drawer.getByTestId('tracking-gaps');
      await expect(gaps.getByRole('heading', { name: T.gaps.title })).toBeVisible();
      const gpsOff = gaps.locator('[data-testid=tracking-interval][data-kind=gps_off]');
      await expect(gpsOff).toHaveAttribute('data-open', 'true');
      await expect(gpsOff).toContainText(T.reason.gps_off);
      await expect(gpsOff).toContainText(T.gaps.open);
      await expect(gaps.locator('[data-testid=tracking-interval][data-kind=silent]')).toContainText(T.reason.silent);
      await expect(gaps.getByTestId('gaps-gps-off')).toBeVisible();
      await expect(drawer.getByText(T.help.gps_off)).toBeVisible();
      if (width < 640) expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      await settle(page);
      expect(await seriousAxe(page, '[role=dialog]')).toEqual([]);
      await page.keyboard.press('Escape');
      await expect(drawer).toBeHidden();
      await expect(page).not.toHaveURL(/userId=/);

      // the board: problems first, each state colour + icon + label
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(T.title);
      for (const s of ['gps_off', 'tracking_lost', 'permission_denied', 'battery_optimized', 'old_app']) await expect(states(page, s), s).toHaveCount(1);
      expect(await states(page, 'ok').count()).toBeGreaterThan(3);
      await expect(states(page, 'gps_off').locator('svg')).toHaveCount(1);
      await expect(shown(page, '[data-testid=tracking-state]').first()).toHaveAttribute('data-status', 'tracking_gps_off');
      await expect(page.getByTestId('tracking-summary')).toContainText('৩');

      // the sidebar entry counts the open incidents
      if (width >= 640) {
        const menu = page.getByRole('navigation').first();
        await unfold(menu, S.staff);
        await expect(submenu(menu, S.staff).getByRole('link', { name: labelRe(T.title) })).toHaveText(/৩/);
      }

      // filter by state: only GPS off, kept in the link
      await page.getByRole('button', { name: new RegExp(`^${commonBn.status.tracking_gps_off}`) }).click();
      await expect(page).toHaveURL(/state=gps_off/);
      await expect(shown(page, '[data-testid=tracking-state]')).toHaveCount(1);
      await expect(states(page, 'gps_off')).toHaveCount(1);

      if (width < 640) expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      await settle(page);
      expect(await seriousAxe(page)).toEqual([]);
    });

    test('attendance day: GPS off and silent minutes as columns and in the drawer; tracking settings with help; axe clean', async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.clock.setFixedTime(DIAG_NOW);
      await login(page);

      // the attendance diagnostic day (the first field staff of the first branch): GPS off 19 m, silent 25 m
      await page.goto('/inbox/');
      await page.locator('main li').filter({ hasText: inboxBn.types['attendance.selfie_upload_stuck'] }).first().getByRole('link', { name: inboxBn.action['attendance.selfie_upload_stuck'] }).click();
      await expect(page).toHaveURL(new RegExp(`/attendance/\\?.*userId=.+&date=${DIAG_DAY}`));
      const drawer = page.getByRole('dialog');
      const gaps = drawer.getByTestId('tracking-gaps');
      await gaps.scrollIntoViewIfNeeded();
      await expect(gaps.getByTestId('gaps-gps-off')).toHaveText(`${T.gaps.gpsOffTotal.split('{{')[0]}১৯ মি`);
      await expect(gaps.getByTestId('gaps-silent')).toHaveText(`${T.gaps.silentTotal.split('{{')[0]}২৫ মি`);
      await expect(gaps.locator('[data-testid=tracking-interval][data-kind=gps_off]')).toContainText('১১:১০');
      await expect(gaps.locator('[data-testid=tracking-interval][data-kind=gps_off]')).toHaveAttribute('data-open', 'false');
      await expect(gaps.getByTestId('tracking-incident').first()).toContainText(T.incident.by.gps_on);
      await settle(page);
      expect(await seriousAxe(page, '[role=dialog]')).toEqual([]);
      await page.keyboard.press('Escape');

      // the day list: the two columns (shown at 1440 px; cards below 640 px keep the status)
      if (width >= 640) {
        await expect(page.getByRole('columnheader', { name: attBn.col.gpsOff })).toBeVisible();
        await expect(page.getByRole('columnheader', { name: attBn.col.silent })).toBeVisible();
        await expect(page.getByTestId('gps-off-min').first()).toBeVisible();
      }

      await page.goto('/admin/settings/');
      for (const k of ['tracking.silentAlertMin', 'tracking.gpsOffAlertMin', 'tracking.minAppVersion'] as const) {
        const f = settingsBn.fields[k];
        await expect(page.getByText(f.label, { exact: true })).toBeVisible();
        await expect(page.getByText(f.help)).toBeVisible();
      }
      await expect(page.getByLabel(settingsBn.fields['tracking.silentAlertMin'].label)).toHaveValue('15');
      await expect(page.getByText(settingsBn.fields['tracking.requireLocationForActions'].label, { exact: true })).toBeVisible();
      await expect(page.getByText(settingsBn.fields['location.gapMin'].label, { exact: true })).toBeVisible();
      await settle(page);
      expect(await seriousAxe(page, '#set-tracking')).toEqual([]);
    });

    test('promises and prospects made without a location say so, with the reason', async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.clock.setFixedTime(NOW);
      await login(page);

      await page.goto('/prospects/');
      const badge = shown(page, '[data-testid=no-location]').first();
      await expect(badge).toBeVisible();
      await expect(badge).toHaveText(commonBn.flags.no_location);
      await expect(badge).toHaveAttribute('title', /লোকেশন নেই: /);
      await badge.click();
      const note = page.getByRole('dialog').getByTestId('no-location-note');
      await expect(note).toBeVisible();
      await expect(note).toContainText(commonBn.noLocation.help);
      await settle(page);
      expect(await seriousAxe(page, '[role=dialog]')).toEqual([]);
      await page.keyboard.press('Escape');

      await page.goto('/promises/?tab=upcoming');
      await expect(shown(page, '[data-testid=no-location]').first()).toBeVisible();
    });
  });
}

/**
 * Study 2026-12-12: the page had its own branch select that wrote the header's `?branch=`, so choosing a branch here
 * switched the whole panel. The branch is the header's switcher only.
 */
test('tracking status has no branch select of its own; the header branch scopes it', async ({ page }) => {
  await page.clock.setFixedTime(NOW);
  await login(page); // super admin: several branches
  await page.goto('/tracking/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(T.title);
  await expect(page.locator('main').getByRole('combobox', { name: T.branch })).toHaveCount(0);
  const all = page.waitForRequest((r) => new URL(r.url()).pathname.endsWith('/tracking/status'));
  await page.reload();
  expect(new URL((await all).url()).searchParams.get('branchId')).toBeNull();
});
