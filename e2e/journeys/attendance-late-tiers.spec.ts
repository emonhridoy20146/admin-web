import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator, type Page } from '@playwright/test';
import commonBn from '../../src/shared/i18n/common.bn.json' with { type: 'json' };
import attBn from '../../src/features/attendance/i18n/bn.json' with { type: 'json' };
import settingsBn from '../../src/features/admin-settings/i18n/bn.json' with { type: 'json' };
import { login } from '../fixtures';

/**
 * FR-W-076 (owner request 2026-11-30; contract 1.55.0, field-api FR-ATT-015 / ADR-073): small and big late.
 * Grace 15 min is not late; late beyond the grace and under 2 h from the shift start is a small late (every 3 in a
 * month = 1 absent day); 2 h or more is a big late, that day is half duty (0.5 day, 2 = 1 absent day). Monthly reset.
 * The mock makes about one late day in four a big late (120–169 min). Time is pinned to midday Dhaka (CLAUDE.md §6).
 */
const NOW = new Date('2026-11-22T12:00:00+06:00');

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
/** The day list rows: the table at ≥ 640 px, the card list below. */
const rowsOf = (page: Page, width: number): Locator => (width < 640 ? page.locator('main ul.sm\\:hidden > li') : page.locator('main table tbody tr'));
const iso = (d: Date) => d.toISOString().slice(0, 10);
const bnNum = (t: string) => Number(t.replace(/[০-৯]/g, (c) => String('০১২৩৪৫৬৭৮৯'.indexOf(c))).replace(/[^\d]/g, '') || '0');

/** Waits for the day's data (the first KPI reads "n / m" once staff and days are in) and returns the rows shown. */
async function loadedRows(page: Page, width: number): Promise<number> {
  await expect(page.locator('main dl dd').first()).toContainText('/');
  await settle(page);
  // the filter's own count (shown when > 0) is the number of rows the list must show
  const pressed = page.getByRole('group', { name: attBn.filter.label }).locator('button[aria-pressed=true]');
  const label = (await pressed.textContent()) ?? '';
  const filtered = !label.startsWith(attBn.filter.all);
  const n = filtered ? bnNum(label.replace(/^[^০-৯]*/, '')) : await rowsOf(page, width).count();
  await expect(rowsOf(page, width)).toHaveCount(n);
  return n;
}

/** The first past day (from yesterday back) on which the given filter has rows. */
async function dayWith(page: Page, width: number, filter: 'big_late' | 'half_day' | 'late'): Promise<string> {
  for (let back = 1; back <= 20; back++) {
    const date = iso(new Date(Date.parse('2026-11-22T00:00:00Z') - back * 86_400_000));
    await page.goto(`/attendance/?date=${date}&filter=${filter}`);
    if ((await loadedRows(page, width)) > 0) return date;
  }
  throw new Error(`no day with ${filter} in the mock`);
}

for (const width of [390, 1440]) {
  test.describe(`attendance late tiers at ${width} px`, () => {
    test.use({ viewport: { width, height: width < 640 ? 844 : 900 } });

    test('day list: late minutes with a small / big badge, "Half duty" on big late days, filters; axe clean', async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.clock.setFixedTime(NOW);
      await login(page);

      // big late days: minutes + "বড় দেরি" (colour + icon + label) and the "হাফ ডিউটি" badge
      await dayWith(page, width, 'big_late');
      const rows = rowsOf(page, width);
      const first = rows.first();
      const kind = first.getByTestId('late-kind');
      await expect(kind).toHaveAttribute('data-status', 'late_big');
      await expect(kind).toHaveText(commonBn.status.late_big);
      await expect(kind.locator('svg')).toHaveCount(1);
      const half = first.getByTestId('half-day');
      await expect(half).toHaveText(commonBn.status.half_day);
      await expect(half.locator('svg')).toHaveCount(1);
      // the minutes are shown next to the badge ("২ ঘ ৫ মি" and the like): at least two hours
      await expect(first).toContainText(/[০-৯]/);
      await expect(page.getByRole('group', { name: attBn.filter.label }).getByRole('button', { name: new RegExp(`^${attBn.filter.big_late}`), pressed: true })).toBeVisible();
      // the KPIs count the whole day whatever the filter ("came to work n / all staff")
      const worked = await page.locator('main dl dd').first().textContent();
      await settle(page);
      expect(await seriousAxe(page)).toEqual([]);

      // every late day: small lates have the small badge and no half duty badge
      await page.getByRole('group', { name: attBn.filter.label }).getByRole('button', { name: new RegExp(`^${attBn.filter.late}`) }).click();
      await expect(page).toHaveURL(/filter=late/);
      await loadedRows(page, width);
      const kinds = await rows.getByTestId('late-kind').evaluateAll((els) => els.map((e) => e.getAttribute('data-status')));
      expect(kinds.length).toBe(await rows.count());
      expect(kinds.every((k) => k === 'late_small' || k === 'late_big')).toBe(true);
      const smallRow = rows.filter({ has: page.locator('[data-status=late_small]') }).first();
      if (await smallRow.count()) {
        await expect(smallRow.getByTestId('late-kind')).toHaveText(commonBn.status.late_small);
        await expect(smallRow.getByTestId('half-day')).toHaveCount(0);
      }

      // "সবাই" clears the filter from the link
      await page.getByRole('group', { name: attBn.filter.label }).getByRole('button', { name: attBn.filter.all }).click();
      await expect(page).not.toHaveURL(/filter=/);
      await expect(page.locator('main dl dd').first()).toHaveText(worked!);
      await expect.poll(() => rows.count()).toBeGreaterThan(kinds.length);
    });

    test('dashboard half duty count links to the half duty rows of today', async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.clock.setFixedTime(NOW);
      await login(page);
      await page.goto('/');
      const link = page.getByTestId('att-half-day');
      await expect(link).toBeVisible();
      await expect(link).toContainText(commonBn.status.half_day);
      const box = await link.boundingBox();
      expect(box!.height).toBeGreaterThanOrEqual(44);
      await link.click();
      await expect(page).toHaveURL(/\/attendance\/\?filter=half_day/);
      const rows = rowsOf(page, width);
      const n = await loadedRows(page, width);
      // every row shown is a half duty day; none → the filter's own empty state
      if (n === 0) await expect(page.getByText(attBn.filter.empty.half_day)).toBeVisible();
      else await expect(rows.getByTestId('half-day')).toHaveCount(n);
      expect(await seriousAxe(page)).toEqual([]);
    });

    test('month: small lates (n/3), big lates, half days and the deduction in half days; axe clean', async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.clock.setFixedTime(NOW);
      await login(page);
      await page.goto('/attendance/?view=month&month=2026-10');
      const table = page.getByRole('table');
      for (const k of ['smallLates', 'bigLates', 'halfDays', 'lateDeduction'] as const) await expect(table.getByRole('columnheader', { name: attBn.col[k] })).toBeVisible();
      await settle(page);
      // some row deducts half a day somewhere: "০.৫ দিন", "১.৫ দিন", …
      const ded = await table.getByTestId('late-deduction').allTextContents();
      expect(ded.some((t) => /[০-৯]\.৫ দিন/.test(t))).toBe(true);
      const small = await table.getByTestId('small-lates').allTextContents();
      expect(small.some((t) => /\([০-৯]\/৩\)/.test(t))).toBe(true);
      // half duty days are marked in the grid with ½ (not colour alone)
      await expect(table.locator('[data-half-day]').first()).toContainText('½');
      expect(await seriousAxe(page)).toEqual([]);
    });

    test('settings: the three late rules with help; the deprecated one is not shown; axe clean', async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await login(page);
      await page.goto('/admin/settings/');
      for (const k of ['attendance.bigLateAfterMin', 'attendance.smallLatesPerAbsent', 'attendance.bigLateIsHalfDay'] as const) {
        await expect(page.getByText(settingsBn.fields[k].label, { exact: true })).toBeVisible();
        await expect(page.getByText(settingsBn.fields[k].help)).toBeVisible();
      }
      await expect(page.getByLabel(settingsBn.fields['attendance.bigLateAfterMin'].label)).toHaveValue('120');
      await expect(page.getByLabel(settingsBn.fields['attendance.smallLatesPerAbsent'].label)).toHaveValue('3');
      await expect(page.getByText('attendance.lateDaysPerAbsent')).toHaveCount(0);
      // a big late that starts within the grace time is refused before anything is sent
      await page.getByLabel(settingsBn.fields['attendance.bigLateAfterMin'].label).fill('10');
      await page.getByRole('button', { name: settingsBn.review }).click();
      await expect(page.getByText(settingsBn.errors.bigLateAfterGrace)).toBeVisible();
      await settle(page);
      expect(await seriousAxe(page, '#set-duty')).toEqual([]);
    });
  });
}
