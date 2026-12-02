import { expect, test } from '@playwright/test';
import authBn from '../../src/features/auth/i18n/bn.json' with { type: 'json' };

/**
 * 2026-12-02 production bug: after a new deploy the tab showed raw RSC text at /login/index.txt?next=… . A browser
 * request for an RSC payload (no `RSC` header) now goes to the page, query kept (Vercel route and serve-static).
 */
test('an RSC payload URL opened in the browser lands on the page, query kept', async ({ page }) => {
  await page.goto('/login/index.txt?next=%2Fadmin%2Fdevices%2F');
  await expect(page).toHaveURL(/\/login\/\?next=%2Fadmin%2Fdevices%2F$/);
  await expect(page.getByLabel(authBn.username)).toBeVisible();
  await expect(page.locator('body')).not.toContainText('$Sreact.fragment');
});

test('the client router still gets the payload (RSC header)', async ({ request }) => {
  const r = await request.get('/login/index.txt', { headers: { RSC: '1' }, maxRedirects: 0 });
  expect(r.status()).toBe(200);
  expect(r.headers()['content-type']).toContain('text/plain');
});

test('an expired session sends the user to the login page as a full page load', async ({ page }) => {
  await page.goto('/admin/devices/');
  await expect(page).toHaveURL(/\/login\/\?next=%2Fadmin%2Fdevices%2F/);
  await expect(page.getByLabel(authBn.username)).toBeVisible();
});
