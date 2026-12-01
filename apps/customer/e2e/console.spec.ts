import { test, expect } from '@playwright/test';
import { joinRoyal, start, vl, vt } from './groomio';
// Guards against React errors, which surface as a blocking dev overlay on web.
test('no React errors while browsing and joining a queue', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', m => {
    if (m.type() !== 'error' || /Failed to load resource|LoadEnclaveImageW/.test(m.text())) return;
    void Promise.all(m.args().map(a => a.jsonValue().catch(() => '?'))).then(v => errors.push(v.slice(1, 3).map(String).join(' ') || String(v[0]).slice(0, 200)));
  });
  const world = await start(page);
  await joinRoyal(page);
  world.staff.verify(); world.staff.start(); world.staff.propose(900);
  await expect(vt(page, 'Confirm your price')).toBeVisible({ timeout: 12000 });
  expect(errors).toEqual([]);
});
