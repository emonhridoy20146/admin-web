import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { enableMf, login } from '../fixtures';
import bn from '../../src/features/mf-reports/i18n/bn.json' with { type: 'json' };

/** Ashar Alo inbox: summary strip, severity and type chips in the link, human sentences, actions. Mock data is fixed; no assertion reads the clock. */
const i = bn.inbox;
const RAW = /mf\.[a-z_]+\.[a-z_]+|\bmi-\d|\[object|undefined|"\w+":|\{\{|nextCursor/;

async function open(page: Page, path = '/mf/inbox/', mode?: string) {
  await enableMf(page);
  if (mode) await page.addInitScript((m) => localStorage.setItem('fos-mock-mf-inbox', m), mode);
  await login(page);
  await page.goto(path);
  await expect(page.getByRole('heading', { level: 1, name: i.title })).toBeVisible();
}
const items = (page: Page) => page.getByTestId('inbox-item');
const noOverflow = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
const noRaw = async (page: Page) => expect(await page.locator('main').innerText()).not.toMatch(RAW);
async function shot(page: Page, name: string) {
  if (!process.env.SHOT_DIR) return;
  await page.waitForTimeout(450);
  await page.screenshot({ path: `${process.env.SHOT_DIR}/${name}.png`, fullPage: true });
}

test.describe('desktop', () => {
  test('summary strip counts, severity badges with words, sentences instead of keys', async ({ page }) => {
    await open(page);
    await expect(items(page)).toHaveCount(11);
    const strip = page.getByRole('region', { name: i.summary });
    await expect(strip.getByTestId('stat-open')).toHaveText('১১');
    await expect(strip.getByTestId('stat-critical')).toHaveText('২');
    await expect(strip.getByTestId('stat-warning')).toHaveText('৪');
    await expect(strip.getByTestId('stat-info')).toHaveText('৫');
    // urgent first, each with its own colour word, icon and a sentence
    await expect(items(page).first()).toHaveAttribute('data-severity', 'critical');
    await expect(items(page).first()).toContainText(i.sev.critical);
    await expect(items(page).first()).toContainText(i.types.collection_conflict);
    await expect(page.getByText(i.types.tracking_gps_off)).toBeVisible();
    // an unknown type shows the server's readable title; a raw key title shows the polite line
    await expect(page.getByText('তিনটি ঋণের মেয়াদ এই সপ্তাহে শেষ হচ্ছে')).toBeVisible();
    await expect(page.getByText(i.unknownTitle)).toBeVisible();
    await shot(page, 'd-inbox');
    await noRaw(page);
  });

  test('chips and the filter live in the link; the strip filters too', async ({ page }) => {
    await open(page);
    await page.getByRole('group', { name: i.severityFilter }).getByRole('button', { name: new RegExp(`^${i.sev.warning}`) }).click();
    await expect(page).toHaveURL(/severity=warning/);
    await expect(items(page)).toHaveCount(4);
    // the type chips count what the severity leaves
    const types = page.getByRole('group', { name: i.typeFilter });
    await types.getByRole('button', { name: new RegExp(`^${i.group.promise}`) }).click();
    await expect(page).toHaveURL(/type=promise/);
    await expect(items(page)).toHaveCount(2);
    // back in from the link
    await page.reload();
    await expect(items(page)).toHaveCount(2);
    await expect(page.getByRole('group', { name: i.severityFilter }).getByRole('button', { name: new RegExp(`^${i.sev.warning}`) })).toHaveAttribute('aria-pressed', 'true');
    // nothing matches: guidance and a way out, not an error
    await page.goto('/mf/inbox/?severity=critical&type=promise');
    await expect(page.getByText(i.empty.filteredTitle)).toBeVisible();
    await page.getByRole('button', { name: i.clear }).click();
    await expect(page).not.toHaveURL(/severity=|type=/);
    await expect(items(page)).toHaveCount(11);
    // the strip: urgent opens the urgent items
    await page.getByRole('region', { name: i.summary }).getByRole('button', { name: new RegExp(i.sev.critical) }).click();
    await expect(page).toHaveURL(/severity=critical/);
    await expect(items(page)).toHaveCount(2);
  });

  test('branch filter is in the link', async ({ page }) => {
    await open(page);
    await page.getByRole('combobox', { name: i.branch }).selectOption('b3');
    await expect(page).toHaveURL(/branchId=b3/);
    await expect(items(page)).toHaveCount(3);
    await expect(page.getByRole('region', { name: i.summary }).getByTestId('stat-open')).toHaveText('৩');
  });

  test('actions: link opens the page, snooze moves it, resolve asks first', async ({ page }) => {
    await open(page);
    const first = items(page).first();
    await expect(first.getByRole('link', { name: i.act.collection })).toHaveAttribute('href', /^\/mf\/collections\/conflicts\/$/);
    // a link outside Microfinance gets no button
    await expect(items(page).filter({ hasText: 'অন্য লিংকের বিষয়' }).getByRole('link')).toHaveCount(0);
    // snooze
    const gps = items(page).filter({ hasText: i.types.tracking_gps_off });
    await gps.getByRole('button', { name: i.snooze }).click();
    await expect(items(page)).toHaveCount(10);
    // resolve: asks first, cancel keeps it
    await first.getByRole('button', { name: i.resolve }).click();
    const dlg = page.getByRole('dialog');
    await expect(dlg).toContainText(i.resolveBody);
    await dlg.getByRole('button', { name: i.cancel }).click();
    await expect(items(page)).toHaveCount(10);
    await first.getByRole('button', { name: i.resolve }).click();
    await page.getByRole('dialog').getByRole('button', { name: i.resolve }).click();
    await expect(items(page)).toHaveCount(9);
    // the snoozed tab shows what was put off, with resolve but no snooze
    await page.getByRole('group', { name: i.status }).getByRole('button', { name: i.s.snoozed }).click();
    await expect(page).toHaveURL(/status=snoozed/);
    await expect(items(page)).toHaveCount(3);
    await expect(items(page).first().getByRole('button', { name: i.snooze })).toHaveCount(0);
    await page.getByRole('group', { name: i.status }).getByRole('button', { name: i.s.resolved }).click();
    await expect(items(page)).toHaveCount(2);
    await expect(items(page).first().getByRole('button', { name: i.resolve })).toHaveCount(0);
    await noRaw(page);
  });

  test('a failed request shows an inline error with retry, never the empty state', async ({ page }) => {
    await open(page, '/mf/inbox/', 'fail');
    await expect(page.locator('main').getByRole('alert')).toBeVisible();
    await expect(page.getByRole('button', { name: /আবার|পুনরায়/ }).first()).toBeVisible();
    await expect(page.getByText(i.empty.openTitle)).toHaveCount(0);
    await expect(page.getByTestId('inbox-item')).toHaveCount(0);
    await page.evaluate(() => localStorage.removeItem('fos-mock-mf-inbox'));
    await page.getByRole('button', { name: /আবার|পুনরায়/ }).first().click();
    await expect(items(page)).toHaveCount(11);
  });

  test('nothing open: an all-clear with guidance', async ({ page }) => {
    await open(page, '/mf/inbox/', 'empty');
    await expect(page.getByText(i.empty.openTitle)).toBeVisible();
    await expect(page.getByText(i.empty.openBody)).toBeVisible();
    await expect(page.locator('main').getByRole('alert')).toHaveCount(0);
  });
});

test('no serious axe violations', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page);
  await expect(items(page)).toHaveCount(11);
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
  expect(r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id}: ${v.nodes.length}`)).toEqual([]);
});

test.describe('phone 390px', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test('cards, no sideways scroll, touch targets of 44px', async ({ page }) => {
    await open(page);
    await expect(items(page)).toHaveCount(11);
    await noOverflow(page);
    await shot(page, 'm-inbox');
    const small: string[] = [];
    for (const el of await page.locator('main button:visible, main a:visible, main select:visible').all()) {
      const b = await el.boundingBox();
      if (b && b.height < 43.5) small.push(`${(await el.innerText()).slice(0, 20)} ${Math.round(b.height)}`);
    }
    expect(small).toEqual([]);
    await page.getByRole('group', { name: i.severityFilter }).getByRole('button', { name: new RegExp(`^${i.sev.critical}`) }).click();
    await expect(items(page)).toHaveCount(2);
    await noOverflow(page);
    await noRaw(page);
  });
});
