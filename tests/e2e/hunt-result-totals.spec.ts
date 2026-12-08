/**
 * Awakened -- a boss judged on totals reads its whole total on the result screen (W1497).
 *
 * Owner, 2026-12-08, on a Starved Sentinel win that read "5,381 / 2,000 steps · 269%": the screen measured one day
 * against one day's bar when the boss asks for a total over three days. A totals boss (W1196: steps, flights or workout
 * minutes over 2-3 days) now shows its best run of that many days against the whole total; a one-day boss is unchanged.
 */
import { test, expect, Page } from '@playwright/test';

test.use({ viewport: { width: 393, height: 852 }, timezoneId: 'America/Los_Angeles' });

async function boot(page: Page) {
  await page.addInitScript(() => {
    ['hb_onboarding_seen_v2', 'hb_welcomed', 'hb_hunter_name_claimed', 'hb_cloud_restore_dismissed', 'hb_bosses_engagement_migrated', 'hb_healthkit_prompted'].forEach((k) => localStorage.setItem(k, '1'));
    localStorage.setItem('hb_whats_new_seen', '99.99.99');
  });
  await page.goto('/');
  await page.waitForFunction(() => !!(window as any).__hr && !!(window as any).__hr.data);
}
// steps_daily for the last days, newest last: setSteps(page, [a, b, c]) puts c on today
async function setSteps(page: Page, days: number[]) {
  await page.evaluate((v) => {
    const lb = JSON.parse(localStorage.getItem('hb_leaderboard') || '{}');
    lb.steps_daily = {};
    v.forEach((n, i) => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - (v.length - 1 - i)); lb.steps_daily[d.toLocaleDateString('en-CA')] = n; });
    localStorage.setItem('hb_leaderboard', JSON.stringify(lb));
  }, days);
}
const data = (page: Page, evt: Record<string, unknown>) => page.evaluate((e) => {
  const d = (window as any).__hr.data(e);
  return { did: d.did ?? null, ask: d.ask ?? null, best: d.best ?? null, label: d.bestLabel ?? null };
}, evt);

test('the Starved Sentinel win reads its three days against 25,500, not one day against one day', async ({ page }) => {
  await boot(page);
  await setSteps(page, [8000, 9000, 9500]);
  const won = await data(page, { outcome: 'victory', bossId: 'the_starved_sentinel', bossName: 'The Starved Sentinel', rank: 'S', kill_count: 1, souls: 1600 });
  expect(won).toEqual({ did: 26500, ask: 25500, best: null, label: null });
  // short of the total: the win screen says "Condition met" rather than a number below the ask
  await setSteps(page, [2000, 1500, 1881]);
  expect((await data(page, { outcome: 'victory', bossId: 'the_starved_sentinel', bossName: 'The Starved Sentinel', rank: 'S', kill_count: 1 })).did).toBeNull();
});

test('a lost totals hunt shows its best run of days; a one-day boss keeps its best day', async ({ page }) => {
  await boot(page);
  await setSteps(page, [3000, 7000, 6000, 1000]);
  const lost = await data(page, { outcome: 'failed', bossId: 'the_worldspine', bossName: 'The Worldspine', rank: 'S', hunt_started_at: Date.now() - 4 * 86400000 });
  expect(lost).toEqual({ did: null, ask: 25500, best: 16000, label: 'Best 3 days' });
  const wolf = await data(page, { outcome: 'victory', bossId: 'the_steel_wolf', bossName: 'The Steel Wolf', rank: 'E', kill_count: 1 });
  expect(wolf).toEqual({ did: 7000, ask: 2000, best: null, label: null });
});
