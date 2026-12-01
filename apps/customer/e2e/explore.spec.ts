import { test, expect } from '@playwright/test';
import { start, vl, vt } from './groomio';

test('home lists salons with search and the four filters', async ({ page }) => {
  await start(page);
  await expect(vt(page, 'Groomio · Customer app', { exact: false }).first()).toBeVisible();
  await expect(vt(page, 'Explore salons').first()).toBeVisible();
  await expect(vt(page, "Pick the salon you'll visit and join its queue from anywhere.")).toBeVisible();
  const rows = page.getByRole('button', { name: /, (open|closed), \d+ in queue$/ });
  await expect(rows).toHaveCount(4);
  await expect(page.getByRole('button', { name: 'Urban Edge — Mount Lavinia, closed, 0 in queue' })).toContainText('Opens 09:00');
  await expect(page.getByRole('button', { name: /Fade Lab — Dehiwala/ })).toContainText('New');
  await expect(page.getByRole('button', { name: /Royal Salon — Akurana/ })).toContainText('4.8');
  await expect(page.getByRole('button', { name: /Royal Salon — Akurana/ })).toContainText('(12)');

  await vl(page, 'Search salons, areas or services').fill('kandy');
  await expect(rows).toHaveCount(1);
  await vl(page, 'Search salons, areas or services').fill('facial royal');
  await expect(rows).toHaveCount(2);
  await vl(page, 'Search salons, areas or services').fill('nowhere');
  await expect(vt(page, 'No salons match your search.')).toBeVisible();
  await vl(page, 'Search salons, areas or services').fill('');

  await page.getByRole('button', { name: 'Open now' }).click();
  await expect(rows).toHaveCount(3);
  await page.getByRole('button', { name: 'Shortest queue' }).click();
  await expect(rows.first()).toHaveAccessibleName(/Royal Salon — Kandy/);
  await expect(rows.last()).toHaveAccessibleName(/Fade Lab — Dehiwala/);
  await page.getByRole('button', { name: 'Top rated' }).click();
  await expect(rows.first()).toHaveAccessibleName(/Royal Salon — Kandy/);
  await page.getByRole('button', { name: 'All', exact: true }).click();
  await expect(rows).toHaveCount(4);
});

test('salon profile shows contact, queue, barbers, starting prices, reviews and sister branches', async ({ page }) => {
  await start(page);
  await page.getByRole('button', { name: /Royal Salon — Akurana, open/ }).click();
  await expect(page.getByRole('heading', { name: 'Royal Salon — Akurana' })).toBeVisible();
  await expect(vt(page, 'Illustrative images. Swipe for more.')).toBeVisible();
  await expect(vt(page, '(12 reviews)', { exact: false })).toBeVisible();
  await expect(vt(page, 'Open 09:00 – 20:30', { exact: false })).toBeVisible();
  await expect(vt(page, 'Premium grooming in the heart of town.')).toBeVisible();
  await expect(vt(page, '1 Main Street, Akurana')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Call Royal Salon — Akurana' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Get directions in Google Maps' })).toBeVisible();
  await expect(vt(page, 'Queue at this salon')).toBeVisible();
  await expect(vt(page, 'customers in the queue')).toBeVisible();
  await expect(vt(page, 'Live', { exact: true })).toBeVisible();
  for (const [name, status] of [['Rizwan', 'Available'], ['Imran', 'On break'], ['Kamal', 'Off today']] as const)
    await expect(vt(page, name, { exact: true }).locator('xpath=..')).toContainText(status);
  await expect(page.getByRole('button', { name: 'Haircut, from LKR 800' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Facial, from LKR 2,000' })).toBeVisible();
  await expect(vt(page, 'Prices shown are starting prices, not fixed prices. The final price may vary depending on your selected style and service requirements. Your barber will confirm the final price before starting the service.')).toBeVisible();
  await expect(vt(page, 'Choose a hairstyle')).toBeVisible();
  await expect(vt(page, 'Other Royal Salon salons')).toBeVisible();
  await expect(vt(page, 'No waiting. I joined from the office and walked in right on time.')).toBeVisible();
  await page.getByRole('button', { name: 'Kandy', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Royal Salon — Kandy' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Haircut, from LKR 900' })).toBeVisible();
});

test('a closed salon cannot be joined', async ({ page }) => {
  await start(page);
  await page.getByRole('button', { name: /Urban Edge — Mount Lavinia, closed/ }).click();
  await expect(page.getByRole('button', { name: 'Closed right now' })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Haircut, from LKR 800' })).toBeDisabled();
});

test('join is six steps with a confirmation summary and no prices', async ({ page }) => {
  const world = await start(page);
  await page.getByRole('button', { name: /Royal Salon — Akurana, open/ }).click();
  await page.getByRole('button', { name: 'Beard trimming, from LKR 500' }).click();
  await expect(vt(page, 'Your queue token will belong to this salon.')).toBeVisible();
  for (const step of ['1. Choose a service', '2. Preferred barber', '3. Hairstyle', '4. Your own photo', '5. Special instructions', '6. Your name'])
    await expect(page.getByRole('heading', { name: new RegExp(`^${step.replace('.', '\\.')}`) })).toBeVisible();
  await expect(page.getByRole('radio', { name: 'Beard trimming' })).toHaveAttribute('aria-checked', 'true');
  await expect(vt(page, 'LKR', { exact: false })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Imran (break)' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Kamal' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Rizwan' }).click();
  await page.getByRole('button', { name: 'Choose from the hairstyle catalogue' }).click();
  await expect(vt(page, 'Choose a hairstyle')).toBeVisible();
  await page.getByRole('button', { name: 'Taper and Fade' }).click();
  await expect(page.getByRole('button', { name: 'Buzz Cut' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Mid Taper Fade' }).click();
  await expect(vt(page, 'Mid Taper Fade selected.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Remove style' })).toBeVisible();
  await vl(page, 'Special instructions').fill('Keep the top longer');
  await vl(page, 'Your name').fill('Kasun');
  const summary = vt(page, 'Confirm your details').locator('xpath=..');
  for (const text of ['Royal Salon — Akurana', 'Beard trimming', 'Rizwan Careem', 'Mid Taper Fade', 'Customers ahead2'])
    await expect(summary).toContainText(text);
  await expect(vt(page, 'You must arrive within 20 minutes')).toBeVisible();
  await page.getByRole('button', { name: 'Confirm and join queue' }).click();
  await expect(vt(page, /You're in. Your queue code is UN011./)).toBeVisible();
  const join = world.calls.find(c => c.action === 'join')!.data;
  expect(join).toMatchObject({ branch: 'royal-salon-akurana', barber: world.barbers[0]!.id, style: 'taper-mid-taper-fade', notes: 'Keep the top longer', name: 'Kasun', photo: null });
  expect(join.service).toBe(world.salons[0]!.services[1]!.id);
  await expect(vt(page, 'Time left to arrive')).toBeVisible();
  await expect(vl(page, 'Queue token UN011')).toBeVisible();
  await expect(vt(page, 'Kasun', { exact: true })).toBeVisible();
  await expect(page.getByRole('tab', { name: 'My queue, 2 ahead' })).toHaveAttribute('aria-selected', 'true');
});
