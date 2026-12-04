// Visits every Customer screen and sheet at phone widths and fails if anything is drawn past the
// screen edge (content that would be cut off on a phone). With SHOTS=1 it also saves a screenshot
// of each screen at 393px for comparison with the approved prototype.
import { test, expect, type Page } from '@playwright/test';
import { clippedElements, type Clip } from './edges';
import { createWorld, joinRoyal, start, USER, vt } from './groomio';

const shots = process.env.SHOTS === '1';
const poll = { timeout: 12000 };

async function tour(page: Page, width: number) {
  const clips: Clip[] = [];
  const at = async (name: string) => {
    await page.waitForTimeout(450);
    clips.push(...await clippedElements(page, name));
    if (shots && width === 393) await page.screenshot({ path: `../../.artifacts/review/ours/customer-${name}.png`, fullPage: false });
  };
  const world = createWorld();
  await world.install(page);
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Continue as Guest' })).toBeVisible();
  await at('01-welcome-login');
  await page.getByRole('tab', { name: 'Create account' }).click(); await at('02-welcome-register');
  await page.getByRole('tab', { name: 'Log in' }).click();
  await page.getByRole('button', { name: 'Forgot password?' }).click(); await at('03-forgot-sheet');
  await page.getByRole('button', { name: 'Close' }).last().click();
  await page.getByRole('button', { name: 'Continue as Guest' }).click();
  await expect(page.getByRole('heading', { name: /Good (morning|afternoon|evening)/ })).toBeVisible();
  await at('05-home');
  await page.getByRole('button', { name: /Royal Salon — Akurana, open/ }).click();
  await expect(page.getByRole('button', { name: 'Join the queue' })).toBeVisible();
  await at('06-salon');
  await page.getByRole('button', { name: 'Join the queue' }).click();
  await expect(page.getByRole('heading', { name: '1. Choose a service' })).toBeVisible();
  await at('07-join');
  await page.getByRole('button', { name: 'Confirm and join queue' }).click();
  await expect(vt(page, 'Time left to arrive')).toBeVisible();
  await at('08-queue-not-arrived');
  world.staff.verify(); world.staff.ahead(1);
  await expect(vt(page, /^Arrival verified at /)).toBeVisible(poll);
  await at('09-queue-arrived');
  world.staff.start(); world.staff.propose(1200);
  await expect(vt(page, 'Confirm your price')).toBeVisible(poll);
  await at('10-queue-price');
  await page.getByRole('button', { name: 'Agree to LKR 1,200' }).click();
  world.staff.complete(1200);
  await expect(vt(page, 'Your bill')).toBeVisible(poll);
  await at('11-queue-done');
  await page.getByRole('button', { name: 'Rate your visit' }).click(); await at('12-review-sheet');
  await page.getByRole('button', { name: 'Close' }).last().click();
  await page.getByRole('tab', { name: 'Styles' }).click();
  await expect(page.getByRole('button', { name: 'Buzz Cut', exact: true })).toBeVisible();
  await at('13-styles');
  await page.getByRole('button', { name: 'Buzz Cut', exact: true }).click(); await at('14-style-detail');
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await page.getByRole('tab', { name: 'Visits' }).click(); await at('15-visits');
  await page.getByRole('tab', { name: 'Profile' }).click(); await at('16-profile');
  await page.getByRole('tab', { name: 'Home' }).click();
  await page.getByRole('button', { name: /Notifications/ }).first().click(); await at('17-notifications');
  return clips;
}

for (const width of [320, 375, 393]) {
  test(`nothing is cut off at the screen edge at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 812 });
    const clips = await tour(page, width);
    expect(clips, clips.map(c => `${c.where}: ${c.what} spans ${c.left}..${c.right} of ${c.width}`).join('\n')).toEqual([]);
  });
}

test('signed-in screens fit at 320px', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 812 });
  const world = await start(page, { account: true });
  const clips: Clip[] = [];
  await joinRoyal(page);
  await page.getByRole('tab', { name: 'Profile' }).click(); await page.waitForTimeout(400);
  clips.push(...await clippedElements(page, 'profile-account'));
  void world; void USER;
  expect(clips, clips.map(c => `${c.where}: ${c.what} spans ${c.left}..${c.right}`).join('\n')).toEqual([]);
});
