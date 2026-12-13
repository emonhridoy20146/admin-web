import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { login } from '../fixtures';

const PAGES = ['/', '/handovers/', '/map/', '/pin-approvals/', '/address-requests/', '/address-requests/?status=approved', '/areas/', '/live/', '/tracking/', '/tracking/?state=gps_off', '/routes/', '/promises/', '/prospects/', '/visits/', '/visits/?kind=joint&range=30d', '/cowork/?range=30d', '/tasks/', '/tasks/?status=resolve_requested', '/places/', '/places/move-requests/', '/places/?status=deleted', '/attendance/', '/staff/', '/reports/', '/reports/?tab=reconciliation', '/reports/?tab=exports', '/targets/', '/data-quality/', '/leaderboard/', '/attendance/?view=month', '/attendance/leave/', '/attendance/calendar/', '/attendance/calendar/?tab=shifts', '/notices/', '/inbox/', '/customers/', '/customers/?pay=missed_many&kind=installment', '/map/?at=22.35960,90.32990,14', '/collections/', '/collections/conflicts/', '/cash/', '/admin/users/', '/admin/devices/', '/admin/system/', '/admin/photos/', '/admin/permissions/', '/admin/settings/', '/admin/flags/', '/admin/audit/', '/admin/audit/?range=30d', '/requests/', '/requests/?queue=all&status=any', '/mf/dashboard/', '/mf/inbox/', '/mf/customers/map/', '/mf/places/', '/mf/live/', '/mf/routes/?user=u-fs-1', '/mf/customers/view/?id=c-6', '/mf/customers/view/?id=c-6&tab=loans', '/mf/customers/view/?id=c-6&tab=collections', '/mf/customers/view/?id=c-6&tab=visits', '/mf/customers/view/?id=c-6&tab=promises', '/mf/customers/view/?id=c-6&tab=pin', '/mf/customers/view/?id=c-6&tab=timeline', '/mf/customers/view/?id=c-6&tab=history', '/mf/samities/', '/mf/customers/', '/mf/customers/?pay=missedMany&f=overdue', '/mf/loans/', '/mf/loans/?f=overdue', '/mf/collections/?range=30d', '/mf/collections/?range=30d&view=staff', '/mf/collections/conflicts/', '/mf/attendance/', '/mf/attendance/?view=month', '/mf/attendance/?drawer=u-fs-1', '/mf/reports/', '/mf/reports/?report=collections-day', '/mf/reports/?report=portfolio', '/mf/reports/?report=arrears', '/mf/reports/?report=promises', '/mf/notices/', '/mf/notices/?drawer=n-1&priority=urgent', '/mf/admin/permissions/', '/mf/admin/permissions/?tab=user&user=u-bm1', '/mf/admin/settings/', '/mf/customers/new/', '/mf/admin/branches/', '/mf/admin/devices/', '/mf/admin/calendar/?month=2026-12', '/mf/admin/flags/', '/mf/admin/system/', '/mf/admin/audit/', '/mf/admin/audit/?drawer=au-003'];

test('login page has no serious axe violations', async ({ page }) => {
  await page.goto('/login/');
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
  expect(r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id}: ${v.nodes.length}`)).toEqual([]);
});

// The pages are checked in chunks, each its own test with its own budget: one test over every page ran at the edge of
// its 3-minute budget on CI (2 workers) and timed out once other journeys were added. Same pages, same checks.
const CHUNK = 12;
const CHUNKS = Array.from({ length: Math.ceil(PAGES.length / CHUNK) }, (_, i) => PAGES.slice(i * CHUNK, (i + 1) * CHUNK));

for (const [i, pages] of CHUNKS.entries()) test(`main pages have no serious axe violations (${i + 1}/${CHUNKS.length})`, async ({ page }) => {
  test.setTimeout(180_000);
  // reduced motion turns colour transitions off (globals.css), so axe never measures a button halfway through turning enabled
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await login(page);
  const found: string[] = [];
  for (const path of pages) {
    // client-side navigation keeps the session; reloads restore it from the mock session too
    // the Microfinance pages need the master flag, which the shared mock keeps off (Howlader pages are checked without it)
    await page.evaluate((on) => (on ? localStorage.setItem('fos-mock-mf', '1') : localStorage.removeItem('fos-mock-mf')), path.startsWith('/mf/'));
    await page.goto(path);
    // a page opened on its drawer (?drawer=...) is behind a modal dialog, which hides the h1 from the accessibility tree
    await expect(page.getByRole('heading', { level: 1, includeHidden: path.includes('drawer=') })).toBeVisible();
    await page.waitForLoadState('networkidle');
    // a drawer mounts once its data arrives and then fades in: wait for it, or the animation wait below can pass before it starts and axe reads half-transparent text
    if (path.includes('drawer=')) await expect(page.getByRole('dialog')).toBeVisible();
    // let state transitions (e.g. a pager button turning enabled) finish so axe sees settled colours
    await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running' || a.effect?.getComputedTiming().iterations === Infinity));
    const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
    for (const v of r.violations) if (v.impact === 'serious' || v.impact === 'critical') found.push(`${path} ${v.id} (${v.nodes.length}): ${v.nodes[0]?.target.join(' ')}`);
  }
  expect(found).toEqual([]);
});

test('map pin and assign dialogs have no serious axe violations', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  // the manager's data-quality list opens on customers without a pin; their links open the fix dialog
  await login(page, 'manager');
  await page.goto('/data-quality/');
  const link = page.locator('tbody tr').first().getByRole('link');
  await expect(link).toHaveAttribute('href', /\?action=pin$/);
  const href = (await link.getAttribute('href'))!;
  const found: string[] = [];
  for (const action of ['pin', 'assign']) {
    await page.goto(href.replace(/action=\w+$/, `action=${action}`));
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.waitForLoadState('networkidle');
    await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running' || a.effect?.getComputedTiming().iterations === Infinity));
    const r = await new AxeBuilder({ page }).include('[role=dialog]').withTags(['wcag2a', 'wcag2aa']).analyze();
    for (const v of r.violations) if (v.impact === 'serious' || v.impact === 'critical') found.push(`${action} ${v.id} (${v.nodes.length}): ${v.nodes[0]?.target.join(' ')}`);
  }
  expect(found).toEqual([]);
});

test.describe('390 px', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  // the < 640 px card list (one open button per card, no control inside another) and the customer drawer it opens
  test('customers card list and drawer have no serious axe violations; a card opens from the keyboard', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await login(page);
    await page.goto('/customers/');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    const open = page.locator('main li button[data-card-open]');
    await expect(open.first()).toBeVisible();
    // no card is a button any more, so nothing interactive sits inside one
    await expect(page.locator('main ul [role=button]')).toHaveCount(0);
    const settle = async () => {
      await page.waitForLoadState('networkidle');
      await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running' || a.effect?.getComputedTiming().iterations === Infinity));
    };
    const serious = async (include?: string) => {
      let b = new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']);
      if (include) b = b.include(include);
      const r = await b.analyze();
      return r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id} (${v.nodes.length}): ${v.nodes[0]?.target.join(' ')}`);
    };
    await settle();
    expect(await serious()).toEqual([]);

    // the open button is named by the card title and draws its focus ring around the whole card
    const first = open.first();
    const name = (await first.getAttribute('aria-labelledby'))!.split(' ').at(-1)!;
    const title = (await page.locator(`[id="${name}"]`).innerText()).trim();
    await expect(first).toHaveAccessibleName(new RegExp(title.split('\n')[0]!.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
    await first.focus();
    await page.keyboard.press('Shift+Tab');
    await page.keyboard.press('Tab');
    await expect(first).toBeFocused();
    const card = page.locator('main li > div').first();
    expect(await card.evaluate((el) => getComputedStyle(el).outlineStyle)).toBe('solid');
    await page.keyboard.press('Enter');
    await expect(page.locator('[data-drawer-content]')).toBeVisible();
    await settle();
    expect(await serious('[role=dialog]')).toEqual([]);
  });
});
