import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { enableMf, login } from '../fixtures';
import bn from '../../src/features/mf-reports/i18n/bn.json' with { type: 'json' };

const n = bn.notices;
async function shot(page: import('@playwright/test').Page, name: string) {
  if (!process.env.SHOT_DIR) return;
  await page.waitForTimeout(450); // let the dialog / drawer animation finish
  await page.screenshot({ path: `${process.env.SHOT_DIR}/${name}.png` });
}

/** Ashar Alo notices (FR-MF-185/186): sent list with filters in the link, drawer with who read it, composer with live count, preview and confirm step. */
test('Microfinance notices: list, filters, drawer, compose with confirm and toast', async ({ page }) => {
  await enableMf(page);
  await login(page);
  await page.goto('/mf/notices/');
  await expect(page.getByRole('heading', { level: 1, name: n.title })).toBeVisible();
  const table = page.getByRole('table', { name: n.title });
  await expect(table.getByText('আজ বিকেলে জরুরি সভা')).toBeVisible();
  await expect(table.getByTestId('priority-urgent').first()).toBeVisible();
  await shot(page, 'list');

  // priority filter is in the link
  await page.getByRole('button', { name: n.priority.urgent, exact: true }).click();
  await expect(page).toHaveURL(/priority=urgent/);
  await expect(table.getByText('ঈদের ছুটির সূচি')).toHaveCount(0);
  await page.getByRole('button', { name: n.priority.urgent, exact: true }).click();
  await expect(page).not.toHaveURL(/priority=/);
  await page.getByRole('searchbox', { name: n.search }).fill('অ্যাপ আপডেট');
  await expect(page).toHaveURL(/q=/);
  await expect(table.getByTestId('notice-open')).toHaveCount(1);
  await page.getByRole('searchbox', { name: n.search }).fill('zzzz');
  await expect(page.getByText(n.emptyFiltered)).toBeVisible();
  await shot(page, 'empty-filtered');
  await page.getByRole('button', { name: n.clear }).click();

  // drawer: full message, audience, who has not read it
  await table.getByText('আজ বিকেলে জরুরি সভা').click();
  const drawer = page.getByTestId('notice-drawer');
  await expect(drawer).toBeVisible();
  await expect(drawer.getByText(n.recipients.title)).toBeVisible();
  await expect(drawer.getByText(n.recipients.notRead).first()).toBeVisible();
  await shot(page, 'drawer');
  await page.keyboard.press('Escape');

  // composer
  await page.getByRole('button', { name: n.new }).click();
  const dlg = page.getByRole('dialog');
  await expect(dlg.getByTestId('recipient-count')).toContainText('জন কর্মী পাবেন');
  await dlg.getByRole('button', { name: n.compose.next }).click();
  await expect(dlg.getByText(n.err.required).first()).toBeVisible();
  await dlg.getByLabel(n.compose.titleBn).fill('সোমবার প্রশিক্ষণ');
  await dlg.getByLabel(n.compose.bodyBn).fill('সোমবার সকাল ১০টায় সবাই প্রশিক্ষণে আসবেন।');
  await dlg.getByRole('radio', { name: new RegExp(n.priority.urgent) }).check({ force: true });
  await dlg.getByRole('radio', { name: new RegExp(n.mode.role) }).check({ force: true });
  await expect(dlg.getByTestId('recipient-count')).toContainText(n.compose.nobody);
  await dlg.getByRole('checkbox', { name: n.role.mf_field_staff }).click();
  await expect(dlg.getByTestId('recipient-count')).toContainText('জন কর্মী পাবেন');
  await expect(dlg.getByTestId('phone-preview')).toContainText('সোমবার প্রশিক্ষণ');
  await shot(page, 'composer');
  await dlg.getByRole('button', { name: n.compose.next }).click();
  const confirm = page.getByRole('dialog');
  await expect(confirm.getByRole('heading', { name: /জন কর্মীকে পাঠাবেন\?/ })).toBeVisible();
  await shot(page, 'confirm');
  await confirm.getByRole('button', { name: /জনকে পাঠান/ }).click();
  await expect(page.getByText(/জন কর্মীকে নোটিশ পাঠানো হয়েছে/)).toBeVisible();
  await expect(page.getByRole('dialog').getByText('সোমবার প্রশিক্ষণ').first()).toBeVisible();
  await shot(page, 'sent');
});

test('Microfinance notices: list, drawer and composer have no serious axe violations', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await enableMf(page);
  await login(page);
  const serious = async () => (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()).violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id}: ${v.nodes[0]?.target.join(' ')}`);
  const settled = () => page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running' || a.effect?.getComputedTiming().iterations === Infinity));
  await page.goto('/mf/notices/');
  await expect(page.getByTestId('priority-urgent').first()).toBeVisible();
  await settled();
  expect(await serious()).toEqual([]);
  await page.locator('[data-testid=notice-open]:visible').first().click();
  await expect(page.getByTestId('notice-drawer').getByText(n.recipients.notRead).first()).toBeVisible();
  await settled();
  expect(await serious()).toEqual([]);
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: n.new }).click();
  const dlg = page.getByRole('dialog');
  await expect(dlg.getByTestId('recipient-count')).toBeVisible();
  await dlg.getByRole('radio', { name: new RegExp(n.mode.staff) }).check({ force: true });
  await expect(dlg.getByRole('checkbox').first()).toBeVisible();
  await settled();
  expect(await serious()).toEqual([]);
});
