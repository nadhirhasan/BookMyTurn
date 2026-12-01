import { test, expect } from '@playwright/test';
import { joinRoyal, start, vl, vt } from './groomio';

// The app polls every 5 seconds; leave room for one or two polls.
const poll = { timeout: 12000 };

test('live queue: countdown, token, private code and key, lane and steps', async ({ page }) => {
  const world = await start(page);
  await joinRoyal(page);
  await expect(page.getByRole('timer')).toHaveText(/^(19:5\d|20:00)$/);
  await expect(vt(page, 'Please arrive at the salon before the timer reaches zero.')).toBeVisible();
  await expect(vl(page, 'Queue token UN011')).toBeVisible();
  await expect(vt(page, 'Not arrived', { exact: true }).first()).toBeVisible();
  await expect(vl(page, 'Arrival verification code 4 8 2 9 1 1')).toBeVisible();
  await expect(vt(page, 'Keep it private. Do not share it or post it. It only works once.')).toBeVisible();
  await expect(vt(page, 'Private queue key')).toBeVisible();
  await expect(vt(page, 'K7P2X1', { exact: true })).toBeVisible();
  await expect(vl(page, '2 customers ahead')).toBeVisible();
  await expect(vt(page, 'Queue at Akurana Branch')).toBeVisible();
  await expect(vl(page, 'Step 2 of 5: On the way')).toBeVisible();
  await expect(vt(page, 'No hairstyle selected. You can add one before the service begins.')).toBeVisible();
  await page.getByRole('tab', { name: 'Home' }).click();
  await expect(page.getByRole('button', { name: 'Open your queue' })).toContainText(/left to arrive · Royal Salon — Akurana/);
  await page.getByRole('button', { name: 'Open your queue' }).click();

  world.staff.deadlineIn(90_000);
  await expect(page.getByRole('timer')).toHaveText(/^01:[0-2]\d$/, poll);
});

test('arrival, turn, price agreement, completion and review', async ({ page }) => {
  const world = await start(page);
  await joinRoyal(page);
  world.staff.verify(); world.staff.ahead(1);
  await expect(vt(page, /^Arrival verified at /)).toBeVisible(poll);
  await expect(vt(page, 'You are next. Please be at the salon now.')).toBeVisible();
  await expect(vt(page, 'Time left to arrive')).toHaveCount(0);
  await expect(vl(page, 'Step 3 of 5: Arrived')).toBeVisible();

  world.staff.start();
  await expect(vt(page, "It's your turn!")).toBeVisible(poll);
  await expect(vt(page, "Your turn, Guest Customer. Please go to Rizwan Careem's chair.")).toBeVisible();
  await expect(vt(page, 'Your barber will tell you the price for your service before it continues.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Leave queue' })).toHaveCount(0);
  await expect(vt(page, 'The service has started, so the style can no longer be changed here. Talk to your barber.')).toBeVisible();

  world.staff.propose(1200);
  await expect(vt(page, 'Confirm your price')).toBeVisible(poll);
  await page.getByRole('button', { name: 'Ask to discuss' }).click();
  await expect(vt(page, 'Your barber has been asked to discuss the price with you.')).toBeVisible();
  await expect(vt(page, 'You asked to discuss the price. Your barber will talk to you.')).toBeVisible();
  await page.getByRole('button', { name: 'Agree to LKR 1,200' }).click();
  await expect(vt(page, 'You agreed to LKR 1,200. The service continues.')).toBeVisible();
  await expect(vt(page, 'Agreed price')).toBeVisible();

  world.staff.complete(1200);
  await expect(vt(page, 'Your bill')).toBeVisible(poll);
  await expect(vt(page, 'Final price')).toBeVisible();
  await expect(vt(page, 'Amount paid')).toBeVisible();
  await expect(vt(page, 'How was your visit?')).toBeVisible();
  await page.getByRole('button', { name: 'Rate your visit' }).click();
  await page.getByRole('radio', { name: '4 stars' }).click();
  await vl(page, 'Tell others about your visit').fill('Clean fade, friendly barber.');
  await page.getByRole('button', { name: 'Submit review' }).click();
  await expect(vt(page, 'Thanks for your review!')).toBeVisible();
  await expect(vt(page, 'Thanks for your review', { exact: true })).toBeVisible();
  expect(world.calls.find(c => c.action === 'review')!.data).toMatchObject({ rating: '4', comment: 'Clean fade, friendly barber.' });

  await page.getByRole('button', { name: 'View visit history' }).click();
  await expect(vt(page, 'Visit history', { exact: true })).toBeVisible();
  await expect(vt(page, 'UN011')).toBeVisible();
  await expect(vt(page, 'Barber: Rizwan Careem')).toBeVisible();
  await expect(vl(page, '4 out of 5 stars')).toBeVisible();
});

test('expired arrival keeps the record and offers rejoining; absence and leaving are handled', async ({ page }) => {
  const world = await start(page);
  await joinRoyal(page);
  world.staff.expire();
  await expect(vt(page, 'Your arrival time ended')).toBeVisible(poll);
  await expect(vt(page, 'Arrival expired').first()).toBeVisible();
  await expect(vt(page, /Nothing was deleted\./)).toBeVisible();
  await page.getByRole('button', { name: 'Rejoin the queue' }).click();
  await expect(vt(page, 'Rejoined as UN012')).toBeVisible();
  await expect(vl(page, 'Queue token UN012')).toBeVisible();
  await expect(vt(page, 'K7P2X2', { exact: true })).toBeVisible();

  world.staff.absent();
  await expect(vt(page, 'Marked absent', { exact: true })).toBeVisible(poll);
  await expect(vt(page, 'You were marked absent. You can rejoin from My queue.')).toBeVisible();
  await page.getByRole('button', { name: 'Rejoin queue' }).click();
  await expect(vl(page, 'Queue token UN013')).toBeVisible();
  await page.getByRole('button', { name: 'Leave queue' }).click();
  await expect(vt(page, 'You left the queue.')).toBeVisible();
  await expect(vt(page, 'Queue entry cancelled')).toBeVisible();
  await page.getByRole('button', { name: 'Back to salons' }).click();
  await expect(vt(page, 'Explore salons').first()).toBeVisible();
});

test('empty queue and notifications', async ({ page }) => {
  await start(page);
  await page.getByRole('tab', { name: 'My queue' }).click();
  await expect(page.getByRole('heading', { name: 'You are not in a queue' })).toBeVisible();
  await page.getByRole('button', { name: 'Notifications' }).click();
  await expect(vt(page, 'No notifications yet. Join a queue to receive turn alerts.')).toBeVisible();
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await page.getByRole('button', { name: 'Find a salon' }).click();
  await joinRoyal(page);
  await expect(page.getByRole('button', { name: 'Notifications, 1 unread' })).toBeVisible();
  await page.getByRole('button', { name: 'Notifications, 1 unread' }).click();
  await expect(vt(page, 'You joined Royal Salon — Akurana. Your queue code is UN011.')).toBeVisible();
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Notifications', exact: true })).toBeVisible();
});
