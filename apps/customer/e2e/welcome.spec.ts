import { test, expect } from '@playwright/test';
import { createWorld, joinRoyal, start, USER, vl, vt } from './groomio';

test('welcome offers guest access, log in, create account and queue reopening', async ({ page }) => {
  const world = createWorld();
  await world.install(page);
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Join the queue from anywhere' })).toBeVisible();
  await expect(vt(page, 'Convenience Redefined.')).toBeVisible();
  await expect(vt(page, 'No account or password needed. Browse, pick a style and join a queue.')).toBeVisible();
  await expect(page.getByRole('tab', { name: 'Log in' })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('button', { name: 'Forgot password?' })).toBeVisible();
  await page.getByRole('tab', { name: 'Create account' }).click();
  await expect(vl(page, 'Name', { exact: true })).toBeVisible();
  await expect(vl(page, 'Confirm password')).toBeVisible();
  await expect(vt(page, 'Choose a new password just for Groomio. At least 8 characters.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Forgot password?' })).toHaveCount(0);
  await expect(vt(page, 'Already in a queue?')).toBeVisible();
  await expect(vl(page, 'Queue token')).toHaveAttribute('placeholder', 'UN024');
  await page.getByRole('button', { name: 'Continue as Guest' }).click();
  await expect(vt(page, 'Welcome! You are browsing as a guest.')).toBeVisible();
  await expect(page.getByRole('heading', { name: /^Good (morning|afternoon|evening)$/ })).toBeVisible();
  await expect(vt(page, 'Guest', { exact: true })).toBeVisible();
});

test('create account signs in with the chosen name; log out returns to welcome', async ({ page }) => {
  await start(page, { guest: false });
  await page.getByRole('tab', { name: 'Create account' }).click();
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(vt(page, 'Enter your name.')).toBeVisible();
  await vl(page, 'Name', { exact: true }).fill('Nadeesha Rajapaksa');
  await vl(page, 'Email address').fill('0771234567');
  await vl(page, 'Create password').fill('short');
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(vt(page, 'Mobile number sign-in is not available yet. Use your email address.')).toBeVisible();
  await vl(page, 'Email address').fill(USER.email);
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(vt(page, 'Use at least 8 characters for your password.')).toBeVisible();
  await vl(page, 'Create password').fill(USER.password);
  await vl(page, 'Confirm password').fill('different password');
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(vt(page, 'The two passwords do not match.')).toBeVisible();
  await vl(page, 'Confirm password').fill(USER.password);
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(vt(page, 'Account created. Welcome, Nadeesha!')).toBeVisible();
  await expect(page.getByRole('heading', { name: /Good (morning|afternoon|evening), Nadeesha/ })).toBeVisible();
  await expect(vt(page, 'Guest', { exact: true })).toHaveCount(0);
  await page.getByRole('tab', { name: 'Profile' }).click();
  await expect(vt(page, USER.email)).toBeVisible();
  await page.getByRole('button', { name: 'Log out' }).click();
  await expect(vt(page, 'Signed out.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Continue as Guest' })).toBeVisible();
});

test('log in failures are generic and lock after five attempts', async ({ page }) => {
  await start(page, { guest: false });
  await vl(page, 'Email address').fill(USER.email);
  await vl(page, 'Password', { exact: true }).fill('wrong password');
  for (let i = 0; i < 4; i++) {
    await page.getByRole('button', { name: 'Log in', exact: true }).click();
    await expect(vt(page, 'Those details do not match an account.').last()).toBeVisible();
  }
  await page.getByRole('button', { name: 'Log in', exact: true }).click();
  await expect(vt(page, 'Too many failed attempts. Sign-in is locked for 5 minutes.')).toBeVisible();
  await vl(page, 'Password', { exact: true }).fill(USER.password);
  await page.getByRole('button', { name: 'Log in', exact: true }).click();
  await expect(vt(page, 'Too many attempts. Try again in 5 min.')).toBeVisible();
});

test('forgot password sends a code and resets the password', async ({ page }) => {
  await start(page, { guest: false });
  await page.getByRole('button', { name: 'Forgot password?' }).click();
  await expect(vt(page, 'We will send a 6-digit reset code that expires in 10 minutes.', { exact: false })).toBeVisible();
  await page.getByRole('dialog').getByLabel('Email address').fill(USER.email);
  await page.getByRole('button', { name: 'Send reset code' }).click();
  await expect(vt(page, `If an account exists for ${USER.email}, a 6-digit code is on its way.`, { exact: false })).toBeVisible();
  await vl(page, '6-digit code').fill('999999');
  await vl(page, 'New password', { exact: true }).fill('New password 456');
  await vl(page, 'Confirm new password').fill('New password 456');
  await page.getByRole('button', { name: 'Reset password' }).click();
  await expect(vt(page, 'That code is not correct or has expired. Request a new one.')).toBeVisible();
  await vl(page, '6-digit code').fill('123456');
  await page.getByRole('button', { name: 'Reset password' }).click();
  await expect(vt(page, 'Password updated. You are signed in.')).toBeVisible();
  await expect(page.getByRole('heading', { name: /Good (morning|afternoon|evening), Amal/ })).toBeVisible();
});

test('a guest can reopen their queue on a new session with token and private key', async ({ page }) => {
  const world = await start(page);
  await joinRoyal(page);
  const { token, key } = world.last();
  await page.getByRole('tab', { name: 'Profile' }).click();
  await page.getByRole('button', { name: 'Exit guest mode' }).click();
  await vl(page, 'Queue token').fill(token);
  await vl(page, 'Queue key').fill('WRONG1');
  await page.getByRole('button', { name: 'Reopen my queue' }).click();
  await expect(vt(page, 'That code and key do not match an active queue.')).toBeVisible();
  await vl(page, 'Queue key').fill(key.toLowerCase());
  await page.getByRole('button', { name: 'Reopen my queue' }).click();
  await expect(vt(page, 'Queue reopened.')).toBeVisible();
  await page.getByRole('tab', { name: /My queue/ }).click();
  await expect(vl(page, `Queue token ${token}`)).toBeVisible();
  await expect(vt(page, key, { exact: true })).toBeVisible();
});
