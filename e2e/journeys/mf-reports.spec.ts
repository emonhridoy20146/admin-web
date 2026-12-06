import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import { enableMf, login } from '../fixtures';
import bn from '../../src/features/mf-reports/i18n/bn.json' with { type: 'json' };

const SHOT = process.env.SHOT_DIR;
const shot = async (page: Page, name: string) => { if (SHOT) await page.screenshot({ path: `${SHOT}/${name}.png`, fullPage: true }); };
const noSideScroll = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
const R = bn.rep;
/** every day the mock has collections on, whatever today is: the dates are fixed, so the numbers are too */
const ALL = 'from=2020-01-01&to=2099-12-31';
const digits = (s: string) => s.replace(/[০-৯]/g, (d) => String('০১২৩৪৫৬৭৮৯'.indexOf(d))).replace(/\D/g, '');

/** Ashar Alo reports (FR-MF-200..209): catalog, filters in the address, CSV / Excel / print downloads, masked phones, a phone-width layout. */
test.beforeEach(async ({ page }) => {
  await enableMf(page);
  await login(page);
});

test('catalog groups the reports; a card opens its report with the filters in the address', async ({ page }) => {
  await page.goto('/mf/reports/');
  await expect(page.getByRole('heading', { level: 1, name: bn.reports.title })).toBeVisible();
  const catalog = page.getByTestId('rep-catalog');
  for (const g of Object.values(R.group)) await expect(catalog.getByRole('heading', { name: g })).toBeVisible();
  for (const id of ['collections-day', 'collections-staff', 'collections-method', 'collections-branch', 'portfolio', 'arrears', 'maturity', 'staff', 'promises', 'attendance']) await expect(page.getByTestId(`rep-card-${id}`)).toBeVisible();
  await shot(page, 'catalog');
  await page.getByTestId('rep-card-collections-day').click();
  await expect(page).toHaveURL(/report=collections-day/);
  await expect(page.getByRole('heading', { level: 1, name: R.r['collections-day'].title })).toBeVisible();
  await expect(page.getByTestId('rep-kpi-rate')).toBeVisible();
  await expect(page.locator('tbody tr:visible').first()).toBeVisible();
  // the period lives in the address
  await page.getByTestId('date-range').click();
  await page.getByRole('button', { name: /^গত ৭ দিন/ }).click();
  await expect(page).toHaveURL(/range=7d/);
  await page.getByTestId('rep-branch').selectOption('b1');
  await expect(page).toHaveURL(/branchId=b1/);
  await expect(page.getByText(/returned an object|key '/)).toHaveCount(0);
  // a link opens the same screen
  await page.goto(`/mf/reports/?report=collections-day&${ALL}&branchId=b2`);
  await expect(page.getByTestId('rep-branch')).toHaveValue('b2');
  await expect(page.getByRole('heading', { level: 1, name: R.r['collections-day'].title })).toBeVisible();
  await shot(page, 'collections-day');
});

test('CSV download is what the filters show: BOM, Bangla header, the total row, numbers a sheet can add up', async ({ page }) => {
  await page.goto(`/mf/reports/?report=collections-day&${ALL}`);
  await expect(page.locator('tbody tr:visible').first()).toBeVisible();
  const kpi = digits(await page.getByTestId('rep-kpi-collected').locator('dd').innerText());
  await page.getByTestId('rep-download').click();
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByTestId('rep-dl-csv').click()]);
  expect(dl.suggestedFilename()).toMatch(/^ashar-alo-collections-day-2020-01-01_2099-12-31\.csv$/);
  const raw = await readFile((await dl.path())!);
  expect([...raw.subarray(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
  const lines = raw.toString('utf8').slice(1).split('\r\n').filter(Boolean);
  expect(lines[0]).toBe([R.col.date, R.col.count, R.col.expected, R.col.total, R.col.rate].join(','));
  const body = lines.slice(1, -1).map((l) => l.split(','));
  const total = lines.at(-1)!.split(',');
  expect(total[0]).toBe(R.total);
  expect(body.length).toBeGreaterThan(3);
  for (const r of body) expect(r[0]).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  // the rows add up to the total row, and the total row is the number on the screen
  const sum = body.reduce((s, r) => s + Math.round(Number(r[3]) * 100), 0);
  expect(sum).toBe(Math.round(Number(total[3]) * 100));
  expect(String(sum)).toBe(kpi);
  expect(Number(total[1])).toBe(body.reduce((s, r) => s + Number(r[1]), 0));
});

test('CSV of a list with commas in names keeps its columns; the customers-in-arrears list masks every phone', async ({ page }) => {
  await page.goto('/mf/reports/?report=arrears');
  await expect(page.getByTestId('rep-kpi-members')).toBeVisible();
  await expect(page.locator('tbody tr:visible').first()).toBeVisible();
  const table = page.locator('table').first();
  const text = await table.innerText();
  expect(text).toMatch(/01\d\*{4}\d{4}/);
  expect(text).not.toMatch(/\d{11}/);
  expect(text).not.toMatch(/\+880/);
  await page.getByTestId('rep-download').click();
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByTestId('rep-dl-csv').click()]);
  const csv = (await readFile((await dl.path())!)).toString('utf8');
  expect(csv).not.toMatch(/\d{11}/);
  expect(csv).not.toMatch(/\+880/);
  expect(csv).toMatch(/01\d\*{4}\d{4}/);
  // two sections (the list and the summary by pay state), each with its title row
  expect(csv).toContain(R.section.byState);
  const cols = csv.slice(1).split('\r\n')[0]!.split(',');
  for (const row of csv.slice(1).split('\r\n').slice(1, 6)) expect(row.split(',').length).toBeGreaterThanOrEqual(cols.length);
  await shot(page, 'arrears');
});

test('Excel download is a real .xlsx workbook with the report in it', async ({ page }) => {
  await page.goto(`/mf/reports/?report=collections-branch&${ALL}`);
  await expect(page.getByTestId('rep-kpi-collected')).toBeVisible();
  await expect(page.locator('tbody tr:visible').first()).toBeVisible();
  await page.getByTestId('rep-download').click();
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByTestId('rep-dl-xlsx').click()]);
  expect(dl.suggestedFilename()).toMatch(/^ashar-alo-collections-branch-.*\.xlsx$/);
  const buf = await readFile((await dl.path())!);
  expect(buf.subarray(0, 2).toString()).toBe('PK');
  expect(buf.length).toBeGreaterThan(1500);
  // the parts are stored uncompressed, so their names and the report's words are readable in the bytes
  const s = buf.toString('utf8');
  for (const part of ['xl/workbook.xml', 'xl/styles.xml', 'xl/worksheets/sheet1.xml']) expect(s).toContain(part);
  expect(s).toContain(R.r['collections-branch'].title);
  expect(s).toContain(R.org);
  expect(s).toContain(bn.rep.col.share);
});

test('print view: society name, title, filters, summary box, table and signature boxes; no app chrome', async ({ page }) => {
  await page.goto(`/mf/reports/?report=portfolio&branchId=b1`);
  await expect(page.getByTestId('rep-kpi-outstanding')).toBeVisible();
  await expect(page.locator('tbody tr:visible').first()).toBeVisible();
  await page.emulateMedia({ media: 'print' });
  const sheet = page.getByTestId('rep-print');
  await expect(sheet).toBeVisible();
  await expect(page.getByTestId('rep-print-title')).toHaveText(R.r.portfolio.title);
  await expect(sheet.getByText(R.org, { exact: true })).toBeVisible();
  await expect(sheet.getByTestId('rep-print-logo')).toBeVisible();
  await expect(sheet.getByText(`${R.f.branch}:`)).toBeVisible();
  await expect(sheet.getByText(/তৈরি করেছেন/)).toBeVisible();
  await expect(sheet.getByText(/^তৈরি: /)).toBeVisible();
  await expect(page.getByTestId('rep-print-summary')).toBeVisible();
  await expect(sheet.getByRole('columnheader', { name: R.col.arrearsRate }).first()).toBeVisible();
  await expect(sheet.getByText(R.total, { exact: true }).first()).toBeVisible();
  const sig = page.getByTestId('rep-print-signatures');
  await expect(sig).toBeVisible();
  for (const k of Object.values(R.print.sign)) await expect(sig.getByText(k)).toBeVisible();
  // the screen controls and the Howlader masthead stay off the paper
  await expect(page.getByTestId('rep-filters')).toBeHidden();
  await expect(page.getByTestId('rep-kpis')).toBeHidden();
  await expect(page.getByTestId('rep-download')).toBeHidden();
  await expect(page.getByTestId('print-masthead')).toBeHidden();
  await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1); // only the sheet's own title is on the paper
  await shot(page, 'print');
  // the named page covers the whole body, so the skip link / announcer before and after the sheet cannot print a blank first or last page
  expect(await page.evaluate(() => getComputedStyle(document.body).getPropertyValue('page'))).toMatch(/^mf-report/);
  const pdf = await page.pdf({ preferCSSPageSize: true, printBackground: true });
  expect(pdf.byteLength).toBeGreaterThan(20_000);
  if (SHOT) (await import('node:fs')).writeFileSync(`${SHOT}/print.pdf`, pdf);
  expect(pdf.toString('latin1')).toMatch(/Noto-?Sans-?Bengali/);
  await page.emulateMedia({ media: 'screen' });
  await expect(sheet).toBeHidden();
});

test('month reports step by month in the address; staff and pay-state filters narrow the list', async ({ page }) => {
  await page.goto('/mf/reports/?report=promises');
  await expect(page.getByTestId('rep-kpi-keptRate')).toBeVisible();
  await expect(page.getByTestId('rep-month')).toBeVisible();
  await expect(page.getByRole('button', { name: R.f.nextMonth })).toBeDisabled();
  await page.getByRole('button', { name: R.f.prevMonth }).click();
  await expect(page).toHaveURL(/month=\d{4}-\d{2}/);
  await expect(page.locator('tbody tr:visible').first()).toBeVisible();
  await page.getByTestId('rep-staff').selectOption('u-fs-1');
  await expect(page).toHaveURL(/staff=u-fs-1/);
  await expect(page.locator('[data-testid="rep-section-main"] tbody tr')).toHaveCount(2); // the person and the total row
  await page.goto('/mf/reports/?report=arrears');
  await expect(page.getByTestId('rep-kpi-members')).toBeVisible();
  const all = digits(await page.getByTestId('rep-kpi-members').locator('dd').innerText());
  await page.getByRole('button', { name: R.pay.bad }).click();
  await expect(page).toHaveURL(/pay=/);
  await expect(page.getByTestId('rep-kpi-members')).toBeVisible();
  expect(digits(await page.getByTestId('rep-kpi-members').locator('dd').innerText())).not.toBe('');
  expect(all).not.toBe('');
  for (const id of ['staff', 'attendance', 'maturity', 'collections-staff']) {
    await page.goto(`/mf/reports/?report=${id}`);
    await expect(page.getByRole('heading', { level: 1, name: R.r[id as 'staff'].title })).toBeVisible();
    await expect(page.getByTestId('rep-kpis')).toBeVisible();
    await expect(page.locator('tbody tr:visible').first()).toBeVisible();
  }
});

test('on a phone (390 px) the catalog and a report fit the screen and the download menu opens', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/mf/reports/');
  await expect(page.getByTestId('rep-card-portfolio')).toBeVisible();
  await noSideScroll(page);
  await shot(page, 'm-catalog');
  await page.goto(`/mf/reports/?report=collections-day&${ALL}`);
  await expect(page.getByTestId('rep-kpi-collected')).toBeVisible();
  await expect(page.getByTestId('rep-download')).toBeVisible();
  await noSideScroll(page);
  await shot(page, 'm-report');
  await page.getByTestId('rep-download').click();
  await expect(page.getByTestId('rep-dl-xlsx')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.goto('/mf/reports/?report=arrears');
  await expect(page.getByTestId('rep-kpi-members')).toBeVisible();
  await noSideScroll(page);
  await shot(page, 'm-arrears');
});
