import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import commonBn from '../../src/shared/i18n/common.bn.json' with { type: 'json' };
import shellBn from '../../src/features/shell/i18n/bn.json' with { type: 'json' };
import custBn from '../../src/features/customers/i18n/bn.json' with { type: 'json' };
import systemBn from '../../src/features/system/i18n/bn.json' with { type: 'json' };
import { login, nav, openErpPanel, S } from '../fixtures';

// FR-W-077 (contract 1.56.0, ADR-W34): the header ERP freshness chip, scoped force syncs and refetch without reload.

type Body = Record<string, unknown>;

/**
 * The mock answers in the page (MSW service worker), so Playwright sees no request body. Record the bodies of
 * `POST /system/erp-sync` in the page instead: the app calls `globalThis.fetch` with a `Request`.
 */
async function recordSyncBodies(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as { __erpSync: unknown[] };
    w.__erpSync = [];
    const orig = window.fetch.bind(window);
    window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
      const req = input instanceof Request ? input : new Request(input, init);
      if (req.method === 'POST' && /\/system\/erp-sync$/.test(new URL(req.url).pathname)) {
        const text = await req.clone().text();
        w.__erpSync.push(text ? JSON.parse(text) : {});
      }
      return orig(input, init);
    };
  });
}
const syncBodies = (page: Page) => page.evaluate(() => (window as unknown as { __erpSync: Body[] }).__erpSync);
/** Waits for a recorded sync body that passes `pred` and returns it. */
async function syncBody(page: Page, pred: (b: Body) => boolean): Promise<Body> {
  await expect.poll(async () => (await syncBodies(page)).some(pred), { timeout: 15_000 }).toBe(true);
  return (await syncBodies(page)).find(pred)!;
}

async function seriousAxe(page: Page, include?: string) {
  const b = new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']);
  const r = await (include ? b.include(include) : b).analyze();
  expect(r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id}: ${v.nodes[0]?.target.join(' ')}`)).toEqual([]);
}

test('chip: "ERP sync: … আগে" in the fresh colour with the webhook on; the panel shows push, pending and problems', async ({ page }) => {
  await login(page);
  const chip = page.getByTestId('erp-chip');
  await expect(chip).toHaveAttribute('data-level', 'ok');
  await expect(chip).toContainText(/^ERP sync: .*মিনিট আগে/);
  await expect(chip).toHaveAccessibleName(new RegExp(commonBn.erp.webhookOn));
  const panel = await openErpPanel(page);
  await expect(panel.getByRole('heading', { name: commonBn.erp.panelTitle })).toBeVisible();
  const facts = panel.getByTestId('erp-panel-facts');
  await expect(facts.getByText(commonBn.erp.lastWebhook)).toBeVisible();
  await expect(facts.getByText(commonBn.erp.webhookOn)).toBeVisible();
  await expect(facts.getByText(commonBn.erp.pendingNone)).toBeVisible();
  await expect(panel.getByTestId('erp-errors')).toContainText('customers: ERP 500');
  await expect(panel.getByRole('button', { name: commonBn.erp.syncAria })).toContainText(commonBn.erp.syncNow);
  await seriousAxe(page, '[role=dialog]');
});

test('17 hours behind: the chip turns red and the page queues one light fallback run (wait: false)', async ({ page }) => {
  await page.addInitScript(() => ((window as unknown as { __FOS_MOCK_ERP_LAG_MIN: number }).__FOS_MOCK_ERP_LAG_MIN = 17 * 60));
  await recordSyncBodies(page);
  await login(page);
  await expect(page.getByTestId('erp-chip')).toHaveAttribute('data-level', 'danger');
  await syncBody(page, (b) => b.wait === false);
  expect((await syncBodies(page)).filter((b) => b.wait === false)).toHaveLength(1);
  const panel = await openErpPanel(page);
  await expect(panel.getByTestId('erp-panel-facts')).toContainText(commonBn.erp.pendingRuns.replace('{{n}}', '১'));
});

test('sync all from the panel: pulls until done, the chip turns fresh and the customers list refetches without reload', async ({ page }) => {
  await page.addInitScript(() => ((window as unknown as { __FOS_MOCK_ERP_LAG_MIN: number }).__FOS_MOCK_ERP_LAG_MIN = 90));
  await login(page);
  await nav(page, custBn.title, S.customers);
  await expect(page.locator('tbody tr a').first()).toBeVisible();
  await expect(page.getByTestId('erp-chip')).toHaveAttribute('data-level', 'danger');
  const panel = await openErpPanel(page);
  const relist = page.waitForRequest((r) => r.method() === 'GET' && new URL(r.url()).pathname.endsWith('/customers'), { timeout: 15_000 });
  await panel.getByRole('button', { name: commonBn.erp.syncAria }).click();
  await expect(page.getByText(/ERP থেকে সিঙ্ক হয়েছে: .* জন গ্রাহকের তথ্য হালনাগাদ/)).toBeVisible();
  await relist;
  await expect(page.getByTestId('erp-chip')).toHaveAttribute('data-level', 'ok');
});

test('"এই branch sync" from the branch switcher syncs only that branch and shows progress in the panel', async ({ page }) => {
  await recordSyncBodies(page);
  await login(page);
  await page.getByRole('button', { name: new RegExp(`^${shellBn.branch}:`) }).click();
  await page.getByRole('menuitem', { name: /বরিশাল সদর/ }).click();
  await expect(page).toHaveURL(/branch=/);
  await page.getByRole('button', { name: new RegExp(`^${shellBn.branch}:`) }).click();
  await page.getByRole('menuitem', { name: commonBn.erp.syncBranch }).click();
  const body = await syncBody(page, (b) => typeof b.branchId === 'string');
  expect(body).toMatchObject({ wait: true });
  expect(body.customerId).toBeUndefined();
  await expect(page.getByRole('dialog', { name: commonBn.erp.panelTitle })).toBeVisible();
  await expect(page.getByText(/ERP থেকে সিঙ্ক হয়েছে: .* জন গ্রাহকের তথ্য হালনাগাদ/)).toBeVisible();
  // the panel offers the same branch sync, named
  await expect(page.getByRole('dialog').getByRole('button', { name: /এই branch sync \(বরিশাল সদর\)/ })).toBeEnabled();
});

test('customer drawer: "ERP থেকে আবার আনো" fetches that one customer (wait: true) and refetches it', async ({ page }) => {
  await recordSyncBodies(page);
  await login(page, 'manager');
  await nav(page, custBn.title, S.customers);
  await expect(page.locator('tbody tr a').first()).toBeVisible();
  await page.locator('tbody tr').first().click();
  const drawer = page.getByRole('dialog');
  const btn = drawer.getByRole('button', { name: custBn.refresh });
  await expect(btn).toBeVisible();
  const refetch = page.waitForRequest((r) => r.method() === 'GET' && /\/customers\/[0-9a-f]+$/.test(new URL(r.url()).pathname), { timeout: 15_000 });
  await btn.click();
  const body = await syncBody(page, (b) => typeof b.customerId === 'string');
  expect(body).toMatchObject({ wait: true });
  await refetch;
  await expect(page.getByText(custBn.refreshed)).toBeVisible();
  await seriousAxe(page, '[role=dialog]');
});

test('customer page: the same button, and a viewer (no erp.sync) gets the read-only ERP dot instead of the chip', async ({ page }) => {
  await recordSyncBodies(page);
  await login(page, 'manager');
  await nav(page, custBn.title, S.customers);
  await expect(page.locator('tbody tr a').first()).toBeVisible();
  await page.locator('tbody tr').first().click();
  await page.getByRole('dialog').getByRole('link', { name: custBn.openFull }).click();
  await expect(page).toHaveURL(/\/customers\/[0-9a-f]+\/$/);
  await page.getByRole('button', { name: custBn.refresh }).click();
  await syncBody(page, (b) => typeof b.customerId === 'string');
  await expect(page.getByText(custBn.refreshed)).toBeVisible();

  await page.context().clearCookies();
  const viewer = await page.context().newPage();
  await login(viewer, 'viewer');
  await expect(viewer.getByTestId('erp-chip')).toHaveCount(0);
  await expect(viewer.getByRole('button', { name: new RegExp(`^${shellBn.erpPanel}`) })).toBeVisible();
});

test('system health shows whether the ERP webhook is on and when it last pushed', async ({ page }) => {
  await login(page);
  await page.goto('/admin/system/');
  await expect(page.getByRole('heading', { level: 1, name: systemBn.title })).toBeVisible();
  await expect(page.getByTestId('health-webhook')).toContainText(/^চালু · শেষ push .*আগে$/);
});
