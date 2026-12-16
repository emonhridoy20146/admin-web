import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import auditBn from '../../src/features/audit/i18n/bn.json' with { type: 'json' };
import { login } from '../fixtures';

// Audit list B (1): the audit log names what an entry is about (contract 1.61.0 `target`, `summary`) instead of a
// truncated record ID and the action code, and can be narrowed to one person (`actorId`), kept in the link.
for (const width of [390, 1440]) {
  test(`audit log at ${width} px: names the record, a summary line, filter by who; axe clean`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await login(page, 'admin');
    await page.goto('/admin/audit/?range=30d');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(auditBn.title);
    // a named record and a summary, no 24-character IDs in the list
    // phone cards carry the summary (it names the record); the table also has the record column
    await expect(page.getByTestId('audit-summary').locator('visible=true').first()).toBeVisible();
    if (width >= 640) await expect(page.getByTestId('audit-target').locator('visible=true').first()).toBeVisible();
    const main = page.locator('main');
    await expect(main.getByText(/\b[0-9a-f]{20,}\b/)).toHaveCount(0);
    await expect(main.getByText('rbac.override.set', { exact: true })).toHaveCount(0);

    // who: the first row's person; every row after the filter is theirs
    const who = page.getByRole('combobox', { name: auditBn.col.actor });
    const sent = page.waitForRequest((r) => r.url().includes('/audit?') && r.url().includes('actorId='));
    const option = who.locator('option').nth(1);
    const name = (await option.textContent())!;
    await who.selectOption({ index: 1 });
    await sent;
    await expect(page).toHaveURL(/actor=/);
    const rows = width >= 640 ? page.locator('tr[data-row-key]') : page.locator('main ul > li').filter({ has: page.getByTestId('audit-summary') });
    await expect.poll(async () => { const t = await rows.allTextContents(); return t.length > 0 && t.every((x) => x.includes(name)); }).toBe(true);

    // the drawer still has the action code for whoever needs it
    if (await rows.count()) {
      await rows.first().getByTestId('audit-summary').click();
      await expect(page.getByRole('dialog')).toContainText(auditBn.detail.code);
      await page.keyboard.press('Escape');
    }
    await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running' || a.effect?.getComputedTiming().iterations === Infinity));
    const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
    expect(r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id}: ${v.nodes[0]?.target.join(' ')}`)).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  });
}
