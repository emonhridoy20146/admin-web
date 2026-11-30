import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import attBn from '../../src/features/attendance/i18n/bn.json' with { type: 'json' };
import inboxBn from '../../src/features/inbox/i18n/bn.json' with { type: 'json' };
import settingsBn from '../../src/features/admin-settings/i18n/bn.json' with { type: 'json' };
import { login } from '../fixtures';

/**
 * FR-W-079 (owner request 2026-11-30: "an employee's attendance has no location/photo — why? is it a bug?"; contract
 * 1.57.0, field-api FR-ATT-016 / ADR-075). The mock gives the first field staff member of the first branch one day
 * (the last working day before today) with every reason: work start with location off, sent 4 h 28 m late, photo
 * stuck on the phone, from app 1.0.1 (minimum 1.0.2); break with location permission denied; back to work from an
 * app that sent no reason and no photo; the system closed the day. Their phone reports trouble. Time is pinned to
 * midday Dhaka (CLAUDE.md §6): the day is Saturday 2026-11-21.
 */
const NOW = new Date('2026-11-22T12:00:00+06:00');
const DAY = '2026-11-21';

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
const before = (s: string) => s.split('{{')[0]!.trim();

for (const width of [390, 1440]) {
  test.describe(`attendance diagnostics at ${width} px`, () => {
    test.use({ viewport: { width, height: width < 640 ? 844 : 900 } });

    test('inbox "photo upload stuck" opens the day; each record says why it has no location or photo; phone status; axe clean', async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.clock.setFixedTime(NOW);
      await login(page);

      // the inbox item of the stuck photo, with its own label and action
      await page.goto('/inbox/');
      const item = page.locator('main li').filter({ hasText: inboxBn.types['attendance.selfie_upload_stuck'] }).first();
      await expect(item).toBeVisible();
      const open = item.getByRole('link', { name: inboxBn.action['attendance.selfie_upload_stuck'] });
      await expect(open).toBeVisible();
      if (width < 640) expect((await open.boundingBox())!.height).toBeGreaterThanOrEqual(44);
      await open.click();
      await expect(page).toHaveURL(new RegExp(`/attendance/\\?.*userId=.+&date=${DAY}`));

      const drawer = page.getByRole('dialog');
      await expect(drawer).toBeVisible();
      const row = (type: string) => drawer.locator(`[data-testid=attendance-event][data-event=${type}]`);
      await expect(row('work_in')).toBeVisible();

      // work start: location off, photo still on the phone and stuck, reached the server 4 h 28 m later, old app
      const wi = row('work_in');
      await expect(wi.getByTestId('event-source')).toHaveText(attBn.diag.source.app);
      await expect(wi.getByTestId('geo-reason')).toHaveText(attBn.diag.geo.location_off);
      await expect(wi.getByTestId('geo-reason').locator('svg')).toHaveCount(1);
      await expect(wi.getByTestId('photo-slot')).toHaveAttribute('data-state', 'pending_on_phone');
      await expect(wi.getByTestId('photo-slot')).toContainText(attBn.diag.slot.stuck);
      await expect(wi.getByTestId('selfie-state')).toContainText(before(attBn.diag.photo.pendingSince));
      await expect(wi.getByTestId('upload-stuck')).toHaveText(attBn.diag.photo.stuck);
      await expect(wi.getByTestId('arrival-delay')).toContainText('অফলাইন ৪ ঘ ২৮ মি');
      await expect(wi.getByTestId('app-version')).toContainText('1.0.1');
      await expect(wi.getByTestId('old-app')).toContainText(before(attBn.diag.oldApp));

      // break: location permission denied; back to work: no reason (old app), no photo taken
      await expect(row('break_start').getByTestId('geo-reason')).toHaveText(attBn.diag.geo.permission_denied);
      await expect(row('break_end').getByTestId('geo-reason')).toHaveText(attBn.diag.geo.not_reported);
      await expect(row('break_end').getByTestId('selfie-state')).toHaveText(attBn.diag.photo.missing);

      // the system closed the day: said so, and no reason lines (no photo or location by design)
      const wo = row('work_out');
      await expect(wo.getByTestId('event-source')).toHaveText(attBn.diag.source.system);
      await expect(wo).toContainText(attBn.diag.systemWhy);
      await expect(wo.getByTestId('geo-reason')).toHaveCount(0);
      await expect(wo.getByTestId('photo-slot')).toContainText(attBn.diag.slot.notNeeded);

      // the phone, as it last reported
      const health = drawer.getByTestId('device-health');
      await health.scrollIntoViewIfNeeded();
      await expect(health.getByRole('heading', { name: attBn.health.title })).toBeVisible();
      await expect(health.getByTestId('device-health-overall')).toHaveText(attBn.health.overall.danger);
      for (const [key, tone] of [['appVersion', 'danger'], ['lastSync', 'warn'], ['outbox', 'warn'], ['mediaPending', 'warn'], ['mediaFailed', 'danger'], ['locationPermission', 'danger'], ['gps', 'danger'], ['battery', 'warn']] as const) {
        await expect(health.getByTestId(`health-${key}`), key).toHaveAttribute('data-tone', tone);
      }
      await expect(health.getByTestId('health-locationPermission')).toContainText(attBn.health.value.locationPermission.denied);
      await expect(health.getByTestId('health-locationPermission')).toContainText(attBn.health.hint.locationPermission.denied);
      await expect(health.getByTestId('health-gps')).toContainText(attBn.health.hint.gps.off);

      // no sideways scroll at 390 px
      if (width < 640) expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      await settle(page);
      expect(await seriousAxe(page, '[role=dialog]')).toEqual([]);

      // closing the drawer drops the inbox's userId from the link
      await page.keyboard.press('Escape');
      await expect(drawer).toBeHidden();
      await expect(page).not.toHaveURL(/userId=/);
    });

    test('phone status on the staff drawer; settings shows the stuck-photo alert hours with help; axe clean', async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.clock.setFixedTime(NOW);
      await login(page);

      await page.goto('/staff/');
      // the staff name is the button that opens the drawer (table cell at ≥ 640 px, card title below)
      const open = (width < 640 ? page.locator('main ul.sm\\:hidden > li').first().getByRole('button').first() : page.locator('main tbody tr td button').first());
      await expect(open).toBeVisible();
      await open.click();
      const drawer = page.getByRole('dialog');
      const health = drawer.getByTestId('device-health');
      await health.scrollIntoViewIfNeeded();
      await expect(health.getByRole('heading', { name: attBn.health.title })).toBeVisible();
      await expect(health.getByTestId('health-appVersion')).toBeVisible();
      await expect(health.getByTestId('health-gps')).toBeVisible();
      await settle(page);
      expect(await seriousAxe(page, '[role=dialog]')).toEqual([]);
      await page.keyboard.press('Escape');

      await page.goto('/admin/settings/');
      const f = settingsBn.fields['attendance.selfiePendingAlertHours'];
      await expect(page.getByText(f.label, { exact: true })).toBeVisible();
      await expect(page.getByText(f.help)).toBeVisible();
      await expect(page.getByLabel(f.label)).toHaveValue('6');
      await settle(page);
      expect(await seriousAxe(page, '#set-attendance')).toEqual([]);
    });
  });
}
