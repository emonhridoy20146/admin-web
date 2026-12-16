import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import cashBn from '../../src/features/cash/i18n/bn.json' with { type: 'json' };
import repBn from '../../src/features/reports/i18n/bn.json' with { type: 'json' };
import { login } from '../fixtures';

// Audit list B (2): Cash — who holds cash comes before finished deposits, and "over limit" / "oldest cash" open the
// people they count; Money of the day — a branch card's figures open that branch, phone cards keep the ERP waiting and
// problem amounts, and the alert sits on the problem amount.
const axe = async (page: Page) => {
  await page.mouse.move(1, 1);
  await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running' || a.effect?.getComputedTiming().iterations === Infinity));
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
  return r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id}: ${v.nodes[0]?.target.join(' ')}`);
};

for (const width of [390, 1440]) {
  test(`cash at ${width} px: holdings first, over-limit figure opens only those; axe clean`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await login(page, 'admin');
    await page.goto('/cash/');
    const positions = page.locator('#positions');
    const deposits = page.locator('#deposits');
    await expect(positions).toBeVisible();
    const [p, d] = await Promise.all([positions.boundingBox(), deposits.boundingBox()]);
    expect(p!.y).toBeLessThan(d!.y);
    await page.getByRole('link', { name: new RegExp(cashBn.kpi.overLimit) }).click();
    await expect(page).toHaveURL(/pos=over/);
    const chip = page.getByRole('button', { name: cashBn.posFilter.over, pressed: true });
    await expect(chip).toBeVisible();
    await chip.click();
    await expect(page).not.toHaveURL(/pos=/);
    expect(await axe(page)).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  });

  test(`money of the day at ${width} px: branch links carry the branch; alert on the problem amount; axe clean`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await login(page, 'admin');
    await page.goto('/money-day/');
    const branch = page.getByTestId('md-branch').first();
    await expect(branch).toBeVisible();
    const hrefs = await branch.locator('dl a').evaluateAll((as) => as.map((a) => a.getAttribute('href')));
    expect(hrefs.length).toBeGreaterThan(3);
    for (const h of hrefs) expect(h).toMatch(/branch=/);
    await expect(page.getByTestId('md-problem')).toContainText(repBn.md.problemPart.split(' ')[0]!);
    expect(await axe(page)).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  });
}
