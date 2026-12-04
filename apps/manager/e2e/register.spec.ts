import { test, expect, type Page } from '@playwright/test';
import { createWorld, pinOnMap, vl, vt } from './business';

const openSignUp = async (page: Page) => {
  await page.getByRole('button', { name: 'Register Your Salon' }).click();
  await expect(page.getByRole('heading', { name: 'Create your owner account' })).toBeVisible();
};
const fillOwner = async (page: Page, o: { email: string; pw?: string; business?: string }) => {
  await vl(page, 'Your name').fill('Nadeesha Perera');
  await vl(page, 'Mobile number').fill('077 123 4567');
  await vl(page, 'Business name').fill(o.business ?? 'Shine Studio');
  await vl(page, 'Email address').fill(o.email);
  await vl(page, 'Create password').fill(o.pw ?? 'Shine password 1');
  await vl(page, 'Confirm password').fill(o.pw ?? 'Shine password 1');
};
test('a new owner signs up in one step and lands on their dashboard', async ({ page }) => {
  const world = createWorld();
  await world.install(page);
  await page.goto('/');
  await openSignUp(page);

  // Errors show under each field.
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(vt(page, 'Enter your name.')).toBeVisible();
  await expect(vt(page, 'Enter your business name.')).toBeVisible();
  await fillOwner(page, { email: 'nadeesha@example.invalid' });
  await vl(page, 'Confirm password').fill('Shine password 2');
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(vt(page, 'The two passwords do not match.')).toBeVisible();
  await vl(page, 'Confirm password').fill('Shine password 1');
  await page.getByRole('button', { name: 'Create account' }).click();

  // Straight into the dashboard: nothing else is required.
  await expect(page.getByRole('heading', { name: 'Shine Studio' })).toBeVisible();
  await expect(vt(page, 'Welcome to Groomio Business. Add your salon to start receiving customers.')).toBeVisible();
  await expect(page.getByRole('tab')).toHaveText(['Dashboard', 'Queue', 'Branches', 'Staff', 'Services']);
  await expect(page.getByRole('heading', { name: 'Get started' })).toBeVisible();
  expect(world.calls.find(c => c.action === 'register')!.data).toEqual({ name: 'Nadeesha Perera', phone: '077 123 4567', business: 'Shine Studio' });

  // Every other tab points to adding the salon first.
  for (const t of ['Queue', 'Branches', 'Staff', 'Services']) {
    await page.getByRole('tab', { name: t }).click();
    await expect(page.getByRole('heading', { name: 'Add your first salon' })).toBeVisible();
  }

  // Add the salon from the checklist, pinned on the map.
  await page.getByRole('tab', { name: 'Dashboard' }).click();
  await page.getByRole('button', { name: 'Add salon' }).click();
  await page.getByRole('button', { name: 'Add your salon' }).last().click();
  await expect(vt(page, 'Pin the salon on the map.')).toBeVisible();
  await pinOnMap(page);
  await vl(page, 'Area or branch name').fill('Colombo 05');
  await expect(vt(page, 'Customers see "Shine Studio — Colombo 05".')).toBeVisible();
  await vl(page, 'Address').fill('22 Havelock Road, Colombo 05');
  await vl(page, 'Contact number').fill('011 250 1234');
  await page.getByRole('button', { name: 'Closes: 20:00 · 8:00 PM' }).click();
  await page.getByRole('radio', { name: '07:00 · 7:00 AM' }).click();
  await page.getByRole('button', { name: 'Add your salon' }).last().click();
  await expect(vt(page, 'Closing time must be after opening time.')).toBeVisible();
  await page.getByRole('button', { name: 'Closes: 07:00 · 7:00 AM' }).click();
  await page.getByRole('radio', { name: '19:30 · 7:30 PM' }).click();
  await page.getByRole('button', { name: 'Add your salon' }).last().click();
  await expect(vt(page, 'Shine Studio — Colombo 05 is live. Customers can find it now.')).toBeVisible();
  expect(world.calls.find(c => c.action === 'add_branch')!.data).toMatchObject({ name: 'Colombo 05', closesAt: '19:30', latitude: 6.8935, longitude: 79.8572 });

  // The checklist moves on; the salon has the standard menu.
  await expect(page.getByRole('button', { name: 'Add salon' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Add staff' }).click();
  await expect(page.getByRole('heading', { name: 'Staff management' })).toBeVisible();
  await page.getByRole('button', { name: 'Add staff' }).click();
  await vl(page, 'Name').fill('Kavindu Silva');
  await vl(page, 'Sign-in email').fill('kavindu@example.invalid');
  await page.getByRole('button', { name: 'Add staff member' }).click();
  await expect(vt(page, 'Kavindu Silva added. They can sign in with that email.')).toBeVisible();
  await page.getByRole('tab', { name: 'Services' }).click();
  await expect(page.getByLabel('Haircut starting price at Colombo 05 Branch')).toHaveValue('800');
  await page.getByRole('tab', { name: 'Dashboard' }).click();
  await expect(page.getByRole('heading', { name: 'Get started' })).toHaveCount(0);
  await expect(vt(page, 'Total customers today')).toBeVisible();
});

test('signing up with an email that already has an account uses that account', async ({ page }) => {
  const world = createWorld();
  await world.install(page);
  await page.goto('/');
  await openSignUp(page);
  await fillOwner(page, { email: 'nadeesha@example.invalid' });
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByRole('heading', { name: 'Shine Studio' })).toBeVisible();
  await page.getByRole('button', { name: 'Log out' }).click();

  // Wrong password: a clear message on the form, no bounce.
  await openSignUp(page);
  await fillOwner(page, { email: 'nadeesha@example.invalid', pw: 'Other password 9', business: 'Second Studio' });
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(vt(page, /already has a Groomio account, and this is not its password/)).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Create your owner account' })).toBeVisible();

  // Right password: that account already runs a business, so it opens.
  await vl(page, 'Create password').fill('Shine password 1');
  await vl(page, 'Confirm password').fill('Shine password 1');
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByRole('heading', { name: 'Shine Studio' })).toBeVisible();
  await expect(vt(page, 'You already have a business on this account. Opening it.')).toBeVisible();
  expect(world.businesses.filter(z => z.name === 'Second Studio')).toHaveLength(0);
});

test('a signed-in account that is not on a staff list can create its business', async ({ page }) => {
  const world = createWorld();
  await world.install(page);
  await page.goto('/');
  await page.getByLabel('Email address', { exact: true }).fill('someone@example.invalid');
  await page.getByLabel('Password', { exact: true }).fill('Fixture password 123');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'No business on this account yet' })).toBeVisible();
  await page.getByRole('button', { name: 'Set up my business' }).click();
  await expect(vt(page, 'You are signed in as someone@example.invalid. Your business will be linked to this account.')).toBeVisible();
  await expect(vl(page, 'Create password')).toHaveCount(0);
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'No business on this account yet' })).toBeVisible();
  await page.getByRole('button', { name: 'Set up my business' }).click();
  await vl(page, 'Your name').fill('Sam Perera');
  await vl(page, 'Mobile number').fill('+94 77 765 4321');
  await vl(page, 'Business name').fill('Sam Cuts');
  await page.getByRole('button', { name: 'Create my business' }).click();
  await expect(page.getByRole('heading', { name: 'Sam Cuts' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Get started' })).toBeVisible();
});
