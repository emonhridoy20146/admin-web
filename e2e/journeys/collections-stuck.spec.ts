import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import collBn from '../../src/features/collections/i18n/bn.json' with { type: 'json' };
import repBn from '../../src/features/reports/i18n/bn.json' with { type: 'json' };
import commonBn from '../../src/shared/i18n/common.bn.json' with { type: 'json' };
import { login } from '../fixtures';

// Audit list B (2): Collections — every flag can be chosen (not only "far from pin") and a collector picker;
// Stuck items — the branch on each row with all branches in view, most urgent kinds first, the age coloured by how long.
const axe = async (page: Page) => {
  await page.mouse.move(1, 1);
  await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running' || a.effect?.getComputedTiming().iterations === Infinity));
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
  return r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id}: ${v.nodes[0]?.target.join(' ')}`);
};

for (const width of [390, 1440]) {
  test(`collections at ${width} px: pick a flag and a collector; both in the link; axe clean`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await login(page, 'admin');
    await page.goto('/collections/?range=30d');
    const flag = page.getByTestId('flag-filter');
    await expect(flag.locator('option')).toHaveCount(8);
    const sent = page.waitForRequest((r) => r.url().includes('/collections?') && r.url().includes('flag=mock_location'));
    await flag.selectOption('mock_location');
    await sent;
    await expect(page).toHaveURL(/flag=mock_location/);
    await expect(flag.locator('option:checked')).toHaveText(commonBn.flags.mock_location);
    await flag.selectOption('');
    await expect(page).not.toHaveURL(/flag=/);

    const who = page.getByRole('combobox', { name: collBn.col.collector });
    const byWho = page.waitForRequest((r) => r.url().includes('/collections?') && r.url().includes('collectorId='));
    await who.selectOption({ index: 1 });
    await byWho;
    await expect(page).toHaveURL(/collectorId=/);
    expect(await axe(page)).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  });

  test(`stuck items at ${width} px: branch on each row, money kinds first, age tone; axe clean`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await login(page, 'admin');
    await page.goto('/stuck/');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(repBn.stuck.title);
    await expect(page.getByTestId('stuck-branch').locator('visible=true').first()).toBeVisible();
    // the first row is of the most urgent kind on screen: a money kind comes before cash not handed in
    const kinds = Object.entries(repBn.stuck.kind);
    const order = ['collection_conflict', 'collection_failed', 'collection_posting_stuck', 'cash_not_deposited', 'deposit_has_not_counted', 'handover_not_applied', 'device_sync_stale', 'selfie_upload_stuck', 'outbox_failed'];
    const texts = await page.locator('main').getByText(new RegExp(`^(${kinds.map(([, v]) => v).join('|')})$`)).locator('visible=true').allTextContents();
    const ranks = texts.map((x) => order.indexOf(kinds.find(([, v]) => v === x)![0]));
    expect(ranks.length).toBeGreaterThan(1);
    expect([...ranks].sort((a, b) => a - b)).toEqual(ranks);
    expect(await page.locator('[data-age]').count()).toBeGreaterThan(0);
    expect(await axe(page)).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  });
}
