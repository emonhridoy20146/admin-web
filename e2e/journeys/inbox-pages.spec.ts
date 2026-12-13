import { expect, test } from '@playwright/test';
import inboxBn from '../../src/features/inbox/i18n/bn.json' with { type: 'json' };
import commonBn from '../../src/shared/i18n/common.bn.json' with { type: 'json' };
import { login } from '../fixtures';

const digits = (s: string) => Number(s.replace(/[০-৯]/g, (d) => String('০১২৩৪৫৬৭৮৯'.indexOf(d))).replace(/\D/g, ''));

/**
 * Study 2026-12-12: the inbox stopped at the first 100 items and filtered the severity in the browser, so a chip could
 * promise items the list did not have. The severity is now the server's filter (1.84.0) and the list loads more.
 */
test('a severity chip asks the server and shows every item of that severity; the list loads more', async ({ page }) => {
  await login(page, 'admin');
  const lists: string[] = [];
  page.on('request', (r) => {
    const u = new URL(r.url());
    if (u.pathname.endsWith('/inbox') && u.searchParams.get('limit') === '50') lists.push(u.search);
  });
  await page.goto('/inbox/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(inboxBn.title);
  const chip = page.getByRole('button', { name: new RegExp(`^${commonBn.severity.high}`) });
  await expect(chip.locator('span.tabular')).toBeVisible();
  const promised = digits(await chip.locator('span.tabular').innerText());
  expect(promised).toBeGreaterThan(0);
  await chip.click();
  await expect(page).toHaveURL(/severity=high/);
  await expect.poll(() => lists.some((s) => s.includes('severity=high'))).toBe(true);
  const section = page.getByRole('region', { name: commonBn.severity.high });
  await expect(section).toBeVisible();
  await expect(page.getByRole('region', { name: commonBn.severity.low })).toHaveCount(0);
  // the heading count is the server's, the same number the chip promised
  await expect(section.getByRole('heading')).toContainText(new RegExp(String(promised).replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[Number(d)]!)));
  const more = page.getByTestId('inbox-more');
  if (await more.count()) {
    const before = await page.locator('main li').count();
    await more.click();
    await expect.poll(() => page.locator('main li').count()).toBeGreaterThan(before);
  } else {
    await expect(section.locator('li')).toHaveCount(promised);
  }
});
