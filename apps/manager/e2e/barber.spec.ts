import { test, expect } from '@playwright/test';
import { createWorld, signIn, vl, vt } from './business';

test('barber serves a verified customer: start, price agreement, completion', async ({ page }) => {
  const world = createWorld();
  const kasun = world.customer.join({ name: 'Kasun', style: true, notes: 'Keep the top longer' });
  await signIn(page, 'barber', world);
  await expect(page.getByRole('heading', { name: 'Remote customers' })).toBeVisible();
  const card = page.getByTestId('entry-UN001');
  await expect(card).toContainText('Not arrived');
  await expect(card.getByRole('button', { name: 'Start service' })).toHaveCount(0);

  // Verify from the personal dashboard, then start.
  await page.getByRole('button', { name: 'Verify arrival' }).first().click();
  await vl(page, "Customer's 6-digit arrival code").fill(kasun.code);
  await page.getByRole('button', { name: 'Verify and mark arrived' }).click();
  await expect(vt(page, 'Kasun (UN001) verified and marked arrived.')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Walk-in customers' })).toBeVisible();
  await card.getByRole('button', { name: 'Start service' }).click();
  await expect(vt(page, 'Service started for Kasun. Confirm the price with the customer.')).toBeVisible();
  await expect(page.getByRole('tab', { name: 'Now serving' })).toHaveAttribute('aria-selected', 'true');

  await expect(page.getByRole('heading', { name: 'CURRENTLY IN SERVICE' })).toBeVisible();
  await expect(vt(page, 'Mid Taper Fade').first()).toBeVisible();
  await expect(vt(page, 'Blow-dry forward, finish with matte paste.')).toBeVisible();
  await expect(vt(page, 'Keep the top longer')).toBeVisible();
  const complete = page.getByRole('button', { name: 'COMPLETE SERVICE' });
  await expect(complete).toBeDisabled();
  await expect(vt(page, 'Complete service unlocks once the customer has agreed to the final price.')).toBeVisible();

  // Send the price to the customer, who agrees on their phone.
  await page.getByRole('button', { name: 'Send to customer to confirm' }).click();
  await expect(vt(page, 'Enter the price you agreed with the customer first.')).toBeVisible();
  await vl(page, 'Final price (LKR)').fill('1200');
  await page.getByRole('button', { name: 'Send to customer to confirm' }).click();
  await expect(vt(page, 'Price sent to the customer for confirmation.')).toBeVisible();
  await expect(vt(page, 'Waiting for customer')).toBeVisible();
  await expect(vt(page, 'LKR 1,200 proposed')).toBeVisible();
  world.customer.agree(kasun);
  await expect(vt(page, '✓ Agreed with customer')).toBeVisible({ timeout: 12000 });
  await expect(complete).toBeEnabled();

  // A revised price needs a reason.
  await page.getByRole('button', { name: 'Change price (needs customer agreement)' }).click();
  await vl(page, 'Final price (LKR)').fill('1400');
  await page.getByRole('button', { name: 'Customer agreed in person' }).click();
  await expect(vt(page, 'Please add a reason for the price change.')).toBeVisible();
  await vl(page, 'Reason for change').fill('Added beard design');
  await page.getByRole('button', { name: 'Customer agreed in person' }).click();
  await expect(vt(page, 'Agreed price recorded: LKR 1,400.')).toBeVisible();
  await expect(vt(page, /Rizwan Careem · LKR 1,400 · Added beard design/)).toBeVisible();

  // Taking a break is blocked mid-service.
  await page.getByRole('tab', { name: 'My queue' }).click();
  await expect(vt(page, 'Current customer')).toBeVisible();
  await page.getByRole('button', { name: 'Take break' }).click();
  await expect(vt(page, 'Complete the current service before taking a break.')).toBeVisible();
  await page.getByRole('button', { name: 'Open service screen' }).first().click();

  await complete.click();
  await expect(page.getByRole('heading', { name: 'Complete service' })).toBeVisible();
  await expect(vl(page, 'Actual amount collected (LKR)')).toHaveValue('1400');
  await vl(page, 'Actual amount collected (LKR)').fill('1300');
  await page.getByRole('button', { name: 'Payment method: Cash' }).click();
  await page.getByRole('radio', { name: 'Card' }).click();
  await page.getByRole('button', { name: 'Confirm and record LKR 1,300' }).click();
  await expect(vt(page, 'Completed Kasun. LKR 1,300 recorded. Groomio commission LKR 30.')).toBeVisible();
  await expect(page.getByRole('tab', { name: 'My queue' })).toHaveAttribute('aria-selected', 'true');
  expect(kasun).toMatchObject({ status: 'completed', agreed: 1400, collected: 1300, payment: 'partial', method: 'card' });
  await expect(vt(page, 'Chair is free. Start the next customer from the lists below.')).toBeVisible();
  await expect(page.getByText('Served today').locator('..')).toContainText('1');
});

test('barber adds a walk-in, returns them to the queue, takes a break and finishes the shift', async ({ page }) => {
  const world = createWorld();
  world.customer.join({ name: 'Other barber customer', barber: world.staff.find(s => s.name === 'Fazil Rahman')!.id });
  await signIn(page, 'barber', world);
  await expect(page.getByText('Assigned to you').locator('..')).toContainText('0');
  await page.getByRole('button', { name: 'Add walk-in' }).click();
  await expect(page.getByRole('button', { name: 'Assign barber: Rizwan Careem' })).toBeVisible();
  await vl(page, 'Customer name').fill('Ravi');
  await page.getByRole('button', { name: 'Add to Akurana queue' }).click();
  await expect(vt(page, 'Ravi added to Akurana Branch as UN002.')).toBeVisible();
  await page.getByTestId('entry-UN002').getByRole('button', { name: 'Start service' }).click();
  await page.getByRole('button', { name: 'CANCEL SERVICE' }).click();
  await expect(vt(page, 'What should happen to')).toBeVisible();
  await page.getByRole('button', { name: 'Return to the queue' }).click();
  await expect(vt(page, 'Customer returned to the queue.')).toBeVisible();
  await expect(page.getByTestId('entry-UN002')).toContainText('Arrived');

  await page.getByRole('button', { name: 'Take break' }).click();
  await expect(vt(page, 'Break started. No new customers will be assigned.')).toBeVisible();
  await expect(vt(page, 'You are not taking customers right now.')).toBeVisible();
  await expect(page.getByTestId('entry-UN002').getByRole('button', { name: 'Start service' })).toBeDisabled();
  await page.getByRole('button', { name: 'End break' }).click();
  await expect(vt(page, 'Welcome back. You are available again.')).toBeVisible();
  await page.getByRole('button', { name: 'Finish for today' }).click();
  await expect(vt(page, 'Shift finished.')).toBeVisible();
  await expect(vt(page, 'Off today')).toBeVisible();
  await page.getByRole('button', { name: 'Start shift' }).click();
  await expect(vt(page, 'Shift started.')).toBeVisible();

  await page.getByRole('tab', { name: 'Now serving' }).click();
  await expect(page.getByRole('heading', { name: 'No service in progress' })).toBeVisible();
  await page.getByRole('button', { name: 'Go to My queue' }).click();
  await expect(vt(page, 'Personal dashboard · Akurana Branch')).toBeVisible();
});
