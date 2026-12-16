import { expect, type Locator, type Page } from '@playwright/test';
import authBn from '../src/features/auth/i18n/bn.json' with { type: 'json' };
import shellBn from '../src/features/shell/i18n/bn.json' with { type: 'json' };
import commonBn from '../src/shared/i18n/common.bn.json' with { type: 'json' };

const commonBnErp = commonBn.erp;

/** Sidebar section names (FR-W-069, FR-W-075), Bangla: `nav(page, pageName, S.customers)`. */
export const S = shellBn.sections;

export const PASSWORD = 'Demo@2026';

/** Signs in with a demo account (mock mode) and waits for the shell. */
export async function login(page: Page, username = 'admin', password = PASSWORD) {
  await page.goto('/login/');
  await page.getByLabel(authBn.username).fill(username);
  await page.locator('input[autocomplete=current-password]').fill(password);
  await page.getByRole('button', { name: authBn.submit }).click();
  await page.waitForURL((u) => !u.pathname.startsWith('/login'));
}

/** The whole label, optionally followed by its count ("ইনবক্স ১২"), so "কর্মী" does not also match "কর্মীদের কাজ". */
export function labelRe(name: string | RegExp) {
  return typeof name === 'string' ? new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}( [০-৯0-9,]+\\+?)?$`) : name;
}

/** A sidebar link by name, Howlader pages only: the Microfinance block has pages with the same names (Visits, Reports ...). */
export function howladerLink(page: Page, scope: Locator, name: string | RegExp) {
  return scope.getByRole('link', { name: labelRe(name) }).and(page.locator('a:not([href^="/mf/"])'));
}

/** The submenu (list of pages) of a sidebar section (FR-W-075), by its Bangla section name. */
export function submenu(root: Locator, section: string) {
  return root.getByRole('list', { name: shellBn.sections.tabs.replace('{{section}}', section), exact: true });
}

/** Unfolds a sidebar section's submenu if it is folded (FR-W-075). Single-page sections have no heading. */
export async function unfold(scope: Locator, section: string) {
  const heading = scope.getByRole('button', { name: labelRe(section) });
  if ((await heading.count()) && (await heading.getAttribute('aria-expanded')) === 'false') await heading.click();
}

/**
 * Client-side navigation through the sidebar keeps the in-browser mock database (a full reload re-seeds it).
 * FR-W-075: most pages sit in a sidebar section's submenu; pass the section (`S.customers`) to unfold it first if it
 * is folded. Without a section, `name` is a page link anywhere in the sidebar.
 */
export async function nav(page: Page, name: string | RegExp, section?: string) {
  const menu = page.getByRole('navigation').first();
  if (section) await unfold(menu, section);
  const scope = section && (await submenu(menu, section).count()) ? submenu(menu, section) : menu;
  await howladerLink(page, scope, name).first().click();
  if (typeof name === 'string') await expect(page.getByRole('heading', { level: 1 })).toHaveText(name);
}

/** Opens another page from the sidebar (FR-W-075: pages of a section are its submenu items). */
export async function tab(page: Page, name: string) {
  await howladerLink(page, page.getByRole('navigation').first(), name).first().click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(name);
}

export async function expectNoTokenInStorage(page: Page) {
  const dump = await page.evaluate(() => JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage }));
  expect(dump).not.toMatch(/eyJ[\w-]+\.[\w-]+\.[\w-]+/); // no JWT
  expect(dump.toLowerCase()).not.toContain('accesstoken');
}

/** Fills the shared ReasonDialog and confirms with the given button label. */
export async function confirmWithReason(page: Page, reason: string, confirm: string | RegExp, opts: { double?: boolean } = {}) {
  const dialog = page.getByRole('dialog');
  await dialog.locator('textarea').fill(reason);
  const btn = dialog.getByRole('button', { name: confirm });
  if (opts.double) await btn.dblclick();
  else await btn.click();
  await expect(dialog).toBeHidden();
}

/** Picks a preset of the shared date filter (FR-W-063), by its Bangla label (e.g. commonBn.range['7d']). */
export async function pickRange(page: Page, label: string) {
  // a list page re-mounts its filter bar once its first data lands, which closes a popover opened a moment earlier
  // (seen on slow CI runners): open it again and pick, as a person would, until the preset has been taken
  await expect(async () => {
    if (!(await page.getByRole('dialog').isVisible())) await page.getByTestId('date-range').click();
    await page.getByRole('dialog').getByRole('button', { name: new RegExp(`^${label}`) }).click({ timeout: 3_000 });
  }).toPass({ timeout: 30_000 });
  await expect(page.getByTestId('date-range')).toContainText(label);
}

/** Opens the header ERP freshness chip's panel (FR-W-077) and returns it. */
export async function openErpPanel(page: Page) {
  const panel = page.getByRole('dialog', { name: commonBnErp.panelTitle });
  if (!(await panel.isVisible())) await page.getByTestId('erp-chip').click();
  await expect(panel).toBeVisible();
  return panel;
}

/** Turns the Microfinance master flag on in the mock for this page (the shared mock keeps it off, like the real default). */
export async function enableMf(page: Page) {
  await page.addInitScript(() => localStorage.setItem('fos-mock-mf', '1'));
}

/** How a `DateInput` shows an ISO day in the Bangla UI: `DD/MM/YYYY` in Bangla digits. */
export function dmyBn(iso: string): string {
  return `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`.replace(/\d/g, (c) => '০১২৩৪৫৬৭৮৯'[Number(c)]!);
}
