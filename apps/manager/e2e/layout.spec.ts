import { test, expect, type Page } from '@playwright/test';
import { createWorld, signIn, vl, vt } from './business';

// Guards against React errors, which surface as a blocking dev overlay on web.
function watchErrors(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e).slice(0, 200)));
  page.on('console', m => {
    if (m.type() !== 'error' || /Failed to load resource|LoadEnclaveImageW/.test(m.text())) return;
    errors.push(m.text().slice(0, 200));
  });
  return errors;
}
const overflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

test('no React errors through a full barber service', async ({ page }) => {
  const errors = watchErrors(page);
  const world = createWorld();
  const kasun = world.customer.join({ name: 'Kasun', style: true });
  await signIn(page, 'barber', world);
  await page.getByRole('button', { name: 'Verify arrival' }).first().click();
  await vl(page, "Customer's 6-digit arrival code").fill(kasun.code);
  await page.getByRole('button', { name: 'Verify and mark arrived' }).click();
  await page.getByTestId('entry-UN001').getByRole('button', { name: 'View reference photo' }).click();
  await expect(page.getByRole('heading', { name: 'Kasun · UN001' })).toBeVisible();
  await page.getByRole('button', { name: 'Close' }).last().click();
  await page.getByTestId('entry-UN001').getByRole('button', { name: 'Start service' }).click();
  await vl(page, 'Final price (LKR)').fill('1000');
  await page.getByRole('button', { name: 'Customer agreed in person' }).click();
  await page.getByRole('button', { name: 'COMPLETE SERVICE' }).click();
  await page.getByRole('button', { name: 'Confirm and record LKR 1,000' }).click();
  await expect(vt(page, /Completed Kasun/)).toBeVisible();
  expect(errors).toEqual([]);
});

for (const [w, h] of [[320, 700], [393, 852], [800, 1000]] as const) {
  test(`no sideways overflow at ${w}px on every owner and front-desk tab`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    const errors = watchErrors(page);
    const world = createWorld();
    world.customer.join({ name: 'Kasun Perera with a long name', style: true, notes: 'Please keep the top longer and use scissors only on the sides.' });
    world.customer.join({ name: 'Ayesha', branch: 'kandy' });
    await signIn(page, 'owner', world);
    for (const tab of ['Dashboard', 'Queue', 'Branches', 'Staff', 'Services']) {
      await page.getByRole('tab', { name: tab }).click();
      await page.waitForTimeout(300);
      expect(await overflow(page), `${tab} at ${w}px`).toBeLessThanOrEqual(0);
    }
    expect(errors).toEqual([]);
  });
}
