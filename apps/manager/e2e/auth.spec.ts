import { test, expect } from '@playwright/test';
import { createWorld, PASSWORD, signIn, USERS, vt } from './business';

test('sign-in checks the email, refuses wrong passwords and opens the role tabs', async ({ page }) => {
  const world = createWorld();
  await world.install(page);
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Run your salon with Groomio' })).toBeVisible();
  await page.getByLabel('Email address', { exact: true }).fill('0771234567');
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(vt(page, 'Mobile number sign-in is not available yet. Use your email address.')).toBeVisible();
  await page.getByLabel('Email address', { exact: true }).fill(USERS.manager.email);
  await page.getByLabel('Password', { exact: true }).fill('wrong password');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(vt(page, 'Those details do not match an account.')).toBeVisible();
  await expect(page.getByLabel('Password', { exact: true })).toHaveAttribute('type', 'password');
  await page.getByRole('button', { name: 'Show password' }).click();
  await expect(page.getByLabel('Password', { exact: true })).not.toHaveAttribute('type', 'password');
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Royal Salon' })).toBeVisible();
  await expect(vt(page, 'Mohamed Aslam')).toBeVisible();
  await expect(vt(page, 'Manager', { exact: true })).toBeVisible();
  await expect(page.getByRole('tab')).toHaveText(['Branch overview', 'Queue', 'Barbers', 'Assist']);
  await expect(page.getByRole('tab', { name: 'Branch overview' })).toHaveAttribute('aria-selected', 'true');

  await page.getByRole('button', { name: 'Log out' }).click();
  await expect(page.getByRole('heading', { name: 'Run your salon with Groomio' })).toBeVisible();
  await expect(vt(page, 'Signed out.')).toBeVisible();
});

test('each role sees only its own tabs', async ({ page }) => {
  await signIn(page, 'owner');
  await expect(page.getByRole('tab')).toHaveText(['Dashboard', 'Queue', 'Branches', 'Staff', 'Services']);
  await expect(page.getByRole('button', { name: 'Branch selector: All branches' })).toBeVisible();
  await page.getByRole('button', { name: 'Log out' }).click();

  await page.getByLabel('Email address', { exact: true }).fill(USERS.receptionist.email);
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('tab')).toHaveText(['Queue', 'Barbers', 'Assist']);
  await expect(vt(page, 'Akurana Branch').first()).toBeVisible();
  await page.getByRole('button', { name: 'Log out' }).click();

  await page.getByLabel('Email address', { exact: true }).fill(USERS.barber.email);
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('tab')).toHaveText(['My queue', 'Now serving']);
  await expect(vt(page, 'Personal dashboard · Akurana Branch')).toBeVisible();
});

test('an account that is not on a staff list is told how to get access', async ({ page }) => {
  const world = await signIn(page, 'outsider');
  await expect(page.getByRole('heading', { name: 'No business on this account yet' })).toBeVisible();
  await expect(vt(page, /You are signed in as someone@example\.invalid/)).toBeVisible();
  await expect(vt(page, /Work at a salon\? Ask the owner to add this email/)).toBeVisible();
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page.getByRole('heading', { name: 'Run your salon with Groomio' })).toBeVisible();
  expect(world.signedIn).toBeNull();
});

test('forgot password sends a 6-digit code request', async ({ page }) => {
  const world = createWorld();
  await world.install(page);
  await page.goto('/');
  await page.getByRole('button', { name: 'Forgot password?' }).click();
  await page.getByLabel('Email address', { exact: true }).last().fill(USERS.manager.email);
  await page.getByRole('button', { name: 'Send reset code' }).click();
  await expect(vt(page, `If an account exists for ${USERS.manager.email}, a 6-digit code is on its way.`, { exact: false })).toBeVisible();
  await expect(page.getByLabel('6-digit code')).toBeVisible();
});

test('an invited barber creates their own account and lands on their queue', async ({ page }) => {
  const world = createWorld();
  await world.install(page);
  await page.goto('/');
  await page.getByRole('button', { name: 'Create your staff account' }).click();
  await page.getByLabel('Your name').fill('Rizwan Careem');
  await page.getByLabel('Email address', { exact: true }).last().fill(USERS.barber.email);
  await page.getByLabel('Create password').fill(PASSWORD);
  await page.getByLabel('Confirm password').fill('different password');
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(vt(page, 'The two passwords do not match.')).toBeVisible();
  await page.getByLabel('Confirm password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(vt(page, 'Welcome to Groomio.')).toBeVisible();
  await expect(page.getByRole('tab')).toHaveText(['My queue', 'Now serving']);
  expect(world.staff.find(s => s.name === 'Rizwan Careem')!.user).toBe(USERS.barber.id);
});
