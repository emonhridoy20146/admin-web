import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { enableMf, login } from '../fixtures';
import bn from '../../src/features/mf-reports/i18n/bn.json' with { type: 'json' };

const d = bn.dashboard;
const shot = async (page: Page, name: string) => {
  if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/${name}.png`, fullPage: true });
};
const role = (page: Page, r: string) => page.addInitScript((v) => localStorage.setItem('fos-mock-mf-role', v), r);
const card = (page: Page, title: string) => page.locator('h2', { hasText: title }).first().locator('xpath=ancestor::div[contains(@class,"rounded-md")][1]');
async function open(page: Page, r = 'sa') {
  await enableMf(page);
  await role(page, r);
  await login(page);
  await page.goto('/mf/dashboard/');
  await expect(page.getByRole('heading', { level: 1, name: d.title })).toBeVisible();
  await page.waitForLoadState('networkidle');
  await expect(page.locator('.skeleton')).toHaveCount(0);
}

test('super admin: KPIs, every chart and the attention list, all with data', async ({ page }) => {
  await open(page);
  const kpis = page.getByTestId('kpi-strip');
  for (const l of [d.collectedToday, d.monthToDate, d.outstanding, d.activeLoans, d.arrears, d.promisesToday, d.staffToday, d.onDuty]) await expect(kpis.getByRole('link', { name: new RegExp(`^${l}`) })).toBeVisible();
  // a KPI opens the list it is counted from
  await expect(kpis.getByRole('link', { name: new RegExp(`^${d.collectedToday}`) })).toHaveAttribute('href', /\/mf\/collections\/\?from=/);
  await expect(kpis.getByRole('link', { name: new RegExp(`^${d.arrears}`) })).toHaveAttribute('href', /\/mf\/customers\//);
  for (const t of [d.trend.title, d.method.title, d.staff.title, d.ageing.title, d.pay.title, d.promise.title, d.att.title, d.branches.title, d.attention.title, d.actions.title]) await expect(page.getByRole('heading', { name: t })).toBeVisible();
  // charts draw (recharts svg) and the legends name every part in words
  expect(await page.locator('.recharts-surface').count()).toBeGreaterThanOrEqual(6);
  await expect(page.getByText(d.pay.missedMany).first()).toBeVisible();
  await expect(page.getByText(d.ageing.d90_plus).first()).toBeVisible();
  await expect(page.getByText(d.att.late).first()).toBeVisible();
  await expect(page.getByText(d.promise.broken).first()).toBeVisible();
  // worst arrears have names and day counts
  await expect(page.getByRole('region', { name: d.attention.worst }).getByRole('link').first()).toBeVisible();
  await expect(page.getByRole('region', { name: d.attention.gps }).getByRole('link').first()).toBeVisible();
  await shot(page, 'dashboard-desktop');
});

test('period picker changes the charts, the table toggle shows the numbers', async ({ page }) => {
  await open(page);
  const trend = card(page, d.trend.title);
  const sub7 = await trend.locator('p').first().innerText();
  await page.getByRole('button', { name: d.period['30d'], exact: true }).click();
  await expect(page.getByRole('button', { name: d.period['30d'], exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(async () => trend.locator('p').first().innerText()).not.toBe(sub7);
  await trend.getByRole('button', { name: /টেবিল/ }).click();
  await expect(trend.locator('table tbody tr')).toHaveCount(30);
  await expect(trend.locator('table')).toContainText('৳');
  // refresh keeps the page working
  await page.getByRole('button', { name: d.refresh }).click();
  await expect(page.getByRole('heading', { name: d.method.title })).toBeVisible();
});

test('branch picker narrows the page to one branch and drops the comparison', async ({ page }) => {
  await open(page);
  const money = async () => page.getByTestId('kpi-strip').getByRole('link', { name: new RegExp(`^${d.outstanding}`) }).innerText();
  const all = await money();
  await page.getByLabel(d.branch, { exact: true }).selectOption('b2');
  await expect(page.getByRole('heading', { name: d.branches.title })).toHaveCount(0);
  await expect.poll(money).not.toBe(all);
  await shot(page, 'dashboard-one-branch');
});

test('branch manager: one branch, no picker, no comparison', async ({ page }) => {
  await open(page, 'bm');
  await expect(page.getByLabel(d.branch, { exact: true })).toHaveCount(0);
  await expect(page.getByRole('heading', { name: d.branches.title })).toHaveCount(0);
  await expect(page.getByRole('heading', { name: d.trend.title })).toBeVisible();
  await expect(page.getByRole('heading', { name: d.att.title })).toBeVisible();
});

test('viewer without attendance, location and pin keys: those widgets are gone, no error shown', async ({ page }) => {
  await open(page, 'viewer');
  await expect(page.getByRole('heading', { name: d.trend.title })).toBeVisible();
  await expect(page.getByRole('heading', { name: d.att.title })).toHaveCount(0);
  await expect(page.getByTestId('kpi-strip').getByRole('link', { name: new RegExp(d.staffToday) })).toHaveCount(0);
  await expect(page.getByTestId('kpi-strip').getByRole('link', { name: new RegExp(d.onDuty) })).toHaveCount(0);
  await expect(page.getByTestId('actions').getByRole('link', { name: new RegExp(d.actions.pins) })).toHaveCount(0);
  await expect(page.getByRole('region', { name: d.attention.gps })).toHaveCount(0);
  await expect(page.getByText(d.loadFailed)).toHaveCount(0);
  await expect(page.getByRole('alert').filter({ hasText: /./ })).toHaveCount(0);
  await shot(page, 'dashboard-viewer');
});

test('English parity: the dashboard opens in English with the same widgets', async ({ page }) => {
  await open(page);
  await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('fos.ui') ?? '{}'); localStorage.setItem('fos.ui', JSON.stringify({ ...s, locale: 'en' })); });
  await page.reload();
  await expect(page.getByRole('heading', { level: 1, name: 'Microfinance dashboard' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Collections per day' })).toBeVisible();
});

test('no serious axe violations on the dashboard', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page);
  await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running' || a.effect?.getComputedTiming().iterations === Infinity));
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
  expect(r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id}: ${v.nodes[0]?.target.join(' ')}`)).toEqual([]);
});

test.describe('390 px', () => {
  test.use({ viewport: { width: 390, height: 844 } });
  test('KPIs two across, charts stacked, no sideways scroll', async ({ page }) => {
    await open(page);
    const kpi = page.getByTestId('kpi-strip').getByRole('link');
    const a = await kpi.nth(0).boundingBox();
    const b = await kpi.nth(1).boundingBox();
    expect(Math.abs(a!.y - b!.y)).toBeLessThan(4);
    expect(b!.x).toBeGreaterThan(a!.x + 100);
    const t = await page.getByRole('heading', { name: d.trend.title }).boundingBox();
    const m = await page.getByRole('heading', { name: d.method.title }).boundingBox();
    expect(m!.y).toBeGreaterThan(t!.y + 200);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await shot(page, 'dashboard-390');
  });
});
