import { test, expect } from '@playwright/test';
import { joinRoyal, start, vl, vt } from './groomio';

test('guest profile invites sign-up; appointments need an account', async ({ page }) => {
  await start(page);
  await page.getByRole('tab', { name: 'Profile' }).click();
  await expect(vt(page, 'Browsing as a guest', { exact: true })).toBeVisible();
  await expect(vt(page, 'Create a free account')).toBeVisible();
  for (const label of ['Visits', 'Favourite styles', 'Reviews']) await expect(page.getByTestId('profile').getByText(label, { exact: true })).toBeVisible();
  await expect(vt(page, 'None saved yet.')).toBeVisible();
  await expect(vt(page, 'Complete a visit to leave a review.')).toBeVisible();
  await page.getByRole('tab', { name: 'Visits' }).click();
  await expect(vt(page, 'Guests only see visits from this device.', { exact: false })).toBeVisible();
  await expect(vt(page, 'No completed visits yet. Join a queue to get started.')).toBeVisible();
  await page.getByRole('tab', { name: 'Home' }).click();
  await page.getByRole('button', { name: /Royal Salon — Akurana, open/ }).click();
  await page.getByRole('button', { name: 'Request' }).click();
  await expect(vt(page, 'Create a free account to request appointments')).toBeVisible();
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByRole('tab', { name: 'Create account' })).toHaveAttribute('aria-selected', 'true');
});

test('an account can request and cancel an appointment', async ({ page }) => {
  const world = await start(page, { account: true });
  await page.getByRole('button', { name: /Royal Salon — Kandy, open/ }).click();
  await page.getByRole('button', { name: 'Request' }).click();
  await expect(vt(page, 'This is a request, not a confirmed booking.', { exact: false })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Send request' })).toBeDisabled();
  await page.getByRole('button', { name: 'Facial' }).click();
  await page.getByRole('button', { name: /^\w{3} \d{1,2} \w{3}$/ }).nth(2).click();
  await page.getByRole('button', { name: '10:00' }).click();
  await vl(page, 'Notes').fill('First visit');
  await page.getByRole('button', { name: 'Send request' }).click();
  await expect(vt(page, 'Request sent. The salon will confirm it.')).toBeVisible();
  await expect(vt(page, 'Waiting for the salon')).toBeVisible();
  expect(world.calls.find(c => c.action === 'book')!.data).toMatchObject({ branch: 'royal-salon-kandy', time: '10:00', notes: 'First visit', barber: null });
  await page.getByRole('button', { name: 'Cancel request' }).click();
  await expect(vt(page, 'Appointment cancelled.')).toBeVisible();
  await expect(vt(page, 'Cancelled', { exact: true })).toBeVisible();
});

test('a signed-in customer sees their active queue and one queue at a time', async ({ page }) => {
  await start(page, { account: true });
  await joinRoyal(page);
  await expect(vt(page, 'Amal Perera', { exact: true })).toBeVisible();
  await page.getByRole('tab', { name: 'Home' }).click();
  await page.getByRole('button', { name: /Royal Salon — Kandy, open/ }).click();
  await page.getByRole('button', { name: 'Join the queue' }).click();
  await page.getByRole('button', { name: 'Confirm and join queue' }).click();
  await expect(vt(page, 'You are already in a queue. Open My queue to see it.')).toBeVisible();
});

for (const width of [320, 393, 430]) {
  test(`screens fit ${width}px without sideways scrolling`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await start(page);
    const fits = async () => expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
    await fits();
    await page.getByRole('button', { name: /Royal Salon — Akurana, open/ }).click();
    await expect(page.getByRole('button', { name: 'Join the queue' })).toBeVisible();
    await fits();
    await page.getByRole('button', { name: 'Join the queue' }).click();
    await fits();
    await page.getByRole('button', { name: 'Confirm and join queue' }).click();
    await expect(vt(page, 'Time left to arrive')).toBeVisible();
    await fits();
    await expect(page.getByRole('timer')).toBeInViewport();
  });
}
