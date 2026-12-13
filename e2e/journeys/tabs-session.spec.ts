import { expect, test } from '@playwright/test';
import commonBn from '../../src/shared/i18n/common.bn.json' with { type: 'json' };
import authBn from '../../src/features/auth/i18n/bn.json' with { type: 'json' };
import { login } from '../fixtures';

/**
 * Owner decision 2026-12-12 (via the coordinator): the panel's open tabs act as one sign-in. Activity in any tab keeps
 * every tab signed in, and signing out in one tab signs out the others. Two pages of one browser context share the
 * channel; each page has its own clock.
 */
test('activity in one tab keeps the other signed in; signing out in one tab signs out the other', async ({ context }) => {
  const a = await context.newPage();
  await a.clock.install();
  await login(a, 'admin');
  // the mock keeps its sign-in per tab (a real browser shares the refresh cookie), so tab B signs in too
  const b = await context.newPage();
  await b.clock.install();
  await login(b, 'admin');
  await b.goto('/customers/');
  await expect(b).toHaveURL(/\/customers\//);
  const warning = b.getByRole('dialog', { name: commonBn.session.idleTitle });

  // tab B sits idle for 27 minutes while the user works in tab A
  await b.clock.fastForward('27:00');
  await a.keyboard.press('Shift');
  await a.waitForTimeout(500); // real time for the message to reach B before B's clock jumps again
  await b.clock.fastForward('01:30'); // 28.5 minutes since B's own last activity: B alone would warn now
  await expect(warning).toHaveCount(0);

  // control: with no activity anywhere, B warns at 28 minutes
  await b.clock.fastForward('28:00'); // 29.5 minutes since A's activity reached B: warning, not yet signed out
  await b.bringToFront(); // the user switches to B (a background tab does not run the dialog's animation)
  await expect(warning).toBeVisible();
  await b.getByRole('button', { name: commonBn.session.stay }).click();
  await expect(warning).toBeHidden();

  // sign out in A: B leaves for the login page and says why
  await a.bringToFront();
  await a.locator('header button[aria-haspopup="menu"]').last().click();
  await a.getByRole('menuitem', { name: commonBn.user.logout }).click();
  await expect(a).toHaveURL(/\/login\//, { timeout: 20_000 });
  await expect(b).toHaveURL(/\/login\/\?.*reason=signed_out/, { timeout: 20_000 });
  expect(new URL(b.url()).searchParams.get('next')).toBe('/customers/');
  await expect(b.getByText(commonBn.session.signedOut)).toBeVisible();
  await expect(b.getByLabel(authBn.username)).toBeVisible();
});
