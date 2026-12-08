/**
 * Awakened -- the red edge and the heartbeat are for a hunt that can still be won (W1425).
 *
 * Owner, 2026-12-02: Galilea's phone ran red and buzzed through a Calorie Colossus she could not win (25 of 1,000 kcal,
 * no calorie data). Now the crunch shows only in a hunt's last 10% when the hunter is at least halfway (and not done),
 * and the phone beats three soft double-taps the first time a hunt enters it, never again for that hunt.
 */
import { test, expect, Page } from '@playwright/test';

test.use({ viewport: { width: 393, height: 852 } });
const HOUR = 3600_000;

async function boot(page: Page) {
  await page.addInitScript(() => {
    const css = '#aw-notice,#boss-result-overlay,#daily-insight-sheet,#daily-insight-overlay,#awakened-splash,#fri-challenge-overlay,#fri-challenge-modal,#upd-banner,.habit-toast{display:none!important;visibility:hidden!important;pointer-events:none!important}';
    const inject = () => { const r = document.head || document.documentElement; if (r && !document.getElementById('e2e-k')) { const s = document.createElement('style'); s.id = 'e2e-k'; s.textContent = css; r.appendChild(s); } };
    inject(); document.addEventListener('DOMContentLoaded', inject);
    ['hb_onboarding_seen_v2', 'hb_welcomed', 'hb_hunter_name_claimed', 'hb_cloud_restore_dismissed', 'hb_bosses_engagement_migrated', 'hb_first_completion_bonus_v1', 'hb_tour_first_vow_v1', 'hb_tour_welcome_back_v1', 'hb_tour_day3_v1', 'hb_tour_day7_v1',
      'hb_fg_guide_v1', 'hb_fm_pointer_seen', 'hb_notif_perm_requested', 'hb_tour_quests_v1', 'hb_tour_items_v1', 'hb_healthkit_prompted'].forEach((k) => localStorage.setItem(k, '1'));
    localStorage.setItem('hb_whats_new_seen', '99.99.99'); localStorage.setItem('hb_onboarding_first_xp_date', '2026-01-01');
    // every haptic lands here on the web build (Capacitor Haptics is the phone's path)
    (window as any).__buzz = 0;
    try { Object.defineProperty(navigator, 'vibrate', { configurable: true, value: () => { (window as any).__buzz++; return true; } }); } catch (_) {}
  });
  await page.goto('/');
  await page.waitForFunction(() => !!(window as any).__crunchTick && !!(window as any).__huntSoloProgress);
  expect(await page.evaluate(() => !!((window as any).Capacitor && (window as any).Capacitor.Plugins && (window as any).Capacitor.Plugins.Haptics))).toBe(false);
}
const hunt = (start: number, hours: number, extra: Record<string, unknown>) =>
  ({ kill_count: 0, streak: 0, engaged: true, engaged_at: new Date(start).toISOString(), hunt_started_at: start, hunt_expires_at: start + hours * HOUR, ...extra });
async function setBosses(page: Page, b: Record<string, unknown>) {
  await page.evaluate((x) => { localStorage.setItem('hb_bosses', JSON.stringify(x)); (window as any).__crunchPreview(false); }, b);
}
const tick = (page: Page) => page.evaluate(() => (window as any).__crunchTick());
const vignette = (page: Page) => page.evaluate(() => !!document.querySelector('#sys-crunch-vignette'));
const buzz = (page: Page) => page.evaluate(() => (window as any).__buzz as number);

test("Galilea's Colossus: a hunt that can't be won stays quiet; one that can turns red", async ({ page }) => {
  await boot(page);
  const now = Date.now(), late = now - 23 * HOUR, early = now - 19 * HOUR;   // a 24-hour hunt: 1 hour left (its last 10%), or 5
  const cases: Array<[string, Record<string, unknown>, string | null]> = [
    ['Colossus, 25 of 1,200 kcal, last hour', { the_calorie_colossus: hunt(late, 24, { energy_progress: 25 }) }, null],
    ['Colossus, 720 of 1,200 kcal, last hour', { the_calorie_colossus: hunt(late, 24, { energy_progress: 720 }) }, 'the_calorie_colossus'],
    ['Wolf, 400 of 2,000 steps, last hour', { the_steel_wolf: hunt(late, 24, { step_progress: 400 }) }, null],
    ['Wolf, 1,000 of 2,000 steps, last hour', { the_steel_wolf: hunt(late, 24, { step_progress: 1000 }) }, 'the_steel_wolf'],
    ['Wolf, 1,200 of 2,000 steps, 5 hours left', { the_steel_wolf: hunt(early, 24, { step_progress: 1200 }) }, null],
    ['Wolf, 2,000 of 2,000 steps (done), last hour', { the_steel_wolf: hunt(late, 24, { step_progress: 2000 }) }, null],
    ['Iron Warden, one workout (no halfway), last hour', { the_iron_warden: hunt(late, 24, {}) }, null],
  ];
  for (const [name, b, want] of cases) {
    await setBosses(page, b);
    const got = await tick(page);
    expect(got ? got.id : null, name).toBe(want);
    expect(await vignette(page), name).toBe(want !== null);
  }
  // the colossus was still engaged and read as 2.1% (25 of 1,200, W1497) (the quiet case above is the gate, not a missing hunt)
  await setBosses(page, { the_calorie_colossus: hunt(late, 24, { energy_progress: 25 }) });
  expect(await page.evaluate(() => (window as any).__huntSoloProgress('the_calorie_colossus').pct)).toBeCloseTo(25 / 1200, 3);
});

test('the heartbeat: three double-taps the first time a hunt turns red, never again for that hunt', async ({ page }) => {
  await boot(page);
  const start = Date.now() - 23 * HOUR;
  await setBosses(page, { the_steel_wolf: hunt(start, 24, { step_progress: 1200 }) });
  await page.evaluate(() => { (window as any).__buzz = 0; });
  expect((await tick(page)).id).toBe('the_steel_wolf');
  await page.waitForTimeout(2700);
  expect(await buzz(page)).toBe(6);
  // the 60s check comes round again: the red edge stays, the phone stays still
  await tick(page);
  await page.waitForTimeout(2700);
  expect(await buzz(page)).toBe(6);
  expect(await vignette(page)).toBe(true);
  // a new session on the same hunt: still no beat
  await page.reload();
  await page.waitForFunction(() => !!(window as any).__crunchTick);
  await page.evaluate(() => { (window as any).__buzz = 0; });
  expect((await tick(page)).id).toBe('the_steel_wolf');
  await page.waitForTimeout(2700);
  expect(await buzz(page)).toBe(0);
  expect(await vignette(page)).toBe(true);
  // the next hunt of the same boss gets its own beat
  await page.evaluate((s) => { const b = JSON.parse(localStorage.getItem('hb_bosses') || '{}'); b.the_steel_wolf.hunt_started_at = s; b.the_steel_wolf.hunt_expires_at = s + 24 * 3600_000; localStorage.setItem('hb_bosses', JSON.stringify(b)); }, start + 60_000);
  await tick(page);
  await page.waitForTimeout(2700);
  expect(await buzz(page)).toBe(6);
});

test('reduced motion: no red edge, no beat', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await boot(page);
  await setBosses(page, { the_steel_wolf: hunt(Date.now() - 23 * HOUR, 24, { step_progress: 1200 }) });
  await page.evaluate(() => { (window as any).__buzz = 0; });
  await tick(page);
  await page.waitForTimeout(2700);
  expect(await vignette(page)).toBe(false);
  expect(await buzz(page)).toBe(0);
});
