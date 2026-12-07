/**
 * W1460 — the Holiday Gate's two bosses on Today's Roads (owner 2026-12-06: "Holiday bosses need to appear on the xp line as
 * well"). While the event runs, the Sleigh Wraith stands on the Steps road at 5,000 and the Chimney Warden on the Flights road
 * at 4; tapped, each names what is left and what it pays (a day's win at the hunter's own rank). They fall on their own.
 */
import { test, expect, Page } from '@playwright/test';

test.use({ storageState: { cookies: [], origins: [] } });

const DAY = '2026-12-20';
const LB = (steps: number, flights: number) => JSON.stringify({ steps_daily: { [DAY]: steps }, flights_daily: { [DAY]: flights }, energy_daily: {}, sleep_hours_daily: {}, workout_daily: {} });
const NOBONUS = { hb_stat_bonuses: JSON.stringify(['STR', 'VIT', 'INT', 'FOCUS', 'WILL', 'WLT'].flatMap((s) => [5, 10, 15, 20].map((l) => s + '_' + l))) };

async function boot(page: Page, extra: Record<string, string>, off = false) {
  await page.clock.install({ time: new Date('2026-12-20T20:00:00Z') });   // Dec 20, noon PST: the gate is open
  await page.addInitScript(([ls, holidayOff]) => {
    const css = '#aw-notice,#boss-result-overlay,#daily-insight-sheet,#daily-insight-overlay,#awakened-splash,#fri-challenge-overlay,#fri-challenge-modal,#upd-banner,.habit-toast,#rh-sheet,#rh-scrim,.ach-toast,#ach-toast,#earn-ce{display:none!important;visibility:hidden!important;pointer-events:none!important}';
    const inject = () => { const r = document.head || document.documentElement; if (r && !document.getElementById('e2e-k')) { const s = document.createElement('style'); s.id = 'e2e-k'; s.textContent = css; r.appendChild(s); } };
    inject(); document.addEventListener('DOMContentLoaded', inject);
    if (holidayOff) (window as any).__holidayOff = true;
    (window as any).__holClaimMock = async () => ({ ok: false });   // the drop's server half is not under test here
    (window as any).__holMeMock = async () => ({ ok: true, live: true, owned: [] });
    if (sessionStorage.getItem('__hr')) return; sessionStorage.setItem('__hr', '1');
    localStorage.setItem('hb_daily_insight_last_shown', '2026-12-20');
    ['hb_onboarding_seen_v2', 'hb_welcomed', 'hb_hunter_name_claimed', 'hb_cloud_restore_dismissed', 'hb_bosses_engagement_migrated', 'hb_first_completion_bonus_v1', 'hb_tour_first_vow_v1', 'hb_tour_welcome_back_v1', 'hb_tour_day3_v1', 'hb_tour_day7_v1',
      'hb_fg_guide_v1', 'hb_fm_pointer_seen', 'hb_notif_perm_requested', 'hb_tour_quests_v1', 'hb_tour_items_v1', 'hb_healthkit_prompted', 'hb_asc_nudge_v1', 'hb_v4_letter'].forEach((k) => localStorage.setItem(k, '1'));
    localStorage.setItem('hb_habits', JSON.stringify([{ id: 'r-a', name: 'Hydrate', emoji: '', difficulty: 'easy', type: 'build', primaryStat: 'VIT' }]));
    localStorage.setItem('hb_completions', JSON.stringify({ '2026-06-01': ['r-a'] }));
    localStorage.setItem('hb_v4', '{"at":1,"fresh":1}');
    localStorage.setItem('hb_whats_new_seen', '99.99.99'); localStorage.setItem('hb_onboarding_first_xp_date', '2026-01-01');
    localStorage.setItem('hb_dd_v1', JSON.stringify({ day: 3, sealed: [true, true, true], done: true, startedAt: 1 }));
    localStorage.setItem('hb_souls', JSON.stringify({ balance: 500, totalEarned: 500, totalSpent: 0, lastDailyBonusDate: '2999-01-01' }));
    Object.entries(ls as Record<string, string>).forEach(([k, v]) => localStorage.setItem(k, v));
  }, [extra, off] as const);
  await page.goto('/');
  await page.waitForFunction(() => !!(window as any).__v4 && !!(window as any).AwakenedEconomy);
  await page.waitForTimeout(700);
  await page.locator('#tab-habits').dispatchEvent('click');
}
const C = (steps: number, flights: number, more: Record<string, string> = {}) => ({ ...NOBONUS, hb_points: '1000', hb_leaderboard: LB(steps, flights), ...more });

test('the Sleigh Wraith stands on the Steps road at 5,000 and the Chimney Warden on the Flights road at 4', async ({ page }) => {
  await boot(page, C(370, 2));
  const steps = page.locator('#hunt-board .r5[data-hl-road="steps"]'), flights = page.locator('#hunt-board .r5[data-hl-road="flights"]');
  const wraith = steps.locator('.b5[data-hl-id="the_sleigh_wraith"]'), warden = flights.locator('.b5[data-hl-id="the_chimney_warden"]');
  await expect(wraith.locator('.b5-pl')).toHaveText('5,000');
  await expect(warden.locator('.b5-pl')).toHaveText('4');
  await expect(wraith.locator('img').first()).toHaveAttribute('src', /sleigh-wraith/);
  // the other plates keep their own numbers (a holiday boss on a number another boss holds stands beside it)
  const labels = await steps.locator('.b5 .b5-pl').allTextContents();
  expect(labels.filter((t) => t === '5,000').length).toBeGreaterThanOrEqual(1);
  await wraith.click();
  const line = steps.locator('[data-hl-line]');
  await expect(line).toContainText('The Sleigh Wraith');
  await expect(line).toContainText('4,630');
  await expect(line).toContainText('+2 XP');   // W1471 — a flat 2 at every rank
  await page.screenshot({ path: 'test-results/holiday-roads.png' });
});

test('beaten today: both plates read beaten', async ({ page }) => {
  const beaten = { kill_count: 1, streak: 0, engaged: false, last_defeated_at: '2026-12-20T19:00:00.000Z' };
  await boot(page, C(6200, 5, {
    hb_bosses: JSON.stringify({ the_sleigh_wraith: beaten, the_chimney_warden: beaten }),
    ['hb_kill_reward_the_sleigh_wraith_' + DAY]: '1', ['hb_kill_reward_the_chimney_warden_' + DAY]: '1',
  }));
  await expect(page.locator('#hunt-board .r5[data-hl-road="steps"] .b5[data-hl-id="the_sleigh_wraith"]')).toHaveClass(/\bs-won\b/);
  await expect(page.locator('#hunt-board .r5[data-hl-road="flights"] .b5[data-hl-id="the_chimney_warden"]')).toHaveClass(/\bs-won\b/);
});

test('with the gate closed, no holiday plate on any road', async ({ page }) => {
  await boot(page, C(370, 2), true);
  await expect(page.locator('#hunt-board .r5[data-hl-road="steps"]')).toHaveCount(1);
  await expect(page.locator('#hunt-board .b5[data-hl-id="the_sleigh_wraith"], #hunt-board .b5[data-hl-id="the_chimney_warden"]')).toHaveCount(0);
});
