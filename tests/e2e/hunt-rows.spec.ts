/**
 * Awakened -- a ready hunt never hides the running ones (W1369).
 *
 * Julius, 2026-11-30: "the app still won't let see my other bosses I signed up for". A ready boss took the one row on Habits,
 * and the running hunts' list could not be opened from there until it was struck. (Taps are dispatched: the app's own notices
 * open over Habits at some hours, and they are not what is tested.)
 */
import { test, expect, Page } from '@playwright/test';
import { habitsOn } from './habits-on';
// 2026-12-06 — written before the Holiday Gate: its two bosses would fall on these step counts too, so it stays shut here
test.beforeEach(async ({ page }) => { await page.addInitScript(() => { (window as any).__holidayOff = true; }); });

test.use({ viewport: { width: 393, height: 852 } });
test.use(habitsOn);   // 4.0 — the hunt row is the habits screen's: the Hunts tab draws Ready, the longer hunts and the co-op itself
const KNIGHT = { kill_count: 1, streak: 0, engaged: false, last_defeated_at: '2026-01-01T12:00:00.000Z' };   // opens the C gate
const running = () => ({ kill_count: 0, streak: 0, engaged: true, engaged_at: new Date(Date.now() - 60_000).toISOString(), hunt_started_at: Date.now() - 60_000, hunt_expires_at: Date.now() + 23 * 3600_000 });

// the Wolf and the Strider are beaten already today: left alone, the Wolf's trail takes 11,500 steps by itself on a slow run
const TODAY = () => Object.fromEntries(['the_steel_wolf', 'the_glass_strider'].map((id) => [id, { kill_count: 3, streak: 0, engaged: false, last_defeated_at: new Date().toISOString() }]));
async function boot(page: Page, bosses: Record<string, unknown>, steps: number) {
  await page.addInitScript((b) => {
    const css = '#aw-notice,#boss-result-overlay,#daily-insight-sheet,#daily-insight-overlay,#awakened-splash,#fri-challenge-overlay,#fri-challenge-modal,#upd-banner,.habit-toast{display:none!important;visibility:hidden!important;pointer-events:none!important}';
    const inject = () => { const r = document.head || document.documentElement; if (r && !document.getElementById('e2e-k')) { const s = document.createElement('style'); s.id = 'e2e-k'; s.textContent = css; r.appendChild(s); } };
    inject(); document.addEventListener('DOMContentLoaded', inject);
    // a seeded vow makes the morning briefing eligible (it opens late and takes the taps: CI, 2026-12-01, 4 AM UTC): shown today
    { const d = new Date(); localStorage.setItem('hb_daily_insight_last_shown', d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0')); }
    ['hb_onboarding_seen_v2', 'hb_welcomed', 'hb_hunter_name_claimed', 'hb_cloud_restore_dismissed', 'hb_bosses_engagement_migrated', 'hb_first_completion_bonus_v1', 'hb_tour_first_vow_v1', 'hb_tour_welcome_back_v1', 'hb_tour_day3_v1', 'hb_tour_day7_v1',
      'hb_fg_guide_v1', 'hb_fm_pointer_seen', 'hb_notif_perm_requested', 'hb_tour_quests_v1', 'hb_tour_items_v1', 'hb_healthkit_prompted'].forEach((k) => localStorage.setItem(k, '1'));
    localStorage.setItem('hb_habits', JSON.stringify([{ id: 'r-a', name: 'First vow', emoji: '-', difficulty: 'easy', type: 'build', custom: true, primaryStat: 'WILL' }]));
    localStorage.setItem('hb_whats_new_seen', '99.99.99'); localStorage.setItem('hb_onboarding_first_xp_date', '2026-01-01');
    localStorage.setItem('hb_dd_v1', JSON.stringify({ day: 3, sealed: [true, true, true], done: true, startedAt: 1 }));
    localStorage.setItem('hb_souls', JSON.stringify({ balance: 500, totalEarned: 500, totalSpent: 0, lastDailyBonusDate: '2999-01-01' }));
    localStorage.setItem('hb_bosses', JSON.stringify(b));
  }, { ...TODAY(), ...bosses });
  await page.goto('/');
  await page.waitForFunction(() => !!(window as any).__readyHunt && !!(window as any).__renderHuntRow && !!(window as any).Health);
  await page.locator('#tab-habits').click();
  await page.evaluate((n) => {
    const H = (window as any).Health;
    H.isAvailable = () => true; H.permissionStatus = () => 'granted';
    const t0 = new Date(); t0.setHours(0, 0, 0, 0);
    H.getStepsToday = async () => n; H.getStepsBetween = async (s: string) => (Date.parse(s) >= t0.getTime() ? n : 0);   // today's alone: every day's would take the weekly bosses
    for (const z of ['getFlightsClimbedToday', 'getFlightsClimbedBetween', 'getActiveEnergyBetween']) H[z] = async () => 0;
    for (const z of ['getStrengthWorkoutsBetween', 'getAnyWorkoutsBetween']) H[z] = async () => [];
    for (const z of ['getSleepLastNight', 'getAnyWorkoutsToday', 'getStrengthWorkoutsToday']) H[z] = async () => null;
    H.getSleepBetween = async () => ({ byDate: {} });
  }, steps);
  await page.evaluate(() => (window as any).__readyHunt.scan());
  await page.evaluate(() => { const c = document.querySelector('#rh-sheet.rh-sheet--on [data-rh-close]') as HTMLElement | null; if (c) c.click(); (window as any).__renderHuntRow(); });
  await page.waitForTimeout(900);
  await page.evaluate(() => { const c = document.querySelector('#rh-sheet.rh-sheet--on [data-rh-close]') as HTMLElement | null; if (c) c.click(); });
  await page.waitForTimeout(400);
}
const ready = (page: Page) => page.locator('#hunt-row.hunt-row--ready');
const under = (page: Page) => page.locator('#hunt-row-running');

test("Julius's screen: the ready one, and the running hunts under it, one tap from their list", async ({ page }) => {
  await boot(page, { the_furnace_knight: { ...KNIGHT, ...running(), kill_count: 1 }, the_carouser: running() }, 11_500);
  await expect(ready(page)).toBeVisible();
  await expect(under(page)).toBeVisible();
  const order = await page.evaluate(() => document.getElementById('hunt-row')!.nextElementSibling!.id);
  expect(order).toBe('hunt-row-running');
  await expect(under(page).locator('.hunt-row-more')).toHaveText('+1');
  await under(page).dispatchEvent('click');
  await expect(page.locator('#hunt-list-overlay')).toContainText('YOUR HUNTS');
  await expect(page.locator('#hunt-list-overlay')).toContainText('The Furnace Knight');
  await expect(page.locator('#hunt-list-overlay')).toContainText('The Carouser');
  await page.locator('.hunt-list-close').dispatchEvent('click');
  await ready(page).dispatchEvent('click');
  await expect(page.locator('#rh-sheet.rh-sheet--on')).toBeVisible();   // the ready one still opens its strike
});
test('drawn again and again, there is one of each', async ({ page }) => {
  await boot(page, { the_furnace_knight: { ...KNIGHT, ...running(), kill_count: 1 } }, 11_500);
  await page.evaluate(() => { for (let i = 0; i < 5; i++) (window as any).__renderHuntRow(); });
  await expect(page.locator('#hunt-row')).toHaveCount(1);
  await expect(under(page)).toHaveCount(1);
});
test('a ready one and nothing running: one row', async ({ page }) => {
  await boot(page, { the_furnace_knight: KNIGHT }, 11_500);
  await expect(ready(page)).toBeVisible();
  await expect(under(page)).toHaveCount(0);
});
test('hunts running and nothing ready: the one row, as before', async ({ page }) => {
  await boot(page, { the_furnace_knight: { ...KNIGHT, ...running(), kill_count: 1 }, the_carouser: running() }, 300);
  await expect(page.locator('#hunt-row')).toBeVisible();
  await expect(ready(page)).toHaveCount(0);
  await expect(under(page)).toHaveCount(0);
  await page.locator('#hunt-row').dispatchEvent('click');
  await expect(page.locator('#hunt-list-overlay')).toContainText('YOUR HUNTS');
});
test('once the ready one is gone, the running hunts take the row back', async ({ page }) => {
  await boot(page, { the_furnace_knight: { ...KNIGHT, ...running(), kill_count: 1 } }, 11_500);
  await expect(under(page)).toBeVisible();
  await page.evaluate(async () => { const H = (window as any).Health; H.getStepsToday = async () => 100; H.getStepsBetween = async () => 100; await (window as any).__readyHunt.scan(); (window as any).__renderHuntRow(); });
  await expect(under(page)).toHaveCount(0);
  await expect(page.locator('#hunt-row')).toContainText('The Furnace Knight');
});

test("Julius's phone as it was on 3.0.34, opened on this build: the win is back, the Wraith is not offered, every hunt is listed, and tomorrow's Wraith is a fresh one", async ({ page }) => {
  const day = (n: number) => { const d = new Date(); d.setDate(d.getDate() - n); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  await page.addInitScript(([a, b]) => { if (sessionStorage.getItem('__jul')) return; sessionStorage.setItem('__jul', '1'); localStorage.setItem('hb_kill_reward_the_marathon_wraith_' + a, '1'); localStorage.setItem('hb_kill_reward_the_marathon_wraith_' + b, '1');
    localStorage.setItem('hb_hunt_history', JSON.stringify([{ mode: 'solo', boss_id: 'the_marathon_wraith', result: 'win', ts: Date.now() - 2 * 3600_000 }, { mode: 'solo', boss_id: 'the_marathon_wraith', result: 'win', ts: Date.now() - 24 * 3600_000 }])); }, [day(0), day(1)]);
  await boot(page, { the_furnace_knight: { ...KNIGHT, ...running(), kill_count: 1 }, the_carouser: running(), the_steel_wolf: { kill_count: 4, streak: 0, engaged: false, last_defeated_at: new Date().toISOString() }, the_glass_strider: { kill_count: 3, streak: 0, engaged: false, last_defeated_at: new Date().toISOString() },
    the_marathon_wraith: { kill_count: 1, streak: 0, engaged: false, last_defeated_at: new Date(Date.now() - 24 * 3600_000).toISOString() } }, 11_500);
  const wraith = () => page.evaluate(() => JSON.parse(localStorage.getItem('hb_bosses')!).the_marathon_wraith);
  expect((await wraith()).kill_count).toBe(2);
  expect(await page.evaluate(() => (window as any).__readyHunt.offers() as string[])).not.toContain('the_marathon_wraith');
  await expect(page.locator('#hunt-row')).not.toContainText('Marathon Wraith');
  const list = page.locator('#hunt-list-overlay');
  await (await under(page).count() ? under(page) : page.locator('#hunt-row')).dispatchEvent('click');
  await expect(list).toContainText('The Furnace Knight');
  await expect(list).toContainText('The Carouser');
  await page.locator('.hunt-list-close').dispatchEvent('click');
  // the next day: yesterday's reward is not today's, so the Wraith can be taken again, and pays
  await page.evaluate((d) => { localStorage.removeItem('hb_kill_reward_the_marathon_wraith_' + d); const all = JSON.parse(localStorage.getItem('hb_bosses')!); all.the_marathon_wraith.last_defeated_at = new Date(Date.now() - 26 * 3600_000).toISOString(); localStorage.setItem('hb_bosses', JSON.stringify(all)); }, day(0));
  await page.evaluate(() => (window as any).__readyHunt.scan());
  expect(await page.evaluate(() => (window as any).__readyHunt.offers() as string[])).toContain('the_marathon_wraith');
});
