import { test, expect } from '@playwright/test';
import { createWorld, vl, vt } from './business';

test('a new owner registers their salon in six steps and it opens live', async ({ page }) => {
  const world = createWorld();
  await world.install(page);
  await page.goto('/');
  await page.getByRole('button', { name: 'Register Your Salon' }).click();
  await expect(page.getByRole('heading', { name: 'Owner account' })).toBeVisible();
  await expect(vt(page, 'Step 1 of 6')).toBeVisible();

  // 1. Owner account
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(vt(page, 'Enter your name.').last()).toBeVisible();
  await vl(page, 'Owner name').fill('Nadeesha Perera');
  await vl(page, 'Contact number', { exact: true }).fill('+94 77 123 4567');
  await vl(page, 'Email address').fill('nadeesha@example.invalid');
  await vl(page, 'Create password').fill('Shine password 1');
  await vl(page, 'Confirm password').fill('Shine password 2');
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(vt(page, 'The two passwords do not match.').last()).toBeVisible();
  await vl(page, 'Confirm password').fill('Shine password 1');
  await page.getByRole('button', { name: 'Continue' }).click();

  // 2. Salon details
  await expect(page.getByRole('heading', { name: 'Salon details' })).toBeVisible();
  await vl(page, 'Salon name', { exact: true }).fill('Shine Studio');
  await vl(page, 'Branch name (shown after the salon name)').fill('Colombo 05');
  await expect(vt(page, 'Customers see "Shine Studio — Colombo 05".')).toBeVisible();
  await vl(page, 'Salon contact number').fill('+94 11 250 1234');
  await vl(page, 'Map location (Google Maps link)').fill('maps.google.com/x');
  await vl(page, 'Address', { exact: true }).fill('22 Havelock Road, Colombo 05');
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(vt(page, 'Enter a Google Maps link starting with https://, or leave it empty.').last()).toBeVisible();
  await vl(page, 'Map location (Google Maps link)').fill('https://maps.google.com/?q=Shine');
  await page.getByRole('button', { name: 'Continue' }).click();

  // 3. Services: switch one off, change a price, add a custom one
  await expect(page.getByRole('heading', { name: 'Services' })).toBeVisible();
  await page.getByRole('switch', { name: 'Offer Facial' }).click();
  await page.getByLabel('Starting price for Haircut', { exact: true }).fill('900');
  await vl(page, 'Custom service name').fill('Keratin treatment');
  await vl(page, 'From LKR').fill('6500');
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(page.getByLabel('Starting price for Keratin treatment')).toHaveValue('6500');
  await page.getByRole('button', { name: 'Continue' }).click();

  // 4. Staff: a barber is required
  await expect(page.getByRole('heading', { name: 'Staff' })).toBeVisible();
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(vt(page, 'Add at least one barber so customers can join your queue.').last()).toBeVisible();
  await vl(page, 'Name', { exact: true }).fill('Kavindu Silva');
  await vl(page, 'Sign-in email').fill('kavindu@example.invalid');
  await page.getByRole('button', { name: 'Add staff member' }).click();
  await expect(vt(page, 'Kavindu Silva · Barber')).toBeVisible();
  await page.getByRole('button', { name: 'Continue' }).click();

  // 5. Branches: one extra
  await expect(page.getByRole('heading', { name: 'Branches' })).toBeVisible();
  await vl(page, 'Branch name', { exact: true }).fill('Nugegoda');
  await vl(page, 'Contact number', { exact: true }).fill('+94 11 280 9876');
  await vl(page, 'Address', { exact: true }).fill('8 High Level Road, Nugegoda');
  await page.getByRole('button', { name: 'Add branch' }).click();
  await expect(vt(page, '8 High Level Road, Nugegoda')).toBeVisible();
  await page.getByRole('button', { name: 'Continue' }).click();

  // 6. Launch
  await expect(page.getByRole('heading', { name: 'Launch' })).toBeVisible();
  await expect(vt(page, 'Shine Studio — Colombo 05')).toBeVisible();
  await expect(vt(page, /goes live in the Groomio customer app as soon as you launch/)).toBeVisible();
  await page.getByRole('button', { name: 'Create account and launch' }).click();
  await expect(vt(page, 'Shine Studio is live. Customers can find it and join your queue now.')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Shine Studio' })).toBeVisible();
  await expect(page.getByRole('tab')).toHaveText(['Dashboard', 'Queue', 'Branches', 'Staff', 'Services']);
  await expect(vt(page, 'Owner', { exact: true })).toBeVisible();

  const sent = world.calls.find(c => c.action === 'register')!.data;
  expect(sent.owner).toEqual({ name: 'Nadeesha Perera', phone: '+94 77 123 4567' });
  expect(sent.salon).toMatchObject({ name: 'Shine Studio', branch: 'Colombo 05', mapUrl: 'https://maps.google.com/?q=Shine', opensAt: '09:00', closesAt: '20:00' });
  expect(sent.services.find((v: any) => v.name === 'Facial').enabled).toBe(false);
  expect(sent.services.find((v: any) => v.name === 'Haircut').price).toBe(900);
  expect(sent.staff).toEqual([{ name: 'Kavindu Silva', role: 'barber', email: 'kavindu@example.invalid' }]);
  expect(sent.branches).toHaveLength(1);

  await page.getByRole('tab', { name: 'Branches' }).click();
  await expect(page.getByTestId('branch-shine-studio-colombo-05')).toContainText('Open');
  await expect(page.getByTestId('branch-shine-studio-nugegoda')).toBeVisible();
  await page.getByRole('tab', { name: 'Staff' }).click();
  await expect(vt(page, /kavindu@example\.invalid · invite pending/)).toBeVisible();
});

test('a signed-in account that is not on a staff list can register a salon', async ({ page }) => {
  const world = createWorld();
  await world.install(page);
  await page.goto('/');
  await page.getByLabel('Email address', { exact: true }).fill('someone@example.invalid');
  await page.getByLabel('Password', { exact: true }).fill('Fixture password 123');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Not linked to a salon yet' })).toBeVisible();
  await page.getByRole('button', { name: 'Register your salon' }).click();
  await expect(vt(page, 'You are signed in as someone@example.invalid. Your salon will be linked to this account.')).toBeVisible();
  await expect(vl(page, 'Create password')).toHaveCount(0);
  await page.getByRole('button', { name: 'Back', exact: true }).first().click();
  await expect(page.getByRole('heading', { name: 'Not linked to a salon yet' })).toBeVisible();
});
