import { expect, test } from '@playwright/test';
import authBn from '../../src/features/auth/i18n/bn.json' with { type: 'json' };
import visitsBn from '../../src/features/visits/i18n/bn.json' with { type: 'json' };
import { PASSWORD } from '../fixtures';

async function signIn(page: import('@playwright/test').Page) {
  await page.getByLabel(authBn.username).fill('manager');
  await page.locator('input[autocomplete=current-password]').fill(PASSWORD);
  await page.getByRole('button', { name: authBn.submit }).click();
}

/** Study 2026-12-12: `next` is written by whoever made the link, so only a page of this panel is followed. */
test('login never follows a `next` that points outside the panel', async ({ page }) => {
  for (const bad of ['https://example.com/phish', '//example.com/phish', '/\\example.com']) {
    await page.goto(`/login/?next=${encodeURIComponent(bad)}`);
    await signIn(page);
    await page.waitForURL((u) => !u.pathname.startsWith('/login'));
    expect(new URL(page.url()).host).not.toContain('example.com');
    expect(new URL(page.url()).pathname).toBe('/');
    await page.context().clearCookies();
  }
});

test('opening a filtered page while signed out comes back to the same filters after signing in', async ({ page }) => {
  await page.goto('/visits/?range=30d&outcome=not_home');
  await page.waitForURL(/\/login\/\?next=/);
  expect(new URL(page.url()).searchParams.get('next')).toBe('/visits/?range=30d&outcome=not_home');
  await signIn(page);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(visitsBn.title);
  await expect(page).toHaveURL(/range=30d/);
  await expect(page).toHaveURL(/outcome=not_home/);
});
