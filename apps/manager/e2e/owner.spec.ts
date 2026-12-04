import { test, expect } from '@playwright/test';
import { createWorld, pinOnMap, signIn, vl, vt } from './business';

test('owner dashboard covers all branches and follows the branch selector', async ({ page }) => {
  const world = createWorld();
  world.customer.join({ name: 'Kasun' });
  world.customer.join({ name: 'Ayesha', branch: 'kandy' });
  world.sales.push({ entry: 'x', branch: world.AKU, collected: 1500 });
  await signIn(page, 'owner', world);
  await expect(vt(page, 'Live data for Royal Salon. Figures start at zero and grow as you record real services.')).toBeVisible();
  await expect(vt(page, 'Total customers today').locator('..')).toContainText('2');
  await expect(vt(page, 'Total recorded sales').locator('..')).toContainText('LKR 1,500');
  await expect(vt(page, 'Branch-wise performance')).toBeVisible();
  await expect(vt(page, 'All branches', { exact: true }).last()).toBeVisible();
  await expect(page.getByLabel('Sales for the last 7 days')).toBeVisible();

  await page.getByRole('button', { name: 'Open Kandy Branch' }).click();
  await expect(page.getByRole('button', { name: 'Branch selector: Kandy Branch' })).toBeVisible();
  await expect(vt(page, 'Branch performance')).toBeVisible();
  await expect(vt(page, 'Total customers today').locator('..')).toContainText('1');
  await page.getByRole('tab', { name: 'Queue' }).click();
  await expect(page.getByTestId('entry-UN002')).toBeVisible();
  await expect(page.getByTestId('entry-UN001')).toBeHidden();

  await page.getByRole('button', { name: 'Branch selector: Kandy Branch' }).click();
  await page.getByRole('radio', { name: 'All branches' }).click();
  await expect(vt(page, 'All branches. Each branch queue is independent.')).toBeVisible();
  await expect(page.getByTestId('entry-UN001')).toContainText('Akurana');
  await page.getByRole('button', { name: 'Kandy (1)' }).click();
  await expect(page.getByTestId('entry-UN001')).toBeHidden();
});

test('the manager overview shows only their branch', async ({ page }) => {
  const world = createWorld();
  world.customer.join({ name: 'Kasun' });
  world.customer.join({ name: 'Ayesha', branch: 'kandy' });
  await signIn(page, 'manager', world);
  await expect(vt(page, 'Branch performance')).toBeVisible();
  await expect(vt(page, 'Total customers today').locator('..')).toContainText('1');
  await expect(page.getByRole('button', { name: /Branch selector/ })).toHaveCount(0);
  await expect(vt(page, 'Kasun')).toBeVisible();
  await expect(vt(page, 'Ayesha')).toBeHidden();
});

test('owner edits a branch and adds one that is live at once', async ({ page }) => {
  const world = createWorld();
  await signIn(page, 'owner', world);
  await page.getByRole('tab', { name: 'Branches' }).click();
  await expect(page.getByTestId('branch-royal-salon-akurana')).toContainText('09:00 – 20:30 · arrival window 20 min');
  await page.getByRole('button', { name: 'Edit details: Akurana Branch' }).click();
  await vl(page, 'Contact number').fill('call us');
  await page.getByRole('button', { name: 'Save branch' }).click();
  await expect(vt(page, 'Enter a valid contact number.')).toBeVisible();
  await vl(page, 'Contact number').fill('+94 81 237 4411');
  await page.getByRole('button', { name: 'Opens: 09:00 · 9:00 AM' }).click();
  await page.getByRole('radio', { name: '21:00 · 9:00 PM' }).click();
  await page.getByRole('button', { name: 'Save branch' }).click();
  await expect(vt(page, 'Closing time must be after opening time.')).toBeVisible();
  await page.getByRole('button', { name: 'Opens: 21:00 · 9:00 PM' }).click();
  await page.getByRole('radio', { name: '08:30 · 8:30 AM' }).click();
  await vl(page, 'Arrival deadline (minutes)').fill('25');
  await page.getByRole('button', { name: 'If a customer is late: Release their place (they can rejoin)' }).click();
  await page.getByRole('radio', { name: 'Move to the end once, then release' }).click();
  await page.getByRole('button', { name: 'Save branch' }).click();
  await expect(vt(page, 'Akurana Branch updated.')).toBeVisible();
  await expect(page.getByTestId('branch-royal-salon-akurana')).toContainText('08:30 – 20:30 · arrival window 25 min');
  expect(world.branches[0]).toMatchObject({ phone: '+94 81 237 4411', latePolicy: 'moveback', window: 25, latitude: 7.3667 });
  // Moving the pin.
  await page.getByRole('button', { name: 'Edit details: Akurana Branch' }).click();
  await page.getByRole('button', { name: /Salon location: pinned/ }).click();
  await page.getByRole('button', { name: 'Use my current location' }).click();
  await page.getByRole('button', { name: 'Confirm location' }).click();
  await page.getByRole('button', { name: 'Save branch' }).click();
  await expect(vt(page, 'Akurana Branch updated.')).toBeVisible();
  expect(world.branches[0]).toMatchObject({ latitude: 6.8935, longitude: 79.8572 });

  await page.getByRole('button', { name: 'Add branch' }).click();
  await pinOnMap(page);
  await vl(page, 'Branch name').fill('Katugastota');
  await vl(page, 'Address').fill('5 Lake Road, Katugastota');
  await vl(page, 'Contact number').fill('+94 81 222 3333');
  await page.getByRole('button', { name: 'Add branch' }).last().click();
  await expect(vt(page, 'Royal Salon — Katugastota is live. Customers can find it now.')).toBeVisible();
  await expect(page.getByTestId('branch-royal-salon-katugastota')).toContainText('Open');
  await expect(page.getByTestId('branch-royal-salon-katugastota')).not.toContainText('Not listed');
});

test('owner adds, edits and transfers staff', async ({ page }) => {
  const world = createWorld();
  const kasun = world.customer.join({ name: 'Kasun', barber: world.staff.find(s => s.name === 'Fazil Rahman')!.id });
  await signIn(page, 'owner', world);
  await page.getByRole('tab', { name: 'Staff' }).click();
  await expect(vt(page, 'Transfer staff between branches. Their queue access follows the branch.')).toBeVisible();
  await expect(vt(page, /rizwan\.akurana@royalsalon\.example · invite pending/)).toBeVisible();

  await page.getByRole('button', { name: 'Add staff' }).click();
  await vl(page, 'Name').fill('Lahiru Silva');
  await vl(page, 'Specialty / title').fill('Skin fades');
  await vl(page, 'Sign-in email').fill('rizwan.akurana@royalsalon.example');
  await page.getByRole('button', { name: 'Add staff member' }).click();
  await expect(vt(page, 'Another staff member already uses that email address.')).toBeVisible();
  await vl(page, 'Sign-in email').fill('lahiru@example.invalid');
  await page.getByRole('button', { name: 'Add staff member' }).click();
  await expect(vt(page, 'Lahiru Silva added. They can sign in with that email.')).toBeVisible();
  await expect(vt(page, /Skin fades · lahiru@example\.invalid · invite pending/)).toBeVisible();

  await page.getByRole('button', { name: 'Edit Lahiru Silva' }).click();
  await page.getByRole('button', { name: 'Role: Barber' }).click();
  await page.getByRole('radio', { name: 'Receptionist' }).click();
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(vt(page, 'Staff details saved.')).toBeVisible();
  expect(world.staff.find(s => s.name === 'Lahiru Silva')!.role).toBe('receptionist');

  await page.getByRole('button', { name: 'Transfer Fazil Rahman' }).click();
  await expect(vt(page, /Their waiting assignments there return to "any barber"/)).toBeVisible();
  await page.getByRole('button', { name: 'Confirm transfer' }).click();
  await expect(vt(page, 'Fazil Rahman transferred to Kandy Branch.')).toBeVisible();
  expect(kasun.barber).toBeNull();
  expect(world.staff.find(s => s.name === 'Fazil Rahman')!.branch).toBe(world.KANDY);
});

test('owner sets starting prices per branch and adds a service', async ({ page }) => {
  const world = createWorld();
  await signIn(page, 'owner', world);
  await page.getByRole('tab', { name: 'Services' }).click();
  await expect(vt(page, 'Services and starting prices')).toBeVisible();
  const price = page.getByLabel('Haircut starting price at Akurana Branch');
  await expect(price).toHaveValue('800');
  await price.fill('900');
  await price.press('Enter');
  await expect(vt(page, 'Haircut at Akurana now starts from LKR 900.')).toBeVisible();
  await page.getByRole('switch', { name: 'Enable Beard trimming at Kandy Branch' }).click();
  await expect(vt(page, 'Beard trimming disabled at Kandy Branch.')).toBeVisible();
  await page.getByRole('button', { name: 'Add Facial at Kandy Branch' }).click();
  await expect(vt(page, 'Facial added at Kandy Branch.')).toBeVisible();
  await expect(page.getByLabel('Facial starting price at Kandy Branch')).toHaveValue('2000');

  await page.getByRole('button', { name: 'Add service' }).click();
  await vl(page, 'Service name').fill('Haircut');
  await page.getByRole('button', { name: 'Add service' }).last().click();
  await expect(vt(page, 'A service with that name already exists.')).toBeVisible();
  await vl(page, 'Service name').fill('Hot towel shave');
  await vl(page, 'Starts from (LKR)').fill('700');
  await page.getByRole('button', { name: 'Add service' }).last().click();
  await expect(vt(page, 'Service added to your branches.')).toBeVisible();
  await expect(page.getByLabel('Hot towel shave starting price at Kandy Branch')).toHaveValue('700');
});
