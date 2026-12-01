import { test, expect } from '@playwright/test';
import { joinRoyal, start, vl, vt } from './groomio';

test('catalogue filters, guest favourites and angle gallery', async ({ page }) => {
  await start(page);
  await page.getByRole('tab', { name: 'Styles' }).click();
  await expect(vt(page, 'Favourites are kept for this session only. Create an account to keep them.')).toBeVisible();
  const cards = page.getByRole('button', { name: /^(Buzz Cut|Mid Taper Fade|Low Skin Fade|Short Boxed Beard)$/ });
  await expect(cards).toHaveCount(4);
  await page.getByRole('button', { name: 'Taper and Fade' }).click();
  await expect(cards).toHaveCount(2);
  await page.getByRole('button', { name: 'All', exact: true }).click();
  await page.getByRole('button', { name: 'Save to favourites: Buzz Cut' }).click();
  await expect(vt(page, 'Saved for this session. Create an account to keep favourites.')).toBeVisible();
  await page.getByRole('button', { name: 'Favourites', exact: true }).click();
  await expect(cards).toHaveCount(1);
  await page.getByRole('button', { name: 'Remove from favourites: Buzz Cut' }).click();
  await expect(vt(page, 'Nothing here yet. Tap the heart on a style to save it.')).toBeVisible();
  await page.getByRole('button', { name: 'Favourites', exact: true }).click();

  await page.getByTestId('styles').getByRole('button', { name: 'Buzz Cut', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Buzz Cut' })).toBeVisible();
  await expect(vt(page, 'Short Haircuts').first()).toBeVisible();
  await expect(vt(page, 'Front view · 1 of 3')).toBeVisible();
  await page.getByRole('button', { name: 'Show Side view' }).click();
  await expect(vt(page, 'Side view · 2 of 3')).toBeVisible();
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await page.getByTestId('styles').getByRole('button', { name: 'Short Boxed Beard', exact: true }).click();
  await expect(vt(page, 'Photographs for this style have not been added yet.')).toBeVisible();
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await page.getByTestId('styles').getByRole('button', { name: 'Mid Taper Fade', exact: true }).click();
  await expect(vt(page, 'Blow-dry forward, finish with matte paste.')).toBeVisible();
  await page.getByRole('button', { name: 'Select this hairstyle' }).click();
  await expect(vt(page, 'Mid Taper Fade selected.')).toBeVisible();
  await expect(vt(page, 'Selected for your next queue. Choose a salon to attach it.')).toBeVisible();
  await page.getByRole('button', { name: 'Clear' }).click();
  await expect(vt(page, 'Selected for your next queue. Choose a salon to attach it.')).toHaveCount(0);
});

test('a style chosen after joining is sent to the barber', async ({ page }) => {
  const world = await start(page);
  await joinRoyal(page);
  await page.getByRole('button', { name: 'Choose style' }).click();
  await page.getByRole('button', { name: 'Low Skin Fade', exact: true }).click();
  await expect(vt(page, 'Hairstyle updated to Low Skin Fade. Your barber has been informed.')).toBeVisible();
  await expect(vt(page, /^Barber informed of your change at /)).toBeVisible();
  await page.getByRole('tab', { name: 'Styles' }).click();
  await page.getByTestId('styles').getByRole('button', { name: 'Buzz Cut', exact: true }).click();
  await page.getByRole('button', { name: 'Use for my queue' }).click();
  await expect(vt(page, 'Hairstyle updated to Buzz Cut. Your barber has been informed.')).toBeVisible();
  await expect(page.getByTestId('queue').getByRole('button', { name: 'Buzz Cut', exact: true })).toBeVisible();
  expect(world.calls.filter(c => c.action === 'style').map(c => c.data.style)).toEqual(['taper-low-skin-fade', 'short-hair-buzz-cut']);
});

test('an account keeps favourites on the server and shows them on the profile', async ({ page }) => {
  const world = await start(page, { account: true });
  await page.getByRole('tab', { name: 'Styles' }).click();
  await expect(vt(page, 'Favourites are kept for this session only.', { exact: false })).toHaveCount(0);
  await page.getByRole('button', { name: 'Save to favourites: Low Skin Fade' }).click();
  await expect(vt(page, 'Saved to favourites')).toBeVisible();
  expect(world.favourites).toEqual(['taper-low-skin-fade']);
  await page.getByRole('tab', { name: 'Profile' }).click();
  await expect(vt(page, 'Favourite styles')).toBeVisible();
  await expect(page.getByTestId('profile').getByRole('button', { name: 'Low Skin Fade', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Edit' }).click();
  await page.getByRole('dialog').getByLabel('Name').fill('Amal P');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(vt(page, 'Profile updated.')).toBeVisible();
  await expect(vt(page, 'Amal P', { exact: true })).toBeVisible();
});
