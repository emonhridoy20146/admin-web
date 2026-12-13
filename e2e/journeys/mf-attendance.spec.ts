import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { enableMf, login } from '../fixtures';
import bn from '../../src/features/mf-attendance/i18n/bn.json' with { type: 'json' };

const SHOT = process.env.SHOT_DIR;
const shot = async (page: Page, name: string) => { if (SHOT) await page.screenshot({ path: `${SHOT}/${name}.png`, fullPage: true }); };

/** Ashar Alo attendance (FR-MF-160..166): summary, filters in the address, day drawer, month heat map, CSV, corrections. */
test.beforeEach(async ({ page }) => {
  await enableMf(page);
  await login(page);
  await page.goto('/mf/attendance/');
  await expect(page.getByRole('heading', { level: 1, name: bn.title })).toBeVisible();
  await expect(page.getByTestId('kpi-present')).toBeVisible();
});

test('day: summary strip, status chips and search live in the address', async ({ page }) => {
  await expect(page.getByTestId('att-kpis').getByText(bn.kpi.late, { exact: true })).toBeVisible();
  await shot(page, 'day');
  await page.getByRole('button', { name: new RegExp(`^${bn.filter.absent}`) }).click();
  await expect(page).toHaveURL(/status=absent/);
  const rows = page.locator('tbody tr');
  await expect(rows.first()).toBeVisible();
  for (const s of await page.getByTestId('att-status').all()) await expect(s).toContainText(bn.s.absent);
  await page.getByRole('button', { name: new RegExp(`^${bn.filter.all}`) }).click();
  await page.getByRole('searchbox', { name: bn.search.label }).fill('FS-001');
  await expect(page).toHaveURL(/q=FS-001/);
  await expect(page.locator('tbody tr')).toHaveCount(1);
});

test('day: the shared day picker moves the date; no raw i18n keys on screen', async ({ page }) => {
  await expect(page.getByText(/returned an object|key '/)).toHaveCount(0);
  await page.getByTestId('date-range').click();
  await page.getByRole('button', { name: /^গতকাল/ }).click();
  await expect(page).toHaveURL(/date=\d{4}-\d{2}-\d{2}/);
  await expect(page.getByTestId('kpi-present')).toBeVisible();
});

test('day: a person opens in the drawer with punches, photo and map; add a missed punch from there', async ({ page }) => {
  await page.goto('/mf/attendance/?drawer=u-fs-1');
  const drawer = page.getByTestId('att-drawer');
  await expect(drawer).toBeVisible();
  await expect(drawer.getByTestId('att-punch').first()).toBeVisible();
  await expect(drawer.getByTestId('att-photo').first()).toBeVisible();
  await expect(drawer.getByTestId('att-map')).toBeVisible();
  await shot(page, 'drawer');
  await page.getByRole('button', { name: bn.correct, exact: true }).click();
  const dlg = page.getByRole('dialog', { name: bn.edit.title });
  // the person already has punches, so the dialog opens on "add a punch"
  await expect(dlg.getByTestId('att-mode-punch')).toHaveAttribute('aria-pressed', 'true');
  await expect(dlg.getByTestId('att-edit-current')).toBeVisible();
  await dlg.getByRole('button', { name: bn.edit.save }).click();
  await expect(dlg.getByText(bn.edit.errors.reason)).toBeVisible();
  // 00:00 is never in the future on today's Dhaka date, whatever the time of the run
  await dlg.getByLabel(bn.edit.time).fill('00:00');
  await dlg.getByTestId('att-reason-phoneOff').click();
  await expect(dlg.getByLabel(bn.edit.reason)).toHaveValue(bn.edit.reasons.phoneOff);
  await shot(page, 'edit');
  await dlg.getByRole('button', { name: bn.edit.save }).click();
  await expect(dlg).toBeHidden();
  await expect(page.getByText(/যোগ হয়েছে/)).toBeVisible();
});

const rowOf = (page: Page, code: string) => page.locator('tbody tr', { hasText: code });
const dhakaHm = () => new Date(Date.now() + 6 * 3600_000).toISOString().slice(11, 16);

test('day: "Mark absent" on a row opens the dialog on Absent; a reason is required; the row shows Absent and the manager badge', async ({ page }) => {
  // FS-003 has not started work today (mock), so the today warning shows
  const row = rowOf(page, 'FS-003');
  await expect(row.getByTestId('att-status')).toContainText(bn.s.not_started);
  await row.getByTestId('att-absent').click();
  const dlg = page.getByRole('dialog', { name: bn.edit.title });
  await expect(dlg.getByTestId('att-opt-absent')).toHaveAttribute('aria-pressed', 'true');
  await expect(dlg.getByTestId('att-absent-warning')).toContainText(bn.edit.todayWarning);
  await expect(dlg.getByTestId('att-edit-current')).toBeVisible();
  await shot(page, 'absent-dialog');
  await dlg.getByTestId('att-edit-save').click();
  await expect(dlg.getByText(bn.edit.errors.reason)).toBeVisible();
  await expect(dlg).toBeVisible();
  await dlg.getByTestId('att-reason-noNotice').click();
  await dlg.getByTestId('att-edit-save').click();
  await expect(dlg).toBeHidden();
  await expect(rowOf(page, 'FS-003').getByTestId('att-status')).toContainText(bn.s.absent);
  await expect(rowOf(page, 'FS-003').getByTestId('att-overridden')).toBeVisible();
  // already absent: no second "Mark absent" button on that row
  await expect(rowOf(page, 'FS-003').getByTestId('att-absent')).toHaveCount(0);
});

test('day: the drawer header has "Mark absent" too and opens the same dialog', async ({ page }) => {
  await page.goto('/mf/attendance/?drawer=u-fs-3');
  await page.getByTestId('att-drawer-absent').click();
  const dlg = page.getByRole('dialog', { name: bn.edit.title });
  await expect(dlg.getByTestId('att-opt-absent')).toHaveAttribute('aria-pressed', 'true');
  await dlg.getByRole('button', { name: bn.edit.cancel }).click();
  await expect(dlg).toBeHidden();
});

test('day: add a punch from the same dialog; the suggested time is never in the future; a later time is refused inline', async ({ page }) => {
  const row = rowOf(page, 'FS-003');
  await row.getByTestId('att-correct').click();
  const dlg = page.getByRole('dialog', { name: bn.edit.title });
  await dlg.getByTestId('att-mode-punch').click();
  await dlg.getByTestId('att-type-work_in').click();
  const time = dlg.getByLabel(bn.edit.time);
  expect(await time.inputValue() <= dhakaHm() || dhakaHm() < '00:05').toBe(true);
  if (dhakaHm() < '23:59') {
    await time.fill('23:59');
    await expect(dlg.getByText(bn.edit.errors.future)).toBeVisible();
    await dlg.getByTestId('att-edit-save').click();
    await expect(dlg).toBeVisible();
  }
  await time.fill('00:00');
  await expect(dlg.getByText(bn.edit.errors.future)).toHaveCount(0);
  await dlg.getByTestId('att-reason-forgot').click();
  await dlg.getByTestId('att-edit-save').click();
  await expect(dlg).toBeHidden();
  await expect(page.getByText(/যোগ হয়েছে/)).toBeVisible();
  await expect(rowOf(page, 'FS-003').getByTestId('att-status')).toContainText(bn.s.present);
});

test('day: a failed save stays in the dialog with a banner, and works after the reason is changed', async ({ page }) => {
  await rowOf(page, 'FS-003').getByTestId('att-absent').click();
  const dlg = page.getByRole('dialog', { name: bn.edit.title });
  await dlg.getByLabel(bn.edit.reason).fill('[fail] ফোন নষ্ট');
  await dlg.getByTestId('att-edit-save').click();
  await expect(dlg.getByRole('alert')).toBeVisible();
  await expect(dlg).toBeVisible();
  await expect(dlg.getByTestId('att-opt-absent')).toHaveAttribute('aria-pressed', 'true');
  await dlg.getByLabel(bn.edit.reason).fill('ফোন নষ্ট ছিল');
  await dlg.getByTestId('att-edit-save').click();
  await expect(dlg).toBeHidden();
  await expect(rowOf(page, 'FS-003').getByTestId('att-overridden')).toBeVisible();
});

test('day: set a past day status with a reason from the whole-day path; the row shows the manager badge', async ({ page }) => {
  // Pinned to a Wednesday (CLAUDE.md §6): the mock makes every Friday an off day, so "yesterday" from the real clock
  // made this test fail on every Dhaka Saturday (2026-12-12). Yesterday is then Tuesday 8 December, a working day.
  await page.clock.setFixedTime(new Date('2026-12-09T12:00:00+06:00'));
  const yesterday = '2026-12-08';
  await page.goto(`/mf/attendance/?date=${yesterday}`);
  await rowOf(page, 'FS-002').getByTestId('att-correct').click();
  const dlg = page.getByRole('dialog', { name: bn.edit.title });
  await dlg.getByTestId('att-mode-status').click();
  await dlg.getByTestId('att-opt-leave').click();
  await dlg.getByLabel(bn.edit.reason).fill('অনুমোদিত ছুটি');
  await dlg.getByRole('button', { name: bn.edit.save }).click();
  await expect(dlg).toBeHidden();
  await expect(rowOf(page, 'FS-002').getByTestId('att-overridden')).toBeVisible();
});

test('day: select several people and mark them absent with one reason; a partial failure is summarised and can be retried', async ({ page }) => {
  for (const code of ['FS-001', 'FS-002', 'FS-003']) await rowOf(page, code).getByRole('checkbox').click();
  await page.getByTestId('att-bulk-absent').click();
  const dlg = page.getByRole('dialog', { name: bn.bulk.title });
  await expect(dlg.getByTestId('att-bulk-people').getByRole('listitem')).toHaveCount(3);
  await dlg.getByTestId('att-bulk-save').click();
  await expect(dlg.getByText(bn.edit.errors.reason)).toBeVisible();
  await dlg.getByLabel(bn.edit.reason).fill('[fail:u-fs-2] ফোন নষ্ট');
  await dlg.getByTestId('att-bulk-save').click();
  await expect(dlg.getByTestId('att-bulk-summary')).toContainText('২ জন অনুপস্থিত হয়েছে, ১ জন ব্যর্থ');
  await shot(page, 'bulk-partial');
  await dlg.getByLabel(bn.edit.reason).fill('ফোন নষ্ট ছিল');
  await dlg.getByTestId('att-bulk-save').click();
  await expect(dlg).toBeHidden();
  for (const code of ['FS-001', 'FS-002', 'FS-003']) await expect(rowOf(page, code).getByTestId('att-overridden')).toBeVisible();
});

test('the fix dialog has no serious axe violations (desktop)', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await rowOf(page, 'FS-003').getByTestId('att-absent').click();
  await expect(page.getByRole('dialog', { name: bn.edit.title })).toBeVisible();
  await page.waitForLoadState('networkidle');
  await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running' || a.effect?.getComputedTiming().iterations === Infinity));
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
  expect(r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id} (${v.nodes.length}): ${v.nodes[0]?.target.join(' ')}`)).toEqual([]);
});

test('month: heat map with legend and totals, CSV download, a cell opens the day', async ({ page }) => {
  await page.getByRole('tab', { name: bn.tabs.month }).click();
  await expect(page).toHaveURL(/view=month/);
  const phone = (page.viewportSize()?.width ?? 1280) < 768;
  // a phone gets one card of day tiles per person, a desktop gets the heat map
  await expect(page.getByTestId(phone ? 'att-month-card' : 'att-month-row')).toHaveCount(8);
  await expect(page.getByTestId('att-legend')).toBeVisible();
  await shot(page, 'month');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByTestId('att-export').click()]);
  expect(dl.suggestedFilename()).toMatch(/\.csv$/);
  const text = await (await import('node:fs')).promises.readFile((await dl.path())!, 'utf8');
  expect(text).toContain('FS-001');
  if (phone) await page.getByTestId('att-month-card').first().getByRole('button', { name: /উপস্থিত|দেরি/ }).first().click();
  else await page.getByTestId('att-cell').and(page.locator('[data-status="present"]')).first().click();
  await expect(page.getByTestId('att-drawer')).toBeVisible();
  await expect(page).toHaveURL(/dd=\d{4}-\d{2}-\d{2}/);
});
