/**
 * W1450 — Walk on (owner 2026-12-04: "I want to make sure E-Rank Hunters with no friends and no sleep device have an opportunity
 * to level up quickly"; "yes build it...how does it get celebrated?"). Once the step boss of the hunter's own rank is beaten today,
 * the Steps road goes on to 1.5 and 2 times its goal; each mark reached glows gold and, tapped, pays a day's win (25 XP, inside the
 * day's 100) with a strike's drop.
 */
import { test, expect, Page } from '@playwright/test';

test.use({ storageState: { cookies: [], origins: [] } });

const key = (n: number) => { const d = new Date(); d.setDate(d.getDate() - n); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const beatenNow = { kill_count: 1, streak: 0, engaged: false, last_defeated_at: new Date().toISOString() };
const LB = (steps: number) => JSON.stringify({ steps_daily: { [key(0)]: steps }, flights_daily: {}, energy_daily: {}, sleep_hours_daily: {}, workout_daily: {} });
const NOBONUS = { hb_stat_bonuses: JSON.stringify(['STR', 'VIT', 'INT', 'FOCUS', 'WILL', 'WLT'].flatMap((s) => [5, 10, 15, 20].map((l) => s + '_' + l))) };

async function boot(page: Page, extra: Record<string, string>) {
  await page.addInitScript((ls) => {
    const css = '#aw-notice,#boss-result-overlay,#daily-insight-sheet,#daily-insight-overlay,#awakened-splash,#fri-challenge-overlay,#fri-challenge-modal,#upd-banner,.habit-toast,#rh-sheet,#rh-scrim,.ach-toast,#ach-toast{display:none!important;visibility:hidden!important;pointer-events:none!important}';
    const inject = () => { const r = document.head || document.documentElement; if (r && !document.getElementById('e2e-k')) { const s = document.createElement('style'); s.id = 'e2e-k'; s.textContent = css; r.appendChild(s); } };
    inject(); document.addEventListener('DOMContentLoaded', inject);
    if (sessionStorage.getItem('__wo')) return; sessionStorage.setItem('__wo', '1');
    { const d = new Date(); localStorage.setItem('hb_daily_insight_last_shown', d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0')); }
    ['hb_onboarding_seen_v2', 'hb_welcomed', 'hb_hunter_name_claimed', 'hb_cloud_restore_dismissed', 'hb_bosses_engagement_migrated', 'hb_first_completion_bonus_v1', 'hb_tour_first_vow_v1', 'hb_tour_welcome_back_v1', 'hb_tour_day3_v1', 'hb_tour_day7_v1',
      'hb_fg_guide_v1', 'hb_fm_pointer_seen', 'hb_notif_perm_requested', 'hb_tour_quests_v1', 'hb_tour_items_v1', 'hb_healthkit_prompted', 'hb_asc_nudge_v1', 'hb_v4_letter'].forEach((k) => localStorage.setItem(k, '1'));
    localStorage.setItem('hb_habits', JSON.stringify([{ id: 'r-a', name: 'Hydrate', emoji: '', difficulty: 'easy', type: 'build', primaryStat: 'VIT' }]));   // a hunter who has played: no first-run screens
    localStorage.setItem('hb_completions', JSON.stringify({ '2026-06-01': ['r-a'] }));
    localStorage.setItem('hb_v4', '{"at":1,"fresh":1}');
    localStorage.setItem('hb_whats_new_seen', '99.99.99'); localStorage.setItem('hb_onboarding_first_xp_date', '2026-01-01');
    localStorage.setItem('hb_dd_v1', JSON.stringify({ day: 3, sealed: [true, true, true], done: true, startedAt: 1 }));
    localStorage.setItem('hb_souls', JSON.stringify({ balance: 500, totalEarned: 500, totalSpent: 0, lastDailyBonusDate: '2999-01-01' }));
    Object.entries(ls as Record<string, string>).forEach(([k, v]) => localStorage.setItem(k, v));
  }, extra);
  await page.goto('/');
  await page.waitForFunction(() => !!(window as any).__v4 && !!(window as any).AwakenedEconomy);
  await page.waitForTimeout(700);
  await page.locator('#tab-habits').dispatchEvent('click');
}
// a C hunter (1,000 XP): The Marathon Wraith, 4,000 steps, is the step boss of their rank; its marks are 6,000 and 8,000
const C = (steps: number, beaten: boolean, more: Record<string, string> = {}) => ({
  ...NOBONUS, hb_points: '1000', hb_leaderboard: LB(steps),
  ...(beaten ? { hb_bosses: JSON.stringify({ the_marathon_wraith: beatenNow }), ['hb_kill_reward_the_marathon_wraith_' + key(0)]: '1' } : {}),
  ...more,
});
const pts = (page: Page) => page.evaluate(() => { (window as any).__v4.settle(); return Number(localStorage.getItem('hb_points')); });

test('the economy: the marks stand at 1.5 and 2 times the goal', async ({ page }) => {
  await boot(page, C(0, false));
  expect(await page.evaluate(() => [2000, 3000, 4000, 5000, 6000, 7000].map((g) => (window as any).AwakenedEconomy.walkOnMarks(g)))).toEqual(
    [[3000, 4000], [4500, 6000], [6000, 8000], [7500, 10000], [9000, 12000], [10500, 14000]]);
});

test('no marks until the step boss of the hunter\'s rank is beaten today', async ({ page }) => {
  await boot(page, C(8500, false));
  const steps = page.locator('#hunt-board .r5[data-hl-road="steps"]');
  await expect(steps).toHaveCount(1);
  await expect(steps.locator('.b5[data-hl-id^="walk_on_"]')).toHaveCount(0);
});

test('beaten and walked past both: two marks glow; each tap pays 25 once, with the drop', async ({ page }) => {
  await boot(page, C(8500, true));
  const steps = page.locator('#hunt-board .r5[data-hl-road="steps"]');
  const m1 = steps.locator('.b5[data-hl-id="walk_on_1_the_marathon_wraith"]'), m2 = steps.locator('.b5[data-hl-id="walk_on_2_the_marathon_wraith"]');
  await expect(m1.locator('.b5-pl')).toHaveText('6,000');
  await expect(m2.locator('.b5-pl')).toHaveText('8,000');
  await expect(m1).toHaveClass(/\bs-ready\b/); await expect(m2).toHaveClass(/\bs-ready\b/);
  await expect(m1.locator('img').first()).toHaveAttribute('src', /marathon/i);   // the Wraith's own face
  await expect(steps.locator('[data-hl-line]')).toContainText('Walk on');
  await expect(steps.locator('[data-hl-line]')).toContainText('2 ready');
  await expect(steps.locator('[data-hl-line]')).toContainText('+50 XP');
  const p0 = await pts(page);
  await m1.dispatchEvent('click');
  await expect(steps.locator('[data-hl-line]')).toContainText('+25 XP');   // the line says what it paid
  await expect(m1).toHaveClass(/\bs-won\b/, { timeout: 3000 });
  await expect(page.locator('#xp-strip [data-hx-xp]')).toHaveText('25', { timeout: 3000 });   // flown into the day's XP
  expect(await pts(page)).toBe(p0 + 25);
  await page.waitForTimeout(2200);   // the drop lets go
  await m2.dispatchEvent('click');
  await expect(m2).toHaveClass(/\bs-won\b/, { timeout: 3000 });
  expect(await pts(page)).toBe(p0 + 50);
  expect(await page.evaluate((k) => JSON.parse(localStorage.getItem('hb_walk_on')!)[k], key(0))).toEqual({ the_marathon_wraith: [1, 2] });
  expect(await page.evaluate((k) => JSON.parse(localStorage.getItem('hb_win_days') || '{}')[k] || 0, key(0))).toBe(0);   // a mark wins no hunt (Five in a Day)
  await page.waitForTimeout(2200);
  await page.reload();
  await page.waitForFunction(() => !!(window as any).__v4);
  await page.locator('#tab-habits').dispatchEvent('click');
  await expect(m1).toHaveClass(/\bs-won\b/); await expect(m2).toHaveClass(/\bs-won\b/);
  await expect(page.locator('#hunt-board [data-hx-walk]')).toHaveCount(0);
  expect(await pts(page)).toBe(p0 + 50);
});

test('short of a mark: it waits on the road and the line counts down to it', async ({ page }) => {
  await boot(page, C(5000, true));
  const steps = page.locator('#hunt-board .r5[data-hl-road="steps"]');
  const m1 = steps.locator('.b5[data-hl-id="walk_on_1_the_marathon_wraith"]');
  await expect(m1).toHaveClass(/\bs-target\b/);
  await expect(steps.locator('[data-hx-walk]')).toHaveCount(0);
  await expect(steps.locator('[data-hl-line]')).toContainText('Walk on');
  await expect(steps.locator('[data-hl-line]')).toContainText('1,000 to go · +25 XP');
});

test('the day\'s 100 already paid: a mark reached stays unlit and pays nothing', async ({ page }) => {
  await boot(page, C(8500, true, { hb_win_ledger: JSON.stringify({ [key(0)]: { raw: 100, co: {} } }) }));
  const steps = page.locator('#hunt-board .r5[data-hl-road="steps"]');
  await expect(steps.locator('.b5[data-hl-id^="walk_on_"]')).toHaveCount(2);
  await expect(steps.locator('[data-hx-walk]')).toHaveCount(0);
  await expect(steps.locator('.b5[data-hl-id^="walk_on_"].s-ready')).toHaveCount(0);
});

test('an E hunter: The Steel Wolf beaten, 4,000 steps fills both marks', async ({ page }) => {
  await boot(page, { ...NOBONUS, hb_points: '0', hb_leaderboard: LB(4000), hb_bosses: JSON.stringify({ the_steel_wolf: beatenNow }), ['hb_kill_reward_the_steel_wolf_' + key(0)]: '1' });
  const steps = page.locator('#hunt-board .r5[data-hl-road="steps"]');
  await expect(steps.locator('.b5[data-hl-id="walk_on_1_the_steel_wolf"] .b5-pl')).toHaveText('3,000');
  await expect(steps.locator('.b5[data-hl-id="walk_on_2_the_steel_wolf"] .b5-pl')).toHaveText('4,000');
  await expect(steps.locator('[data-hx-walk]')).toHaveCount(2);
});
