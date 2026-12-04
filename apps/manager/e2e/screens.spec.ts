// Visits every Business screen and sheet at phone widths and fails if anything is drawn past the
// screen edge. With SHOTS=1 it also saves a screenshot of each screen at 393px for comparison
// with the approved prototype.
import { test, expect, type Page } from '@playwright/test';
import { clippedElements, type Clip } from '../../customer/e2e/edges';
import { createWorld, PASSWORD, USERS, vl, vt, type Who } from './business';

const shots = process.env.SHOTS === '1';

async function tour(page: Page, width: number) {
  const clips: Clip[] = [];
  const at = async (name: string) => {
    await page.waitForTimeout(450);
    clips.push(...await clippedElements(page, name));
    if (shots && width === 393) await page.screenshot({ path: `../../.artifacts/review/ours/business-${name}.png`, fullPage: false });
  };
  const close = () => page.getByRole('button', { name: 'Close', exact: true }).last().click();
  const world = createWorld();
  const kasun = world.customer.join({ name: 'Kasun Perera Wickramasinghe', style: true, notes: 'Please keep the top longer and use scissors only on the sides.' });
  world.customer.join({ name: 'Ayesha', branch: 'kandy' });
  world.sales.push({ entry: 'x', branch: world.AKU, collected: 1500 });
  await world.install(page);
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Run your salon with Groomio' })).toBeVisible();
  await at('01-sign-in');
  await page.getByRole('button', { name: 'Forgot password?' }).click(); await at('02-forgot-sheet'); await close();
  await page.getByRole('button', { name: 'Create your staff account' }).click(); await at('03-create-account-sheet'); await close();
  await page.getByRole('button', { name: 'Register Your Salon' }).click(); await at('04-sign-up');
  await page.getByRole('button', { name: 'Create account' }).click(); await at('05-sign-up-errors');
  await vl(page, 'Your name').fill('Nadeesha Perera Wickramasinghe'); await vl(page, 'Mobile number').fill('077 123 4567');
  await vl(page, 'Business name').fill('Shine Studio and Beauty Lounge'); await vl(page, 'Email address').fill('nadeesha@example.invalid');
  await vl(page, 'Create password').fill('Shine password 1'); await vl(page, 'Confirm password').fill('Shine password 1');
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByRole('heading', { name: 'Get started' })).toBeVisible(); await at('06-new-owner-dashboard');
  await page.getByRole('tab', { name: 'Queue' }).click(); await at('07-no-salon-yet');
  await page.getByRole('tab', { name: 'Dashboard' }).click();
  await page.getByRole('button', { name: 'Add salon' }).click(); await at('08-add-salon-sheet');
  await page.getByRole('button', { name: /Salon location: pin it on the map/ }).click();
  await expect(page.getByRole('button', { name: 'Use my current location' })).toBeEnabled(); await at('09-map-picker');
  await page.getByRole('button', { name: 'Confirm location' }).click(); await at('10-add-salon-pinned');
  await close();
  await page.getByRole('button', { name: 'Log out' }).click();
  await expect(page.getByRole('heading', { name: 'Run your salon with Groomio' })).toBeVisible();
  const signIn = async (who: Who) => {
    await page.getByLabel('Email address', { exact: true }).fill(USERS[who].email);
    await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Royal Salon' })).toBeVisible();
  };
  const logOut = () => page.getByRole('button', { name: 'Log out' }).click();

  await signIn('owner');
  await at('11-owner-dashboard');
  await page.getByRole('button', { name: 'Branch selector: All branches' }).click(); await at('11b-branch-picker'); await close();
  await page.getByRole('tab', { name: 'Queue' }).click(); await at('12-owner-queue');
  await page.getByRole('button', { name: 'Add walk-in' }).click(); await at('13-walkin-sheet'); await close();
  await page.getByRole('tab', { name: 'Branches' }).click(); await at('14-branches');
  await page.getByRole('button', { name: 'Edit details: Akurana Branch' }).click(); await at('15-branch-sheet'); await close();
  await page.getByRole('button', { name: 'Add branch' }).click(); await at('16-add-branch-sheet'); await close();
  await page.getByRole('tab', { name: 'Staff' }).click(); await at('17-staff');
  await page.getByRole('button', { name: 'Add staff' }).click(); await at('18-staff-sheet'); await close();
  await page.getByRole('button', { name: 'Transfer Fazil Rahman' }).click(); await at('19-transfer-sheet'); await close();
  await page.getByRole('tab', { name: 'Services' }).click(); await at('20-services');
  await page.getByRole('button', { name: 'Add service' }).click(); await at('21-service-sheet'); await close();
  await logOut();

  await signIn('manager');
  await at('30-manager-overview');
  await page.getByRole('tab', { name: 'Barbers' }).click(); await at('31-manager-barbers');
  await page.getByRole('tab', { name: 'Assist' }).click(); await at('32-manager-assist');
  await logOut();

  await signIn('receptionist');
  await at('40-receptionist-queue');
  await page.getByTestId(`entry-${kasun.token}`).getByRole('button', { name: 'Verify arrival' }).click(); await at('41-verify-sheet'); await close();
  await page.getByTestId(`entry-${kasun.token}`).getByRole('button', { name: 'View reference photo' }).click(); await at('42-reference-sheet'); await close();
  await logOut();

  await signIn('barber');
  await at('50-barber-my-queue');
  await page.getByRole('button', { name: 'Verify arrival' }).first().click();
  await vl(page, "Customer's 6-digit arrival code").fill(kasun.code);
  await page.getByRole('button', { name: 'Verify and mark arrived' }).click();
  await expect(vt(page, /verified and marked arrived/)).toBeVisible();
  await page.getByTestId(`entry-${kasun.token}`).getByRole('button', { name: 'Start service' }).click();
  await expect(page.getByRole('heading', { name: 'CURRENTLY IN SERVICE' })).toBeVisible();
  await at('51-now-serving');
  await vl(page, 'Final price (LKR)').fill('1400');
  await page.getByRole('button', { name: 'Customer agreed in person' }).click();
  await expect(vt(page, /Agreed price recorded/)).toBeVisible();
  await at('52-now-serving-agreed');
  await page.getByRole('button', { name: 'COMPLETE SERVICE' }).click(); await at('53-complete-sheet'); await close();
  await page.getByRole('button', { name: 'CANCEL SERVICE' }).click(); await at('54-cancel-sheet'); await close();
  return clips;
}

for (const width of [320, 375, 393]) {
  test(`nothing is cut off at the screen edge at ${width}px`, async ({ page }) => {
    test.setTimeout(120000);
    await page.setViewportSize({ width, height: 812 });
    const clips = await tour(page, width);
    expect(clips.map(c => `${c.where}: ${c.what} spans ${c.left}..${c.right} of ${c.width}`)).toEqual([]);
  });
}
