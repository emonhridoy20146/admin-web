import { expect, test } from '@playwright/test';
import colBn from '../../src/features/collections/i18n/bn.json' with { type: 'json' };
import devBn from '../../src/features/admin-devices/i18n/bn.json' with { type: 'json' };
import { login, nav, S } from '../fixtures';

/**
 * Contract 1.102–1.103: each figure of the Collections stage split opens exactly the rows it counts (`stage`), so the
 * list's total is the figure that was clicked; a phone that reports approximate location only says so on Devices.
 */
for (const k of ['posted', 'waiting', 'problem'] as const) {
  test(`collections: the "${k}" figure opens exactly its rows, with the same total`, async ({ page }) => {
    await login(page, 'admin');
    await page.goto('/collections/?range=30d');
    const cell = page.getByTestId(`collections-stage-${k}`);
    await expect(cell).toBeVisible();
    const figure = await cell.getAttribute('data-poisha');
    await cell.click();
    await expect(page).toHaveURL(new RegExp(`stage=${k}`));
    await expect(page).not.toHaveURL(/status=/);
    await expect(page.getByTestId('collections-total')).toHaveAttribute('data-poisha', figure!);
    // the stage shows as a chip that clears it
    const chip = page.getByRole('button', { name: colBn.totalLabel.stage[k] });
    await expect(chip).toBeVisible();
    await chip.click();
    await expect(page).not.toHaveURL(/stage=/);
    await expect(page.getByTestId('collections-total-split')).toBeVisible();
  });
}

test('devices: a phone that reports approximate location only is marked', async ({ page }) => {
  await login(page, 'admin');
  await nav(page, devBn.title, S.admin);
  await expect(page.getByTestId('device-approximate').filter({ visible: true }).first()).toHaveText(devBn.approximate);
});
