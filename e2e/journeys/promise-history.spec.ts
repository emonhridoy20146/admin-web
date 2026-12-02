import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator, type Page } from '@playwright/test';
import commonBn from '../../src/shared/i18n/common.bn.json' with { type: 'json' };
import custBn from '../../src/features/customers/i18n/bn.json' with { type: 'json' };
import promBn from '../../src/features/promises/i18n/bn.json' with { type: 'json' };
import dashBn from '../../src/features/dashboard/i18n/bn.json' with { type: 'json' };
import { login, S, submenu, unfold } from '../fixtures';

/**
 * FR-W-078 (owner request 2026-11-30; contract 1.54.0, field-api FR-PRM-007 / ADR-072): promise history and the
 * broken-promise list. A customer is in the list while the latest promise is broken (nothing paid) or partly kept
 * ("আংশিক") and not paid since, from any month, until they pay or make a new promise. Checked at 390 and 1440 px with axe.
 */
const BN = '০১২৩৪৫৬৭৮৯';
const bnNum = (n: number) => String(n).replace(/\d/g, (d) => BN[Number(d)]!);
const fromBn = (s: string) => Number(s.replace(/[০-৯]/g, (d) => String(BN.indexOf(d))).replace(/\D/g, ''));

async function settle(page: Page) {
  await page.waitForLoadState('networkidle');
  await page.mouse.move(1, 1);
  await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running' || a.effect?.getComputedTiming().iterations === Infinity));
}
async function axe(page: Page) {
  await settle(page);
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
  expect(r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
}
/** Rows of the visible list: the table at ≥ 640 px, the cards below. */
const rowsOf = (page: Page, width: number, scope?: Locator): Locator => (width < 640 ? (scope ?? page).locator('ul.sm\\:hidden > li') : (scope ?? page).locator('table tbody tr'));
/** The count on a tab or chip, once it has loaded. */
async function countOn(el: Locator): Promise<number> {
  await expect(el).toHaveText(/[০-৯]+\+?$/);
  return fromBn((await el.textContent()) ?? '');
}
/** A visible promise marker (the table and the card list are both rendered; one is hidden by width). */
const shownMarks = (scope: Page | Locator) => scope.getByTestId('promise-mark').filter({ visible: true });

for (const width of [390, 1440]) {
  test.describe(`promise history at ${width} px`, () => {
    test.use({ viewport: { width, height: width < 640 ? 844 : 900 } });

    test('Promises opens on Broken: counts on the tabs and the sidebar, red ×N / orange আংশিক markers, follow up from a row', async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      // the mock seed is relative to "now": pin the day the journey was written for (CLAUDE.md §6)
      await page.clock.setFixedTime(new Date('2026-11-30T12:00:00+06:00'));
      await login(page);
      await page.goto('/promises/');
      const tabs = page.getByRole('tablist', { name: promBn.tabs.label });
      const broken = tabs.getByRole('tab', { name: new RegExp(`^${promBn.tabs.broken}`) });
      await expect(broken).toHaveAttribute('aria-selected', 'true');
      await expect(broken).toHaveText(new RegExp(`^${promBn.tabs.broken}[০-৯]+$`));
      const n = await countOn(broken);
      expect(n).toBeGreaterThan(1);
      for (const k of ['today', 'upcoming'] as const) await expect(tabs.getByRole('tab', { name: new RegExp(`^${promBn.tabs[k]}`) })).toHaveText(new RegExp(`^${promBn.tabs[k]}[০-৯]+\\+?$`));

      // the sidebar's Promises item carries the same count (desktop sidebar; the phone menu shows it too)
      if (width >= 1024) {
        const menu = page.getByRole('navigation').first();
        await unfold(menu, S.field);
        await expect(submenu(menu, S.field).getByRole('link', { name: `${promBn.title} ${bnNum(Math.min(n, 99))}` })).toBeVisible();
      }

      const rows = rowsOf(page, width);
      await expect(rows).toHaveCount(Math.min(n, 50));
      const marks = shownMarks(page);
      await expect(marks.first()).toBeVisible();
      // every row is broken or partly kept; both kinds are there, and someone broke more than once (×N)
      for (const s of await marks.evaluateAll((els) => els.map((e) => e.getAttribute('data-status')))) expect(['promise_broken', 'promise_partial']).toContain(s);
      await expect(page.locator('[data-testid=promise-mark][data-status=promise_broken]').filter({ visible: true }).first()).toContainText(commonBn.status.promise_broken);
      await expect(page.locator('[data-testid=promise-mark][data-status=promise_partial]').filter({ visible: true }).first()).toContainText(commonBn.status.promise_partial);
      await expect(marks.filter({ hasText: /×[২-৯]/ }).first()).toBeVisible();
      await axe(page);

      // follow up the first row: a new promise takes the customer off the list (not optimistic: after the server says so)
      const first = rows.first();
      await first.getByTestId('broken-follow-up').click();
      const dlg = page.getByRole('dialog', { name: promBn.followUp.title });
      await expect(dlg).toBeVisible();
      await dlg.locator('input[type=number]').fill('1500');
      await dlg.getByRole('button', { name: new RegExp(promBn.followUp.confirm) }).click();
      await expect(dlg).toBeHidden();
      await expect(broken).toHaveText(`${promBn.tabs.broken}${bnNum(n - 1)}`);
      await expect(rows).toHaveCount(Math.min(n - 1, 50));

      // Today and Upcoming load their own lists
      await tabs.getByRole('tab', { name: new RegExp(`^${promBn.tabs.upcoming}`) }).click();
      await expect(page).toHaveURL(/tab=upcoming/);
      await expect(page.getByText(promBn.tabs.upcomingHint)).toBeVisible();
      // upcoming = open promises from tomorrow on
      await expect(page.getByRole('tabpanel').getByText(promBn.status.open, { exact: true }).filter({ visible: true }).first()).toBeVisible();
      await axe(page);
    });

    test('a broken row opens its chain; the customer page has the Promise history tab: now, this month, the full list with filters', async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await login(page);
      await page.goto('/promises/?tab=broken');
      await expect(shownMarks(page).first()).toBeVisible();
      const rows = rowsOf(page, width);
      if (width < 640) await rows.first().locator('button[data-card-open]').click();
      else await rows.first().click({ position: { x: 8, y: 8 } });
      const drawer = page.getByRole('dialog');
      await expect(drawer.getByTestId('promise-mark')).toBeVisible();
      await expect(drawer.getByRole('list', { name: promBn.chain.title })).toBeVisible();
      await expect(drawer.getByRole('button', { name: promBn.followUp.action })).toBeVisible();
      await axe(page);
      await drawer.getByRole('link', { name: promBn.broken.openHistory }).click();
      await expect(page).toHaveURL(/\/customers\/[^/]+\/\?tab=promises/);

      const tab = page.getByTestId('promise-history');
      await expect(tab.getByTestId('promise-now').getByTestId('promise-mark')).toHaveAttribute('data-status', /promise_(broken|partial)/);
      for (const k of ['made', 'kept', 'partial', 'broken'] as const) await expect(tab.getByTestId(`promise-month-${k}`)).toContainText(promBn.history.month[k]);
      const list = rowsOf(page, width, tab);
      await expect(tab.getByTestId('history-status').filter({ visible: true }).first()).toBeVisible();
      const all = await list.count();
      expect(all).toBeGreaterThanOrEqual(1);
      // newest made first, with its status; a broken one shows in red, a partly kept one in orange
      await expect(tab.getByTestId('history-status').filter({ visible: true }).first()).toBeVisible();
      await axe(page);

      // a promised-date window with nothing in it, then clear
      await tab.getByLabel(promBn.history.from).fill('2030-01-01');
      await expect(tab.getByText(promBn.history.emptyFiltered)).toBeVisible();
      await tab.getByRole('button', { name: promBn.history.clear }).click();
      await expect(list).toHaveCount(all);

      // a row opens the promise with its chain and who took it
      if (width < 640) await list.first().locator('button[data-card-open]').click();
      else await list.first().click({ position: { x: 8, y: 8 } });
      await expect(page).toHaveURL(/promise=/);
      await expect(page.getByRole('dialog').getByRole('list', { name: promBn.chain.title })).toBeVisible();
      await axe(page);
    });

    test('customers and map: "Promise broken" chip with its count; dashboard number opens the list; paid earlier + new promise is not "done"', async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      // the mock seed is relative to "now": pin the day the journey was written for (CLAUDE.md §6)
      await page.clock.setFixedTime(new Date('2026-11-30T12:00:00+06:00'));
      await login(page);
      await page.goto('/promises/');
      const n = await countOn(page.getByRole('tab', { name: new RegExp(`^${promBn.tabs.broken}`) }));

      await page.goto('/customers/');
      const chip = page.getByRole('button', { name: new RegExp(`^${custBn.filters.promise_broken}`) });
      await expect(chip).toHaveText(`${custBn.filters.promise_broken}${bnNum(n)}`);
      await chip.click();
      await expect(page).toHaveURL(/filter=promise_broken/);
      await expect(page.getByTestId('customer-total')).toHaveText(custBn.total.replace('{{n}}', bnNum(n)));
      const rows = rowsOf(page, width);
      await expect(rows).toHaveCount(n);
      // the promise marker leads the status cell
      for (const s of await rows.evaluateAll((els) => els.map((e) => e.querySelector('[data-testid=promise-mark]')?.getAttribute('data-status')))) expect(['promise_broken', 'promise_partial']).toContain(s);
      await axe(page);

      // paid earlier this month and a new open promise: the open promise leads and the paid mark is muted (not "done")
      await page.goto('/customers/?paid=yes&size=500');
      const muted = rows.filter({ has: page.locator('[data-mark=paid][data-muted=true]') }).first();
      await expect(muted).toBeVisible();
      await expect(muted.getByTestId('promise-mark')).toHaveAttribute('data-status', 'promise_open');
      await expect(muted.locator('[data-mark=promise]')).toHaveAttribute('data-on', 'true');

      await page.goto('/map/');
      await expect(page.getByRole('button', { name: new RegExp(`^${custBn.filters.promise_broken}`) })).toHaveText(`${custBn.filters.promise_broken}${bnNum(n)}`);

      await page.goto('/');
      const dash = page.getByTestId('dash-promise-broken');
      await expect(dash).toContainText(dashBn.period.customersBroken);
      await expect(dash).toContainText(bnNum(n));
      await dash.click();
      await expect(page).toHaveURL(/\/promises\/\?tab=broken/);
      await expect(page.getByRole('tab', { name: new RegExp(`^${promBn.tabs.broken}`) })).toHaveAttribute('aria-selected', 'true');
    });
  });
}
