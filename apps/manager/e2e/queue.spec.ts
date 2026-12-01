import { test, expect } from '@playwright/test';
import { createWorld, signIn, vl, vt } from './business';

test('receptionist verifies a remote arrival; wrong codes count down and lock the branch', async ({ page }) => {
  const world = createWorld();
  const kasun = world.customer.join({ name: 'Kasun', style: true, notes: 'Short sides' });
  await signIn(page, 'receptionist', world);
  const card = page.getByTestId('entry-UN001');
  await expect(card).toContainText('Not arrived');
  await expect(card).toContainText(/\d\d:\d\d to arrive/);
  await expect(card).toContainText('Note: Short sides');

  await card.getByRole('button', { name: 'Verify arrival' }).click();
  const code = vl(page, "Customer's 6-digit arrival code");
  await code.fill('12');
  await page.getByRole('button', { name: 'Verify and mark arrived' }).click();
  await expect(vt(page, 'Enter the 6-digit code from the customer.')).toBeVisible();
  const wrong = String((Number(kasun.code) + 1) % 1000000).padStart(6, '0');
  for (const left of [4, 3, 2, 1]) {
    await code.fill(wrong);
    await page.getByRole('button', { name: 'Verify and mark arrived' }).click();
    await expect(vt(page, `That code does not match. ${left} attempt${left === 1 ? '' : 's'} left.`)).toBeVisible();
  }
  await code.fill(wrong);
  await page.getByRole('button', { name: 'Verify and mark arrived' }).click();
  await expect(vt(page, 'Too many wrong codes. Verification is locked for 5 minutes.')).toBeVisible();
  await code.fill(kasun.code);
  await page.getByRole('button', { name: 'Verify and mark arrived' }).click();
  await expect(vt(page, /Too many wrong codes. Try again in \d min./)).toBeVisible();

  world.branches[0]!.lockedUntil = 0;
  await code.fill(kasun.code);
  await page.getByRole('button', { name: 'Verify and mark arrived' }).click();
  await expect(vt(page, 'Kasun (UN001) verified and marked arrived.')).toBeVisible();
  await expect(card).toContainText('Arrived');
  await expect(card).not.toContainText('to arrive');
  expect(world.notifications.map(x => x.message)).toContain('Your arrival at Royal Salon — Akurana is verified.');
});

test('walk-ins, barber assignment, absent, cancel and filters', async ({ page }) => {
  const world = createWorld();
  await signIn(page, 'receptionist', world);
  await page.getByRole('button', { name: 'Add walk-in' }).click();
  await expect(vt(page, 'Walk-ins are checked in immediately. No verification code is needed.')).toBeVisible();
  await page.getByRole('button', { name: 'Assign barber: Any available barber' }).click();
  await page.getByRole('radio', { name: 'Fazil Rahman' }).click();
  await page.getByRole('button', { name: 'Add to Akurana queue' }).click();
  await expect(vt(page, 'Walk-in guest added to Akurana Branch as UN001.')).toBeVisible();
  const w1 = page.getByTestId('entry-UN001');
  await expect(w1).toContainText('Walk-in');
  await expect(w1).toContainText('Arrived');
  await expect(w1).toContainText('Fazil Rahman');

  await page.getByRole('button', { name: 'Add walk-in' }).click();
  await vl(page, 'Customer name').fill('Ravi');
  await page.getByRole('button', { name: 'Service: Haircut' }).click();
  await page.getByRole('radio', { name: 'Beard trimming' }).click();
  await page.getByRole('button', { name: 'Add to Akurana queue' }).click();
  await expect(vt(page, 'Ravi added to Akurana Branch as UN002.')).toBeVisible();
  const w2 = page.getByTestId('entry-UN002');
  await expect(w2).toContainText('Beard trimming');

  await w2.getByRole('button', { name: 'Assign barber for UN002: Any barber' }).click();
  await expect(page.getByRole('radio', { name: 'Imran Hussain' })).toContainText('On break');
  await page.getByRole('radio', { name: 'Rizwan Careem' }).click();
  await expect(vt(page, 'UN002 assigned to Rizwan Careem.')).toBeVisible();
  await expect(w2).toContainText('Rizwan Careem');

  await w1.getByRole('button', { name: 'Customer absent' }).click();
  await expect(vt(page, 'Walk-in guest marked absent.')).toBeVisible();
  await expect(w1).toBeHidden();
  await page.getByRole('button', { name: 'Absent', exact: true }).click();
  await expect(w1).toContainText('Absent');
  await w1.getByRole('button', { name: 'Reinstate' }).click();
  await expect(vt(page, 'Walk-in guest reinstated.')).toBeVisible();
  await page.getByRole('button', { name: 'Active', exact: true }).click();
  await expect(w1).toBeVisible();

  await w2.getByRole('button', { name: 'Cancel UN002' }).click();
  await expect(vt(page, 'UN002 cancelled.')).toBeVisible();
  await page.getByRole('button', { name: 'Cancelled', exact: true }).click();
  await expect(w2).toContainText('Cancelled');
  await expect(w1).toBeHidden();
});

test('expired arrivals can be reinstated with a new code; assist finds customers and resends alerts', async ({ page }) => {
  const world = createWorld();
  const late = world.customer.join({ name: 'Nadeesha' });
  world.customer.join({ name: 'Sameera' });
  world.customer.expire(late);
  await signIn(page, 'manager', world);
  await page.getByRole('tab', { name: 'Queue' }).click();
  await page.getByRole('button', { name: 'Absent', exact: true }).click();
  const card = page.getByTestId('entry-UN001');
  await expect(card).toContainText('Arrival expired');
  await card.getByRole('button', { name: 'Reinstate' }).click();
  await expect(vt(page, 'Nadeesha reinstated with a new arrival code.')).toBeVisible();
  expect(world.entries[0]!.status).toBe('not_arrived');

  await page.getByRole('tab', { name: 'Assist' }).click();
  await expect(vt(page, 'Find a customer by name or queue code in Akurana.')).toBeVisible();
  await page.getByLabel('Name or code').fill('un002');
  await expect(page.getByTestId('entry-UN002')).toBeVisible();
  await expect(page.getByTestId('entry-UN001')).toBeHidden();
  await page.getByRole('button', { name: 'Resend queue alert' }).click();
  await expect(vt(page, 'Queue alert sent.')).toBeVisible();
  expect(world.notifications.at(-1)!.message).toBe('Reminder: your queue code is UN002.');
  await page.getByLabel('Name or code').fill('nobody');
  await expect(vt(page, 'No customers found.')).toBeVisible();
});

test('the manager sets barber availability; receptionists only view it', async ({ page }) => {
  const world = createWorld();
  await signIn(page, 'manager', world);
  await page.getByRole('tab', { name: 'Barbers' }).click();
  await expect(vt(page, 'Barbers · Akurana Branch')).toBeVisible();
  await page.getByRole('button', { name: 'Imran Hussain: Available' }).click();
  await expect(vt(page, 'Imran Hussain is now available.')).toBeVisible();
  expect(world.staff.find(s => s.name === 'Imran Hussain')!.status).toBe('available');
  await page.getByRole('button', { name: 'Fazil Rahman: Off today' }).click();
  await expect(vt(page, 'Fazil Rahman is now off today.')).toBeVisible();
  await page.getByRole('button', { name: 'Log out' }).click();
  await page.getByLabel('Email address', { exact: true }).fill('fathima.akurana@royalsalon.example');
  await page.getByLabel('Password', { exact: true }).fill('Fixture password 123');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await page.getByRole('tab', { name: 'Barbers' }).click();
  await expect(vt(page, 'Off today').first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'Fazil Rahman: Available' })).toHaveCount(0);
});
